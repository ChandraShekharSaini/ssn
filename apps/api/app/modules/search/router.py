from fastapi import APIRouter, Query

from app.common.responses import ApiResponse
from app.core.permissions import CurrentUser, Db
from app.modules.search import service
from app.modules.search.schemas import SearchResults

router = APIRouter(prefix="/search", tags=["search"])


# GET /api/v1/search - Search visible check-ins, sub-brands, brands, and people by text.
@router.get("", response_model=ApiResponse[SearchResults])
def search(user: CurrentUser, db: Db, q: str = Query(..., min_length=2, max_length=100),
           limit: int = Query(5, ge=1, le=20)):
    """One query across check-ins, sub-brands, brands and people, limited to what the caller can open."""
    return ApiResponse(data=service.search(db, user, q, limit))
