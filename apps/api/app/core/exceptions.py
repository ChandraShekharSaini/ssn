import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class AppError(Exception):
    status_code = 400
    code = "bad_request"

    # Initialize an application error with a message and optional response details.
    def __init__(self, message: str, *, details: object | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class NotFoundError(AppError):
    status_code, code = 404, "not_found"


class ConflictError(AppError):
    status_code, code = 409, "conflict"


class AuthenticationError(AppError):
    status_code, code = 401, "unauthenticated"


class PermissionDeniedError(AppError):
    status_code, code = 403, "forbidden"


class BusinessRuleError(AppError):
    status_code, code = 422, "business_rule_violation"


class PlanLimitError(AppError):
    """The brand's plan is full. The web app turns this code into a "Contact sales" prompt."""

    status_code, code = 409, "plan_limit"


# Build a consistent JSON response for application and framework errors.
def _error(status: int, code: str, message: str, details: object | None = None) -> JSONResponse:
    body = {"success": False, "error": {"code": code, "message": message, "details": details}}
    return JSONResponse(status_code=status, content=body)


# Register handlers that convert application, validation, HTTP, and unexpected errors into JSON responses.
def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    # Convert custom application exceptions into their configured status and error code.
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        return _error(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(RequestValidationError)
    # Format request validation failures as field-level details in a 422 JSON response.
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]}
            for e in exc.errors()
        ]
        return _error(422, "validation_error", "Request validation failed", details)

    @app.exception_handler(StarletteHTTPException)
    # Convert framework HTTP exceptions into the application's standard JSON error format.
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return _error(exc.status_code, "http_error", str(exc.detail))

    @app.exception_handler(Exception)
    # Log unexpected server exceptions and return a generic 500 response.
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return _error(500, "internal_error", "Internal server error")
