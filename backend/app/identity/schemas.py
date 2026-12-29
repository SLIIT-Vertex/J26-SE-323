from uuid import UUID

from pydantic import BaseModel, Field


class SignUp(BaseModel):
    login: str = Field(description="Sri Lankan mobile number or email address", max_length=254)
    password: str = Field(max_length=128)
    display_name: str | None = Field(default=None, max_length=60)


class SignIn(BaseModel):
    login: str = Field(max_length=254)
    password: str = Field(max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(max_length=256)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    expires_in: int
    role: str
    account_id: UUID
    learner_id: UUID | None = None


class AccountRead(BaseModel):
    id: UUID
    login: str
    role: str
    display_name: str | None


class ChildCreate(BaseModel):
    display_name: str = Field(max_length=60)
    grade: int = Field(default=5, ge=4, le=5)
    preferred_language: str = Field(default="si", pattern="^(si|ta)$")
    pin: str = Field(min_length=4, max_length=4)


class ChildRead(BaseModel):
    id: UUID
    display_name: str | None
    grade: int
    preferred_language: str


class ChildSelect(BaseModel):
    pin: str = Field(min_length=4, max_length=4)
