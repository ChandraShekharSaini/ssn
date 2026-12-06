import hashlib
import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, lazyload

from app.core.config import get_settings
from app.core.exceptions import BusinessRuleError, NotFoundError
from app.modules.audit import service as audit
from app.modules.brands.models import Brand
from app.modules.leads import assignment, repository
from app.modules.leads.repository import repeat_info
from app.modules.leads.models import IdempotencyKey, Lead, LeadPhoto
from app.modules.leads.schemas import LeadCreate, LeadOut
from app.modules.notifications import service as notifications
from app.modules.sub_brands.models import SubBrand
from app.modules.users.models import User


def to_out(lead: Lead, repeat: tuple[int, datetime | None] = (0, None), already: bool = False) -> LeadOut:
    return LeadOut(
        id=lead.id, full_name=lead.full_name, email=lead.email, phone=lead.phone,
        reason=lead.reason, has_photo=lead.photo_id is not None,
        brand={"id": lead.brand.id, "name": lead.brand.name},
        sub_brand={"id": lead.sub_brand.id, "name": lead.sub_brand.name},
        assigned_manager={"id": lead.assignee.id, "full_name": lead.assignee.full_name},
        registered_by=({"id": lead.creator.id, "full_name": lead.creator.full_name} if lead.creator else None),
        created_at=lead.created_at, repeat_count=repeat[0], last_visit_at=repeat[1], already_checked_in=already,
    )


def _request_hash(data: LeadCreate) -> str:
    return hashlib.sha256(data.model_dump_json().encode()).hexdigest()


def _lock(db: Session, model, pk: uuid.UUID, *, write: bool = False):
    # FOR SHARE: a concurrent reassignment/deactivation (UPDATE) waits for us, and
    # we wait for it, so the lead is always built from a consistent snapshot.
    # write=True is FOR UPDATE, used when we will change the row (the round-robin cursor).
    return db.scalar(
        select(model).options(lazyload("*")).where(model.id == pk)
        .with_for_update(read=not write).execution_options(populate_existing=True)
    )


def create(db: Session, actor: User | None, data: LeadCreate, idempotency_key: str, *, notify: bool = True) -> tuple[Lead, bool]:
    """Returns (lead, created). created=False means an earlier identical request was replayed."""
    lead, created, _ = create_checkin(db, actor, data, idempotency_key, notify=notify)
    return lead, created


def create_checkin(db: Session, actor: User | None, data: LeadCreate, idempotency_key: str,
                   *, dedupe: bool = True, notify: bool = True) -> tuple[Lead, bool, bool]:
    """Returns (lead, created, duplicate). `notify=False` is for seed/import scripts: demo data must never alert
    real people or push to real devices. duplicate=True: the same person checked in to this sub-brand
    moments ago, so that earlier check-in is returned and nobody is notified a second time."""
    req_hash = _request_hash(data)

    existing = _replay(db, idempotency_key, req_hash)
    if existing:
        return existing, False, False

    sb = _lock(db, SubBrand, data.sub_brand_id, write=True)
    if sb is None:
        raise NotFoundError("Sub-brand not found")
    if dedupe:
        recent = db.scalars(
            select(Lead).where(
                Lead.sub_brand_id == sb.id, or_(Lead.phone == data.phone, Lead.email == data.email),
                Lead.created_at >= datetime.now(UTC) - timedelta(minutes=get_settings().duplicate_checkin_window_minutes))
            .order_by(Lead.created_at.desc()).limit(1)).unique().first()
        if recent is not None:
            db.rollback()  # release the sub-brand lock; nothing was changed
            return recent, False, True
    brand = _lock(db, Brand, sb.brand_id)
    if not sb.is_active:
        raise BusinessRuleError("This sub-brand is inactive")
    if not brand.is_active:
        raise BusinessRuleError("The parent brand is inactive")
    if data.photo_id and db.get(LeadPhoto, data.photo_id) is None:
        raise BusinessRuleError("The uploaded photo could not be found. Please upload it again")

    picked = assignment.strategy.pick(db, sb)
    assignee = _lock(db, User, picked.id) if picked is not None else None
    if assignee is None or not assignee.is_active:
        raise BusinessRuleError("This sub-brand has no active manager to take check-ins")

    lead = Lead(
        full_name=data.full_name, email=data.email, phone=data.phone, reason=data.reason, photo_id=data.photo_id,
        brand_id=brand.id, sub_brand_id=sb.id, assigned_user_id=assignee.id, created_by=actor.id if actor else None,
    )
    db.add(lead)
    db.flush()
    db.add(IdempotencyKey(key=idempotency_key, request_hash=req_hash, lead_id=lead.id))
    try:
        db.flush()
    except IntegrityError:
        # Concurrent request with the same key won the race.
        db.rollback()
        existing = _replay(db, idempotency_key, req_hash)
        if existing:
            return existing, False, False
        raise
    audit.record(db, actor.id if actor else None, "lead.create", "lead", lead.id, sub_brand_id=str(sb.id))
    db.commit()
    db.refresh(lead)
    try:  # best effort: telling the team must never fail a visitor's check-in
        if notify:
            notifications.notify_check_in(db, lead, repeat_count=repeat_info(db, [lead]).get(lead.id, (0, None))[0])
    except Exception:  # noqa: BLE001
        db.rollback()
        logging.getLogger(__name__).exception("Check-in notifications failed")
    return lead, True, False


