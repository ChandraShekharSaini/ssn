import uuid

from fastapi import APIRouter

from app.common.responses import ApiResponse
from app.core.permissions import CurrentUser, Db, SubBrandAdminUser
from app.modules.events import service
from app.modules.events.schemas import EventCreate, EventDetail, EventOut, EventUpdate

router = APIRouter(prefix="/events", tags=["events"])


# GET /api/v1/events - List events visible to the caller, optionally by sub-brand and active status.
@router.get("", response_model=ApiResponse[list[EventOut]])
def list_events(user: CurrentUser, db: Db, sub_brand_id: uuid.UUID | None = None, is_active: bool | None = None):
    return ApiResponse(data=service.list_events(db, user, sub_brand_id=sub_brand_id, is_active=is_active))


# POST /api/v1/events - Create an event. Requires sub-brand-admin permission or higher.
@router.post("", response_model=ApiResponse[EventDetail], status_code=201)
def create_event(body: EventCreate, user: SubBrandAdminUser, db: Db):
    ev = service.create(db, user, body)
    return ApiResponse(message="Event created", data=service.detail(db, user, ev.id))


# GET /api/v1/events/{event_id} - Get one event and its lead-statistics detail.
@router.get("/{event_id}", response_model=ApiResponse[EventDetail])
def get_event(event_id: uuid.UUID, user: CurrentUser, db: Db):
    return ApiResponse(data=service.detail(db, user, event_id))


# PATCH /api/v1/events/{event_id} - Update an event. Requires sub-brand-admin permission or higher.
@router.patch("/{event_id}", response_model=ApiResponse[EventDetail])
def update_event(event_id: uuid.UUID, body: EventUpdate, user: SubBrandAdminUser, db: Db):
    service.update(db, user, event_id, body)
    return ApiResponse(data=service.detail(db, user, event_id))
