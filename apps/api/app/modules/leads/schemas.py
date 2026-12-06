import uuid
from datetime import datetime

import phonenumbers
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.config import get_settings


class LeadCreate(BaseModel):
    # Anything else (brand_id, assigned_user_id, ...) is rejected, never trusted.
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(max_length=200)
    email: EmailStr
    phone: str = Field(max_length=32)
    sub_brand_id: uuid.UUID
    reason: str = Field(max_length=500)
    photo_id: uuid.UUID | None = None

    @field_validator("reason")
    @classmethod
    def _reason(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 3:
            raise ValueError("must be at least 3 characters")
        return v

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("must be at least 2 characters")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        try:
            num = phonenumbers.parse(v.strip(), get_settings().default_phone_region)
        except phonenumbers.NumberParseException:
            raise ValueError("is not a valid phone number") from None
        if not phonenumbers.is_valid_number(num):
            raise ValueError("is not a valid phone number")
        return phonenumbers.format_number(num, phonenumbers.PhoneNumberFormat.E164)


class PhotoOut(BaseModel):
    photo_id: uuid.UUID


class Ref(BaseModel):
    id: uuid.UUID
    name: str


class PersonRef(BaseModel):
    id: uuid.UUID
    full_name: str


class LeadOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    phone: str
    reason: str
    has_photo: bool
    brand: Ref
    sub_brand: Ref
    assigned_manager: PersonRef
    registered_by: PersonRef | None  # None = public form
    created_at: datetime
    # Earlier check-ins by the same person (same phone or email) at the same sub-brand.
    repeat_count: int = 0
    last_visit_at: datetime | None = None
    # True when this request was the same visit submitted twice, so no new check-in was made.
    already_checked_in: bool = False
