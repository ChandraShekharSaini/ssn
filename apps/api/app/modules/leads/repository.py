import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core.access import sub_brand_scope
from app.modules.leads.models import Lead
from app.modules.users.models import Role, User


@dataclass
class LeadFilters:
    q: str | None = None
    brand_id: uuid.UUID | None = None
    sub_brand_id: uuid.UUID | None = None
    assigned_user_id: uuid.UUID | None = None
    created_by: uuid.UUID | None = None
    date_from: datetime | None = None
    date_to: datetime | None = None
    newest_first: bool = True


def scope_conditions(user: User) -> list:
    """Authorization lives here so listing, detail, export and dashboard can never diverge.

    super_admin: everything. admin: their brands. sub brand admin: the sub-brands they own.
    manager: only the check-ins assigned to them. receptionist: their sub-brand.
    (Public-form leads have no creator, so scope is by sub-brand.)
    """
    conditions = sub_brand_scope(user, Lead.sub_brand_id, Lead.brand_id)
    if user.role == Role.manager:
        conditions.append(Lead.assigned_user_id == user.id)
    return conditions


def scoped(user: User) -> Select[tuple[Lead]]:
    return select(Lead).where(*scope_conditions(user))


def _escape(s: str) -> str:
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _apply(q: Select[tuple[Lead]], f: LeadFilters) -> Select[tuple[Lead]]:
    if f.q:
        like = f"%{_escape(f.q.strip())}%"
        q = q.where(or_(Lead.full_name.ilike(like), Lead.email.ilike(like), Lead.phone.ilike(like)))
    for col, val in (
        (Lead.brand_id, f.brand_id), (Lead.sub_brand_id, f.sub_brand_id),
        (Lead.assigned_user_id, f.assigned_user_id), (Lead.created_by, f.created_by),
    ):
        if val:
            q = q.where(col == val)
    if f.date_from:
        q = q.where(Lead.created_at >= f.date_from)
    if f.date_to:
        q = q.where(Lead.created_at < f.date_to)
    order = Lead.created_at.desc() if f.newest_first else Lead.created_at.asc()
    return q.order_by(order, Lead.id)


def search(db: Session, user: User, f: LeadFilters, page: int, page_size: int) -> tuple[list[Lead], int]:
    base = _apply(scoped(user), f)
    total = db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    rows = db.scalars(base.limit(page_size).offset((page - 1) * page_size)).unique().all()
    return list(rows), total


def iter_all(db: Session, user: User, f: LeadFilters, batch: int = 500):
    """Batched via limit/offset: yield_per can't be combined with joined eager loading."""
    page = 1
    while True:
        rows, total = search(db, user, f, page, batch)
        yield from rows
        if page * batch >= total:
            return
        page += 1


def get_scoped(db: Session, user: User, lead_id: uuid.UUID) -> Lead | None:
    return db.scalars(scoped(user).where(Lead.id == lead_id)).unique().first()
