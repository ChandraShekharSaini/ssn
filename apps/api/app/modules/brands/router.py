import uuid

from fastapi import APIRouter

from app.common.responses import ApiResponse
from app.core.permissions import AdminUser, CurrentUser, Db, SuperAdminUser
from app.modules.brands import service
from app.modules.brands.schemas import BrandCreate, BrandOut, BrandUpdate, StatusUpdate

router = APIRouter(prefix="/brands", tags=["brands"])


@router.get("", response_model=ApiResponse[list[BrandOut]])
def list_brands(user: CurrentUser, db: Db, is_active: bool | None = None):
    return ApiResponse(data=service.list_brands(db, user, is_active))


@router.post("", response_model=ApiResponse[BrandOut], status_code=201)
def create_brand(body: BrandCreate, actor: SuperAdminUser, db: Db):
    return ApiResponse(message="Brand created", data=service.create(db, actor, body))


@router.get("/{brand_id}", response_model=ApiResponse[BrandOut])
def get_brand(brand_id: uuid.UUID, user: CurrentUser, db: Db):
    return ApiResponse(data=service.get(db, user, brand_id))


@router.patch("/{brand_id}", response_model=ApiResponse[BrandOut])
def update_brand(brand_id: uuid.UUID, body: BrandUpdate, actor: AdminUser, db: Db):
    return ApiResponse(message="Brand updated", data=service.update(db, actor, brand_id, body))


@router.patch("/{brand_id}/status", response_model=ApiResponse[BrandOut])
def set_brand_status(brand_id: uuid.UUID, body: StatusUpdate, actor: SuperAdminUser, db: Db):
    return ApiResponse(data=service.set_status(db, actor, brand_id, body.is_active))
