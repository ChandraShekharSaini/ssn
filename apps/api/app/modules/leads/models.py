import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, LargeBinary, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models import created_col, pk
from app.core.database import Base
from app.modules.brands.models import Brand
from app.modules.sub_brands.models import SubBrand
from app.modules.users.models import User


def _fk(table: str) -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), ForeignKey(f"{table}.id", ondelete="RESTRICT"))


class LeadPhoto(Base):
    """Visitor photo, uploaded before the check-in is submitted and attached to the lead by id."""

    __tablename__ = "lead_photos"

    id: Mapped[uuid.UUID] = pk()
    content_type: Mapped[str] = mapped_column(String(32))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = created_col()


class Lead(Base):
    """Immutable snapshot: brand/assignee are fixed at creation and never follow later changes."""

    __tablename__ = "leads"
    __table_args__ = (
        Index("ix_leads_created_at", "created_at"),
        Index("ix_leads_sub_brand_id", "sub_brand_id"),
        Index("ix_leads_brand_id", "brand_id"),
        Index("ix_leads_assigned_user_id", "assigned_user_id"),
        Index("ix_leads_created_by", "created_by"),
        Index("ix_leads_email", "email"),
        Index("ix_leads_phone", "phone"),
        # "same visitor at the same sub-brand" lookups (duplicate guard, repeat visits)
        Index("ix_leads_sub_brand_phone", "sub_brand_id", "phone"),
        Index("ix_leads_sub_brand_email", "sub_brand_id", "email"),
    )

    id: Mapped[uuid.UUID] = pk()
    full_name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(320))
    phone: Mapped[str] = mapped_column(String(32))
    reason: Mapped[str] = mapped_column(String(500), server_default="")
    photo_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lead_photos.id", ondelete="RESTRICT"))
    brand_id: Mapped[uuid.UUID] = _fk("brands")
    sub_brand_id: Mapped[uuid.UUID] = _fk("sub_brands")
    assigned_user_id: Mapped[uuid.UUID] = _fk("users")
    # NULL = submitted through the public form (no login).
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = created_col()

    brand: Mapped[Brand] = relationship(lazy="joined")
    sub_brand: Mapped[SubBrand] = relationship(lazy="joined")
    assignee: Mapped[User] = relationship(foreign_keys=[assigned_user_id], lazy="joined")
    creator: Mapped[User | None] = relationship(foreign_keys=[created_by], lazy="joined")


class IdempotencyKey(Base):
    """Scope: the key alone (clients send random UUIDs). Purged after idempotency_retention_hours."""

    __tablename__ = "idempotency_keys"

    id: Mapped[uuid.UUID] = pk()
    key: Mapped[str] = mapped_column(String(128))
    request_hash: Mapped[str] = mapped_column(String(64))
    lead_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("leads.id", ondelete="CASCADE")
    )
    created_at: Mapped[datetime] = created_col()

    __table_args__ = (
        Index("uq_idempotency_key", "key", unique=True),
        Index("ix_idempotency_created_at", "created_at"),
    )
