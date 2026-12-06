import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.access import brand_scope, sub_brand_scope
from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
from app.modules.audit import service as audit
from app.modules.brands.models import Brand
from app.modules.leads.models import Lead
from app.modules.sub_brands.models import SubBrand
from app.modules.sub_brands.schemas import SubBrandCreate, SubBrandOut, SubBrandUpdate
from app.modules.users.models import Role, User

_DUP = "A sub-brand with this name already exists under this brand"


def get(db: Session, actor: User, sub_brand_id: uuid.UUID) -> SubBrand:
    # Same answer for "missing" and "not yours", so ids can't be probed across brands.
    sb = db.scalar(select(SubBrand).where(
        SubBrand.id == sub_brand_id, *sub_brand_scope(actor, SubBrand.id, SubBrand.brand_id)))
    if sb is None:
        raise NotFoundError("Sub-brand not found")
    return sb


def is_usable(sb: SubBrand) -> bool:
    return sb.is_active and sb.brand.is_active and sb.assignee.is_active


def to_out(db: Session, sb: SubBrand) -> SubBrandOut:
    count = db.scalar(select(func.count()).select_from(Lead).where(Lead.sub_brand_id == sb.id)) or 0
    return _out(sb, count)


def _out(sb: SubBrand, count: int) -> SubBrandOut:
    return SubBrandOut(
        id=sb.id, name=sb.name, description=sb.description, logo_url=sb.logo_url, logo_bg=sb.logo_bg, is_active=sb.is_active,
        brand={"id": sb.brand.id, "name": sb.brand.name}, brand_is_active=sb.brand.is_active,
        assignee={"id": sb.assignee.id, "full_name": sb.assignee.full_name, "is_active": sb.assignee.is_active},
        lead_count=count, usable=is_usable(sb),
    )


def list_sub_brands(
    db: Session, actor: User | None, *, brand_id: uuid.UUID | None, is_active: bool | None,
    usable_only: bool,
) -> list[SubBrandOut]:
    """actor=None is the public check-in picker: every usable sub-brand, no scoping."""
    counts = (
        select(Lead.sub_brand_id, func.count().label("n")).group_by(Lead.sub_brand_id).subquery()
    )
    # Admin table: newest first. Public check-in picker: grouped alphabetically.
    order = (Brand.name, SubBrand.name) if usable_only else (SubBrand.created_at.desc(), SubBrand.name)
    q = (
        select(SubBrand, func.coalesce(counts.c.n, 0))
        .join(Brand, Brand.id == SubBrand.brand_id)
        .join(User, User.id == SubBrand.assigned_user_id)
        .outerjoin(counts, counts.c.sub_brand_id == SubBrand.id)
        .order_by(*order)
    )
    if brand_id:
        q = q.where(SubBrand.brand_id == brand_id)
    if is_active is not None:
        q = q.where(SubBrand.is_active == is_active)
    if actor is not None:
        q = q.where(*sub_brand_scope(actor, SubBrand.id, SubBrand.brand_id))
    if usable_only:
        q = q.where(SubBrand.is_active, Brand.is_active, User.is_active)
    return [_out(sb, n) for sb, n in db.execute(q).unique()]


def _manager(db: Session, user_id: uuid.UUID, brand_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != Role.sub_brand_admin:
        raise BusinessRuleError("Assigned user must be an existing sub brand admin")
    if not user.is_active:
        raise BusinessRuleError("Assigned sub brand admin is inactive")
    if user.brand_id != brand_id:
        raise BusinessRuleError("Assigned sub brand admin belongs to a different brand")
    return user


def create(db: Session, actor: User, data: SubBrandCreate) -> SubBrand:
    # Scoped lookup: an admin can only create sub-brands under brands they run.
    brand = db.scalar(select(Brand).where(Brand.id == data.brand_id, *brand_scope(actor, Brand.id)))
    if brand is None:
        raise BusinessRuleError("Parent brand does not exist")
    _manager(db, data.assigned_user_id, brand.id)
    sb = SubBrand(
        brand_id=data.brand_id, name=data.name, description=data.description, logo_url=data.logo_url, logo_bg=data.logo_bg,
        assigned_user_id=data.assigned_user_id,
    )
    db.add(sb)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictError(_DUP) from None
    audit.record(db, actor.id, "sub_brand.create", "sub_brand", sb.id, name=sb.name,
                 assigned_user_id=str(sb.assigned_user_id))
    db.commit()
    db.refresh(sb)
    return sb


def update(db: Session, actor: User, sub_brand_id: uuid.UUID, data: SubBrandUpdate) -> SubBrand:
    sb = get(db, actor, sub_brand_id)
    changes = data.model_dump(exclude_unset=True)
    for k, v in changes.items():
        setattr(sb, k, v)
    audit.record(db, actor.id, "sub_brand.update", "sub_brand", sb.id, fields=sorted(changes))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError(_DUP) from None
    return sb


def set_status(db: Session, actor: User, sub_brand_id: uuid.UUID, is_active: bool) -> SubBrand:
    sb = get(db, actor, sub_brand_id)
    if is_active and not sb.assignee.is_active:
        raise BusinessRuleError("Assign an active manager before activating this sub-brand")
    sb.is_active = is_active
    audit.record(db, actor.id, "sub_brand.activate" if is_active else "sub_brand.deactivate",
                 "sub_brand", sb.id)
    db.commit()
    return sb


def reassign(db: Session, actor: User, sub_brand_id: uuid.UUID, user_id: uuid.UUID) -> SubBrand:
    sb = get(db, actor, sub_brand_id)
    _manager(db, user_id, sb.brand_id)
    old = sb.assigned_user_id
    # Lead rows keep their own assigned_user_id, so history is untouched.
    sb.assigned_user_id = user_id
    audit.record(db, actor.id, "sub_brand.assign", "sub_brand", sb.id,
                 from_user_id=str(old), to_user_id=str(user_id))
    db.commit()
    db.refresh(sb)
    return sb
