import uuid

from fastapi import APIRouter

from app.common.responses import ApiResponse
from app.core.permissions import AdminUser, CurrentUser, Db, SubBrandAdminUser, SuperAdminUser
from app.modules.brands import service
from app.modules.brands.schemas import (
    BrandCreate,
    BrandLimits,
    BrandOut,
    BrandPlan,
    BrandUpdate,
    StatusUpdate,
)

router = APIRouter(prefix="/brands", tags=["brands"])


# GET /api/v1/brands - List brands visible to the authenticated user, optionally filtered by active status.
@router.get("", response_model=ApiResponse[list[BrandOut]])
def list_brands(user: CurrentUser, db: Db, is_active: bool | None = None):
    return ApiResponse(data=service.list_brands(db, user, is_active))


# POST /api/v1/brands - Create a brand. Requires super-admin permission.
@router.post("", response_model=ApiResponse[BrandOut], status_code=201)
def create_brand(body: BrandCreate, actor: SuperAdminUser, db: Db):
    return ApiResponse(message="Brand created", data=service.create(db, actor, body))


# GET /api/v1/brands/{brand_id} - Get one brand visible to the authenticated user.
@router.get("/{brand_id}", response_model=ApiResponse[BrandOut])
def get_brand(brand_id: uuid.UUID, user: CurrentUser, db: Db):
    return ApiResponse(data=service.get(db, user, brand_id))


# PATCH /api/v1/brands/{brand_id} - Update a brand. Requires admin permission or higher.
@router.patch("/{brand_id}", response_model=ApiResponse[BrandOut])
def update_brand(brand_id: uuid.UUID, body: BrandUpdate, actor: AdminUser, db: Db):
    return ApiResponse(message="Brand updated", data=service.update(db, actor, brand_id, body))


# PATCH /api/v1/brands/{brand_id}/status - Activate or deactivate a brand. Requires super-admin permission.
@router.patch("/{brand_id}/status", response_model=ApiResponse[BrandOut])
def set_brand_status(brand_id: uuid.UUID, body: StatusUpdate, actor: SuperAdminUser, db: Db):
    return ApiResponse(data=service.set_status(db, actor, brand_id, body.is_active))


# GET /api/v1/brands/{brand_id}/plan - Get the brand plan, usage, and configured limits.
@router.get("/{brand_id}/plan", response_model=ApiResponse[BrandPlan])
def brand_plan(brand_id: uuid.UUID, user: SubBrandAdminUser, db: Db):
    return ApiResponse(data=service.plan(db, user, brand_id))


# PATCH /api/v1/brands/{brand_id}/limits - Update the brand plan limits. Requires super-admin permission.
@router.patch("/{brand_id}/limits", response_model=ApiResponse[BrandPlan])
def set_brand_limits(brand_id: uuid.UUID, body: BrandLimits, actor: SuperAdminUser, db: Db):
    return ApiResponse(message="Limits updated", data=service.set_limits(db, actor, brand_id, body))
