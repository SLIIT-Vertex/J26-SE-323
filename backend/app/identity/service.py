"""Sign-up, sign-in, refresh, sign-out and children. Raises IdentityError; the router turns it
into an HTTP answer. Wrong logins and wrong passwords get the same error, so nobody can find out
which phone numbers or emails have an account."""

import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings
from app.identity.models import AccountLearnerModel, AccountModel, RefreshTokenModel
from app.identity.security import (
    DUMMY_HASH,
    hash_refresh_token,
    hash_secret,
    new_refresh_token,
    verify_secret,
)
from app.shared.auth import AuthenticatedPrincipal, PrincipalRole, issue_access_token
from app.shared.learner.model import LearnerModel

_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
_PIN = re.compile(r"\d{4}")


class IdentityError(Exception):
    def __init__(self, code: str, status: int) -> None:
        super().__init__(code)
        self.code = code
        self.status = status


@dataclass(frozen=True)
class Tokens:
    access_token: str
    refresh_token: str | None
    expires_in: int
    role: str
    account_id: UUID
    learner_id: UUID | None = None


def normalise_login(raw: str) -> str:
    """A Sri Lankan mobile number becomes +947XXXXXXXX; an email becomes lower case."""
    value = raw.strip()
    if "@" in value:
        if not _EMAIL.fullmatch(value) or len(value) > 254:
            raise IdentityError("INVALID_LOGIN", 422)
        return value.casefold()
    digits = re.sub(r"[\s\-()]", "", value)
    digits = digits.removeprefix("+")
    if re.fullmatch(r"0?7\d{8}", digits):
        return "+94" + digits[-9:]
    if re.fullmatch(r"947\d{8}", digits):
        return "+" + digits
    raise IdentityError("INVALID_LOGIN", 422)


def check_password(password: str) -> None:
    if not 8 <= len(password) <= 128:
        raise IdentityError("WEAK_PASSWORD", 422)


def _now() -> datetime:
    return datetime.now(UTC)


def _aware(value: datetime | None) -> datetime | None:
    # SQLite gives back naive datetimes; PostgreSQL keeps the time zone.
    return value.replace(tzinfo=UTC) if value is not None and value.tzinfo is None else value


