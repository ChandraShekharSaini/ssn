import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import aliased

from app.common.pagination import Page
from app.common.responses import ApiResponse
from app.core.access import brand_scope
from app.core.permissions import AdminUser, Db
from app.modules.audit.models import AuditLog
from app.modules.users.models import Role, User

router = APIRouter(prefix="/audit-logs", tags=["audit"])


class AuditOut(BaseModel):
    id: uuid.UUID
    user_name: str | None
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    metadata: dict[str, Any]
    created_at: datetime


@router.get("", response_model=ApiResponse[Page[AuditOut]])
def list_logs(actor: AdminUser, db: Db, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
              action: str | None = Query(None, max_length=64), entity_type: str | None = Query(None, max_length=64)):
    q = select(AuditLog, User.full_name).outerjoin(User, User.id == AuditLog.user_id)
    if actor.role != Role.super_admin:
        # An admin sees their own actions and those of the sub brand admins, managers and receptionists in their brands.
        # Aliased so the subquery doesn't auto-correlate with the User joined above.
        member = aliased(User)
        team = select(member.id).where(member.role.in_([Role.sub_brand_admin, Role.manager, Role.receptionist]),
                                       *brand_scope(actor, member.brand_id))
        q = q.where(or_(AuditLog.user_id == actor.id, AuditLog.user_id.in_(team)))
    if action:
        q = q.where(AuditLog.action == action)
    if entity_type:
        q = q.where(AuditLog.entity_type == entity_type)
    total = db.scalar(select(func.count()).select_from(q.order_by(None).subquery())) or 0
    rows = db.execute(q.order_by(AuditLog.created_at.desc()).limit(page_size).offset((page - 1) * page_size))
    items = [AuditOut(id=a.id, user_name=n, action=a.action, entity_type=a.entity_type,
                      entity_id=a.entity_id, metadata=a.meta, created_at=a.created_at) for a, n in rows]
    return ApiResponse(data=Page(items=items, total=total, page=page, page_size=page_size))