def _replay(db: Session, key: str, req_hash: str) -> Lead | None:
    row = db.scalar(
        select(IdempotencyKey).where(IdempotencyKey.key == key)
    )
    if row is None:
        return None
    if row.request_hash != req_hash:
        raise BusinessRuleError("This Idempotency-Key was already used with a different request")
    return db.get(Lead, row.lead_id)


def purge_expired_keys(db: Session) -> int:
    cutoff = datetime.now(UTC) - timedelta(hours=get_settings().idempotency_retention_hours)
    n = db.execute(delete(IdempotencyKey).where(IdempotencyKey.created_at < cutoff)).rowcount
    # Photos uploaded but never attached to a check-in.
    db.execute(delete(LeadPhoto).where(
        LeadPhoto.created_at < cutoff, LeadPhoto.id.not_in(select(Lead.photo_id).where(Lead.photo_id.is_not(None)))))
    db.commit()
    return n


MAX_PHOTO_BYTES = 3 * 1024 * 1024
_MAGIC = ((b"\xff\xd8\xff", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "image/png"))


def _sniff(data: bytes) -> str | None:
    for sig, ctype in _MAGIC:
        if data.startswith(sig):
            return ctype
    return "image/webp" if data[:4] == b"RIFF" and data[8:12] == b"WEBP" else None


def save_photo(db: Session, data: bytes) -> LeadPhoto:
    """Type is decided from the bytes, never from the client-supplied header."""
    if not data:
        raise BusinessRuleError("No image received")
    if len(data) > MAX_PHOTO_BYTES:
        raise BusinessRuleError("Photo is too large (max 3 MB)")
    ctype = _sniff(data)
    if ctype is None:
        raise BusinessRuleError("Photo must be a JPEG, PNG or WebP image")
    photo = LeadPhoto(content_type=ctype, data=data)
    db.add(photo)
    db.commit()
    return photo


def get_photo(db: Session, actor: User, lead_id: uuid.UUID) -> LeadPhoto:
    lead = get(db, actor, lead_id)
    photo = db.get(LeadPhoto, lead.photo_id) if lead.photo_id else None
    if photo is None:
        raise NotFoundError("No photo for this check-in")
    return photo


def get(db: Session, actor: User, lead_id: uuid.UUID) -> Lead:
    lead = repository.get_scoped(db, actor, lead_id)
    if lead is None:  # same response whether it doesn't exist or isn't yours
        raise NotFoundError("Check-in not found")
    return lead
