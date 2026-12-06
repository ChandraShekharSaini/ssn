import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from fastapi.responses import Response as RawResponse

from app.common.pagination import Page
from app.common.responses import ApiResponse
from app.core.config import get_settings
from app.core.exceptions import BusinessRuleError
from app.core.permissions import CurrentUser, Db
from app.core.rate_limit import SlidingWindow, client_ip
from app.modules.leads import repository, service
from app.modules.leads.repository import LeadFilters
from app.modules.leads.schemas import LeadCreate, LeadOut, PhotoOut

router = APIRouter(prefix="/leads", tags=["leads"])

IdemKey = Annotated[str, Header(alias="Idempotency-Key", min_length=8, max_length=128)]


def filters(
    q: str | None = Query(None, max_length=100), brand_id: uuid.UUID | None = None,
    sub_brand_id: uuid.UUID | None = None, assigned_user_id: uuid.UUID | None = None,
    created_by: uuid.UUID | None = None, date_from: datetime | None = None,
    date_to: datetime | None = None, sort: str = Query("desc", pattern="^(asc|desc)$"),
    repeat: bool | None = None,
) -> LeadFilters:
    return LeadFilters(q, brand_id, sub_brand_id, assigned_user_id, created_by,
                       date_from, date_to, sort == "desc", repeat)


_create_limiter = SlidingWindow(get_settings().public_lead_rate_limit_per_minute, 60)


@router.post("", response_model=ApiResponse[LeadOut], status_code=201)
def create_lead(body: LeadCreate, request: Request, db: Db, response: Response,
                idempotency_key: IdemKey):
    """Public: the reception form needs no login. Protected by rate limiting + idempotency."""
    _create_limiter.check(client_ip(request))
    lead, created, duplicate = service.create_checkin(db, None, body, idempotency_key)
    if not created:
        response.status_code = 200  # replay of an earlier identical request, or the same visit submitted twice
    repeat = repository.repeat_info(db, [lead]).get(lead.id, (0, None))
    return ApiResponse(message="You're already checked in" if duplicate else "Checked in successfully",
                       data=service.to_out(lead, repeat, already=duplicate))


public_router = APIRouter(prefix="/public/photos", tags=["public"])
_photo_limiter = SlidingWindow(get_settings().public_lead_rate_limit_per_minute, 60)


@public_router.post("", response_model=ApiResponse[PhotoOut], status_code=201)
async def upload_photo(request: Request, db: Db):
    """Public, like the check-in form. The raw image bytes are the request body."""
    _photo_limiter.check(client_ip(request))
    if int(request.headers.get("content-length") or 0) > service.MAX_PHOTO_BYTES:
        raise BusinessRuleError("Photo is too large (max 3 MB)")
    photo = service.save_photo(db, await request.body())
    return ApiResponse(data=PhotoOut(photo_id=photo.id))


Filters = Annotated[LeadFilters, Depends(filters)]


@router.get("", response_model=ApiResponse[Page[LeadOut]])
def list_leads(user: CurrentUser, db: Db, f: Filters, page: int = Query(1, ge=1),
               page_size: int = Query(20, ge=1, le=100)):
    rows, total = repository.search(db, user, f, page, page_size)
    info = repository.repeat_info(db, rows)
    return ApiResponse(data=Page(items=[service.to_out(r, info.get(r.id, (0, None))) for r in rows], total=total,
                                 page=page, page_size=page_size))


@router.get("/{lead_id}/photo", response_class=RawResponse)
def get_lead_photo(lead_id: uuid.UUID, user: CurrentUser, db: Db):
    photo = service.get_photo(db, user, lead_id)
    return RawResponse(photo.data, media_type=photo.content_type,
                       headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})


@router.get("/{lead_id}", response_model=ApiResponse[LeadOut])
def get_lead(lead_id: uuid.UUID, user: CurrentUser, db: Db):
    lead = service.get(db, user, lead_id)
    return ApiResponse(data=service.to_out(lead, repository.repeat_info(db, [lead]).get(lead.id, (0, None))))
