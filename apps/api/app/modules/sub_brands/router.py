import uuid

from fastapi import APIRouter

from app.common.responses import ApiResponse
from app.core.exceptions import BusinessRuleError, NotFoundError
from app.core.permissions import AdminUser, CurrentUser, Db, SubBrandAdminUser
from app.modules.leads import service as leads
from app.modules.leads.schemas import ManagerOption
from app.modules.sub_brands import service
from app.modules.sub_brands.models import SubBrand
from app.modules.sub_brands.schemas import (
    AssigneePreview,
    AssignmentUpdate,
    LocationIn,
    LocationUpdate,
    PublicSubBrand,
    StatusUpdate,
    SubBrandCreate,
    SubBrandOut,
    SubBrandUpdate,
)

router = APIRouter(prefix="/sub-brands", tags=["sub-brands"])
public_router = APIRouter(prefix="/public/sub-brands", tags=["public"])


# GET /api/v1/public/sub-brands - Publicly list usable sub-brands and their active locations.
@public_router.get("", response_model=ApiResponse[list[PublicSubBrand]])
def public_list(db: Db):
    rows = service.list_sub_brands(db, None, brand_id=None, is_active=None, usable_only=True)
    return ApiResponse(data=[PublicSubBrand(id=r.id, name=r.name, logo_url=r.logo_url, logo_bg=r.logo_bg, brand=r.brand,
                                             locations=[{"name": x.name, "address": x.address} for x in r.locations if x.is_active])
                              for r in rows])


# GET /api/v1/public/sub-brands/{sub_brand_id}/assignee - Publicly preview the assigned manager for a usable sub-brand.
@public_router.get("/{sub_brand_id}/assignee", response_model=ApiResponse[AssigneePreview])
def public_assignee(sub_brand_id: uuid.UUID, db: Db):
    sb = db.get(SubBrand, sub_brand_id)
    if sb is None:
        raise NotFoundError("Sub-brand not found")
    return _preview(db, sb)


# GET /api/v1/sub-brands - List sub-brands visible to the authenticated user.
@router.get("", response_model=ApiResponse[list[SubBrandOut]])
def list_sub_brands(user: CurrentUser, db: Db, brand_id: uuid.UUID | None = None,
                    is_active: bool | None = None):
    # Rows are always limited to the user's own scope, including ones that can't take check-ins yet.
    return ApiResponse(data=service.list_sub_brands(
        db, user, brand_id=brand_id, is_active=is_active, usable_only=False))


# POST /api/v1/sub-brands - Create a sub-brand. Requires admin permission or higher.
@router.post("", response_model=ApiResponse[SubBrandOut], status_code=201)
def create_sub_brand(body: SubBrandCreate, actor: AdminUser, db: Db):
    return ApiResponse(message="Sub-brand created",
                       data=service.to_out(db, service.create(db, actor, body)))


# GET /api/v1/sub-brands/{sub_brand_id}/managers - List managers available for leads in a sub-brand.
@router.get("/{sub_brand_id}/managers", response_model=ApiResponse[list[ManagerOption]])
def managers(sub_brand_id: uuid.UUID, user: CurrentUser, db: Db):
    """Who a lead in this sub-brand can be given to, with their current active customers."""
    return ApiResponse(data=leads.manager_options(db, user, sub_brand_id))


# GET /api/v1/sub-brands/{sub_brand_id} - Get details for one visible sub-brand.
@router.get("/{sub_brand_id}", response_model=ApiResponse[SubBrandOut])
def get_sub_brand(sub_brand_id: uuid.UUID, user: CurrentUser, db: Db):
    return ApiResponse(data=service.to_out(db, service.get(db, user, sub_brand_id)))


# PATCH /api/v1/sub-brands/{sub_brand_id} - Update a sub-brand. Requires sub-brand-admin permission or higher.
@router.patch("/{sub_brand_id}", response_model=ApiResponse[SubBrandOut])
def update_sub_brand(sub_brand_id: uuid.UUID, body: SubBrandUpdate, actor: SubBrandAdminUser, db: Db):
    return ApiResponse(data=service.to_out(db, service.update(db, actor, sub_brand_id, body)))


# POST /api/v1/sub-brands/{sub_brand_id}/locations - Add a store location to a sub-brand.
@router.post("/{sub_brand_id}/locations", response_model=ApiResponse[SubBrandOut], status_code=201)
def add_location(sub_brand_id: uuid.UUID, body: LocationIn, actor: SubBrandAdminUser, db: Db):
    return ApiResponse(message="Location added",
                       data=service.to_out(db, service.add_location(db, actor, sub_brand_id, body)))


# PATCH /api/v1/sub-brands/{sub_brand_id}/locations/{location_id} - Update one store location.
@router.patch("/{sub_brand_id}/locations/{location_id}", response_model=ApiResponse[SubBrandOut])
def update_location(sub_brand_id: uuid.UUID, location_id: uuid.UUID, body: LocationUpdate,
                    actor: SubBrandAdminUser, db: Db):
    return ApiResponse(data=service.to_out(
        db, service.update_location(db, actor, sub_brand_id, location_id, body)))


# PATCH /api/v1/sub-brands/{sub_brand_id}/status - Activate or deactivate a sub-brand. Requires admin permission or higher.
@router.patch("/{sub_brand_id}/status", response_model=ApiResponse[SubBrandOut])
def set_sub_brand_status(sub_brand_id: uuid.UUID, body: StatusUpdate, actor: AdminUser, db: Db):
    return ApiResponse(data=service.to_out(db, service.set_status(db, actor, sub_brand_id, body.is_active)))


# PATCH /api/v1/sub-brands/{sub_brand_id}/assignment - Reassign the sub-brand manager. Requires admin permission or higher.
@router.patch("/{sub_brand_id}/assignment", response_model=ApiResponse[SubBrandOut])
def reassign(sub_brand_id: uuid.UUID, body: AssignmentUpdate, actor: AdminUser, db: Db):
    return ApiResponse(message="Assignment updated",
                       data=service.to_out(db, service.reassign(db, actor, sub_brand_id, body.assigned_user_id)))


# GET /api/v1/sub-brands/{sub_brand_id}/assignee - Preview the sub-brand's brand and assigned manager.
@router.get("/{sub_brand_id}/assignee", response_model=ApiResponse[AssigneePreview])
def assignee_preview(sub_brand_id: uuid.UUID, user: CurrentUser, db: Db):
    return _preview(db, service.get(db, user, sub_brand_id))


def _preview(db: Db, sb: SubBrand) -> ApiResponse[AssigneePreview]:
    if not service.is_usable(sb):
        raise BusinessRuleError("This sub-brand is not available for check-in")
    return ApiResponse(data=AssigneePreview(
        sub_brand={"id": sb.id, "name": sb.name}, brand={"id": sb.brand.id, "name": sb.brand.name},
        assigned_manager={"id": sb.assignee.id, "full_name": sb.assignee.full_name}))