class IdentityService:
    def __init__(self, session: Session, settings: Settings) -> None:
        self.session = session
        self.settings = settings

    # ---- tokens -----------------------------------------------------------------------------

    def _access(self, principal: AuthenticatedPrincipal) -> str:
        return issue_access_token(
            principal, self.settings, minutes=self.settings.auth_access_token_minutes
        )

    def _parent_tokens(self, account: AccountModel) -> Tokens:
        refresh = new_refresh_token()
        self.session.add(
            RefreshTokenModel(
                id=uuid4(),
                account_id=account.id,
                token_hash=hash_refresh_token(refresh),
                expires_at=_now() + timedelta(days=self.settings.auth_refresh_token_days),
            )
        )
        principal = AuthenticatedPrincipal(account.id, PrincipalRole(account.role))
        access = self._access(principal)
        self.session.commit()
        return Tokens(
            access, refresh, self.settings.auth_access_token_minutes * 60, account.role, account.id
        )

    # ---- lockout ----------------------------------------------------------------------------

    def _locked(self, row: AccountModel | AccountLearnerModel) -> bool:
        until = _aware(row.locked_until)
        return until is not None and until > _now()

    def _failed(self, row: AccountModel | AccountLearnerModel) -> None:
        row.failed_attempts = (row.failed_attempts or 0) + 1
        if row.failed_attempts >= self.settings.auth_max_failed_attempts:
            row.locked_until = _now() + timedelta(minutes=self.settings.auth_lockout_minutes)
            row.failed_attempts = 0
        self.session.commit()

    def _succeeded(self, row: AccountModel | AccountLearnerModel) -> None:
        row.failed_attempts = 0
        row.locked_until = None

    # ---- accounts ---------------------------------------------------------------------------

    def sign_up(self, login: str, password: str, display_name: str | None) -> Tokens:
        normalised = normalise_login(login)
        check_password(password)
        name = display_name.strip() if display_name else None
        if name is not None and not 1 <= len(name) <= 60:
            raise IdentityError("INVALID_NAME", 422)
        account = AccountModel(
            id=uuid4(),
            login=normalised,
            password_hash=hash_secret(password),
            role=PrincipalRole.PARENT.value,
            display_name=name,
        )
        self.session.add(account)
        try:
            self.session.flush()
        except IntegrityError as error:
            self.session.rollback()
            raise IdentityError("LOGIN_TAKEN", 409) from error
        return self._parent_tokens(account)

    def sign_in(self, login: str, password: str) -> Tokens:
        try:
            normalised = normalise_login(login)
        except IdentityError:
            normalised = None
        account = (
            self.session.scalar(select(AccountModel).where(AccountModel.login == normalised))
            if normalised
            else None
        )
        if account is None:
            verify_secret(password, DUMMY_HASH)
            raise IdentityError("INVALID_CREDENTIALS", 401)
        if self._locked(account):
            raise IdentityError("TOO_MANY_ATTEMPTS", 429)
        if not verify_secret(password, account.password_hash):
            self._failed(account)
            raise IdentityError("INVALID_CREDENTIALS", 401)
        self._succeeded(account)
        return self._parent_tokens(account)

    def refresh(self, refresh_token: str) -> Tokens:
        row = self.session.scalar(
            select(RefreshTokenModel).where(
                RefreshTokenModel.token_hash == hash_refresh_token(refresh_token)
            )
        )
        if row is None:
            raise IdentityError("INVALID_REFRESH_TOKEN", 401)
        if row.revoked_at is not None:
            # A used token came back: someone may have copied it. Sign this account out everywhere.
            self._revoke_all(row.account_id)
            raise IdentityError("INVALID_REFRESH_TOKEN", 401)
        if _aware(row.expires_at) <= _now():
            raise IdentityError("INVALID_REFRESH_TOKEN", 401)
        account = self.session.get(AccountModel, row.account_id)
        if account is None:
            raise IdentityError("INVALID_REFRESH_TOKEN", 401)
        row.revoked_at = _now()
        return self._parent_tokens(account)

    def sign_out(self, refresh_token: str) -> None:
        row = self.session.scalar(
            select(RefreshTokenModel).where(
                RefreshTokenModel.token_hash == hash_refresh_token(refresh_token)
            )
        )
        if row is not None and row.revoked_at is None:
            row.revoked_at = _now()
            self.session.commit()

    def _revoke_all(self, account_id: UUID) -> None:
        now = _now()
        for row in self.session.scalars(
            select(RefreshTokenModel).where(
                RefreshTokenModel.account_id == account_id, RefreshTokenModel.revoked_at.is_(None)
            )
        ):
            row.revoked_at = now
        self.session.commit()

    def account(self, account_id: UUID) -> AccountModel:
        account = self.session.get(AccountModel, account_id)
        if account is None:
            raise IdentityError("ACCOUNT_NOT_FOUND", 404)
        return account

    # ---- children ---------------------------------------------------------------------------

    def children(self, account_id: UUID) -> list[LearnerModel]:
        return list(
            self.session.scalars(
                select(LearnerModel)
                .join(AccountLearnerModel, AccountLearnerModel.learner_id == LearnerModel.id)
                .where(AccountLearnerModel.account_id == account_id)
                .order_by(AccountLearnerModel.created_at, LearnerModel.id)
            )
        )

    def add_child(
        self, account_id: UUID, display_name: str, grade: int, language: str, pin: str
    ) -> LearnerModel:
        name = display_name.strip()
        if not 1 <= len(name) <= 60:
            raise IdentityError("INVALID_NAME", 422)
        if not _PIN.fullmatch(pin):
            raise IdentityError("INVALID_PIN", 422)
        self.account(account_id)
        learner = LearnerModel(
            id=uuid4(), grade=grade, preferred_language=language, display_name=name
        )
        self.session.add(learner)
        self.session.flush()
        self.session.add(
            AccountLearnerModel(
                account_id=account_id,
                learner_id=learner.id,
                pin_hash=hash_secret(pin),
                created_at=_now(),  # exact time, so children keep the order they were added in
            )
        )
        self.session.commit()
        return learner

    def select_child(self, account_id: UUID, learner_id: UUID, pin: str) -> Tokens:
        link = self.session.get(AccountLearnerModel, (account_id, learner_id))
        if link is None:
            raise IdentityError("CHILD_NOT_FOUND", 404)
        if self._locked(link):
            raise IdentityError("TOO_MANY_ATTEMPTS", 429)
        if not verify_secret(pin, link.pin_hash):
            self._failed(link)
            raise IdentityError("INVALID_PIN", 401)
        self._succeeded(link)
        self.session.commit()
        principal = AuthenticatedPrincipal(account_id, PrincipalRole.LEARNER, learner_id)
        return Tokens(
            self._access(principal),
            None,
            self.settings.auth_access_token_minutes * 60,
            PrincipalRole.LEARNER.value,
            account_id,
            learner_id,
        )

    def owns(self, account_id: UUID, learner_id: UUID) -> bool:
        return self.session.get(AccountLearnerModel, (account_id, learner_id)) is not None
