import csv
import io

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.core.permissions import CurrentUser, Db
from app.modules.leads import repository
from app.modules.leads.router import Filters

router = APIRouter(prefix="/reports", tags=["reports"])

_HEADER = ["Check-in Reference", "Full Name", "Email", "Phone", "Brand", "Sub-brand",
           "Assigned Manager", "Registered By", "Registered At (UTC)"]


def _safe(v: str) -> str:
    # Neutralise spreadsheet formula injection from visitor-supplied text.
    return "'" + v if v[:1] in ("=", "+", "-", "@", "\t", "\r") else v


@router.get("/leads/export")
def export_leads(user: CurrentUser, db: Db, f: Filters):
    """Same scoping and filters as GET /leads (shared repository)."""

    def rows():
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(_HEADER)
        yield buf.getvalue()
        for lead in repository.iter_all(db, user, f):
            buf.seek(0), buf.truncate()
            # phone is validated E.164 at write time, so it needs no escaping.
            w.writerow([lead.id, _safe(lead.full_name), _safe(lead.email), lead.phone,
                        _safe(lead.brand.name), _safe(lead.sub_brand.name),
                        _safe(lead.assignee.full_name), _safe(lead.creator.full_name) if lead.creator else 'Public form',
                        lead.created_at.isoformat()])
            yield buf.getvalue()

    return StreamingResponse(rows(), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="check-ins.csv"'})
