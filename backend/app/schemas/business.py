import re
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

INDIAN_PIN_CODE_RE = re.compile(r"^[1-9][0-9]{5}$")


class BusinessSettingsRead(BaseModel):
    id: uuid.UUID
    name: str
    legal_name: str | None
    email: str | None
    phone: str | None
    address: str | None
    city: str | None
    state: str | None
    country: str | None
    postal_code: str | None
    tax_id: str | None
    currency: str
    allow_backorder: bool
    low_stock_notifications_enabled: bool
    default_tax_rate: float
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class BusinessSettingsUpdateRequest(BaseModel):
    """Allow-list of editable business settings. Any field not declared here
    (business_id, id, next_order_seq/next_invoice_seq, timestamps, ...) is
    rejected outright rather than silently ignored."""

    name: str | None = Field(default=None, min_length=2, max_length=255)
    legal_name: str | None = Field(default=None, max_length=255)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=500)
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=10)
    tax_id: str | None = Field(default=None, max_length=100)
    currency: str | None = Field(default=None)
    allow_backorder: bool | None = None
    low_stock_notifications_enabled: bool | None = None
    default_tax_rate: float | None = Field(default=None, ge=0)

    model_config = {"extra": "forbid"}

    @field_validator("name", "legal_name", "phone", "address", "city", "state", "country", "postal_code", "tax_id", mode="before")
    @classmethod
    def strip_strings(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("postal_code")
    @classmethod
    def validate_postal_code(cls, v):
        if v is None or v == "":
            return None
        if not INDIAN_PIN_CODE_RE.match(v):
            raise ValueError("postal_code must be a 6-digit Indian PIN code (cannot start with 0)")
        return v

    @field_validator("currency", mode="before")
    @classmethod
    def normalize_currency(cls, v):
        if v is None:
            return v
        if not isinstance(v, str):
            raise ValueError("currency must be a 3-letter ISO code")
        v = v.strip().upper()
        if len(v) != 3 or not v.isalpha():
            raise ValueError("currency must be a 3-letter ISO code")
        return v


class PincodeMatchRead(BaseModel):
    post_office: str
    city: str
    state: str
    country: str
    postal_code: str


class PincodeLookupResponse(BaseModel):
    available: bool
    matches: list[PincodeMatchRead]
