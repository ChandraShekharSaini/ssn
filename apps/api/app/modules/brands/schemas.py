import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.users.schemas import StatusUpdate

__all__ = ["BrandCreate", "BrandUpdate", "BrandOut", "StatusUpdate"]


def _clean(v: str) -> str:
    v = " ".join(v.split())
    if not v:
        raise ValueError("must not be blank")
    return v


class BrandCreate(BaseModel):
    name: str = Field(max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    _n = field_validator("name")(_clean)


class BrandUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def _n(cls, v: str | None) -> str | None:
        return _clean(v) if v is not None else v


class BrandAdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    is_active: bool


class BrandOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None
    is_active: bool
    admins: list[BrandAdminOut]
