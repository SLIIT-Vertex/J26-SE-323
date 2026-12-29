from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.identity.access import require_learner_access
from app.identity.models import RefreshTokenModel
from app.identity.service import IdentityError, normalise_login
from app.main import app
from app.shared.auth import (
    AuthenticatedPrincipal,
    PrincipalRole,
    decode_access_token,
    decode_tutor_access_token,
    issue_access_token,
)
from app.shared.database.session import get_db

SETTINGS = Settings(
    _env_file=None,
    database_url="sqlite://",
    tutor_auth_jwt_secret="s" * 40,
    tutor_auth_jwt_issuer="mindbridge-test",
    tutor_auth_jwt_audience="mindbridge-app",
    auth_max_failed_attempts=3,
)
PHONE = "077 123 4567"


@pytest.fixture
def api(client: TestClient):
    app.dependency_overrides[get_settings] = lambda: SETTINGS
    yield client
    app.dependency_overrides.pop(get_settings, None)


def sign_up(api: TestClient, login: str = PHONE, password: str = "good-password"):
    return api.post("/api/v1/auth/sign-up", json={"login": login, "password": password})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ---- logins -------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    ["0771234567", "077 123 4567", "+94 77 123 4567", "94771234567", "771234567", "077-123-4567"],
)
def test_sri_lankan_numbers_become_one_form(raw: str) -> None:
    assert normalise_login(raw) == "+94771234567"


def test_emails_are_lower_case_and_bad_logins_are_refused() -> None:
    assert normalise_login("  Amma@Example.COM ") == "amma@example.com"
    for bad in ["12345", "0112345678", "not-an-email@", "", "07712345678"]:
        with pytest.raises(IdentityError):
            normalise_login(bad)


# ---- sign-up and sign-in ----------------------------------------------------------------------


def test_sign_up_gives_a_parent_token_the_backend_accepts(api: TestClient) -> None:
    response = sign_up(api)

    assert response.status_code == 201
    body = response.json()
    assert body["role"] == "parent" and body["refresh_token"] and body["learner_id"] is None
    principal = decode_access_token(body["access_token"], SETTINGS)
    assert principal.role is PrincipalRole.PARENT
    assert principal.principal_id == UUID(body["account_id"])
    me = api.get("/api/v1/auth/me", headers=bearer(body["access_token"]))
    assert me.json()["login"] == "+94771234567"
    assert "password" not in str(me.json())


def test_the_same_number_cannot_sign_up_twice_in_another_spelling(api: TestClient) -> None:
    assert sign_up(api).status_code == 201
    again = sign_up(api, login="+94771234567")
    assert again.status_code == 409 and again.json()["detail"]["code"] == "LOGIN_TAKEN"


def test_short_passwords_are_refused(api: TestClient) -> None:
    response = sign_up(api, password="short")
    assert response.status_code == 422 and response.json()["detail"]["code"] == "WEAK_PASSWORD"


def test_sign_in_works_and_wrong_login_or_password_look_the_same(api: TestClient) -> None:
    sign_up(api)
    ok = api.post("/api/v1/auth/sign-in", json={"login": "0771234567", "password": "good-password"})
    assert ok.status_code == 200 and ok.json()["role"] == "parent"

    wrong_password = api.post("/api/v1/auth/sign-in", json={"login": PHONE, "password": "bad-password"})
    no_account = api.post("/api/v1/auth/sign-in", json={"login": "0779999999", "password": "x" * 9})
    assert wrong_password.status_code == no_account.status_code == 401
    assert wrong_password.json() == no_account.json() == {"detail": {"code": "INVALID_CREDENTIALS"}}


def test_too_many_wrong_passwords_lock_the_account_for_a_while(api: TestClient) -> None:
    sign_up(api)
    for _ in range(3):
        api.post("/api/v1/auth/sign-in", json={"login": PHONE, "password": "bad-password"})
    locked = api.post("/api/v1/auth/sign-in", json={"login": PHONE, "password": "good-password"})
    assert locked.status_code == 429 and locked.json()["detail"]["code"] == "TOO_MANY_ATTEMPTS"


# ---- refresh and sign-out -------------------------------------------------------------------------


def test_a_refresh_token_works_once_and_reuse_signs_the_account_out(api: TestClient) -> None:
    first = sign_up(api).json()["refresh_token"]

    second = api.post("/api/v1/auth/refresh", json={"refresh_token": first})
    assert second.status_code == 200
    newer = second.json()["refresh_token"]
    assert newer != first

    reused = api.post("/api/v1/auth/refresh", json={"refresh_token": first})
    assert reused.status_code == 401
    # someone may have copied the old one, so the newer one stops working too
    assert api.post("/api/v1/auth/refresh", json={"refresh_token": newer}).status_code == 401


def test_sign_out_ends_the_refresh_token(api: TestClient) -> None:
    refresh = sign_up(api).json()["refresh_token"]
    assert api.post("/api/v1/auth/sign-out", json={"refresh_token": refresh}).status_code == 204
    assert api.post("/api/v1/auth/refresh", json={"refresh_token": refresh}).status_code == 401


def test_an_expired_refresh_token_is_refused(api: TestClient) -> None:
    refresh = sign_up(api).json()["refresh_token"]
    session = next(app.dependency_overrides[get_db]())
    row = session.query(RefreshTokenModel).one()
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    session.commit()
    assert api.post("/api/v1/auth/refresh", json={"refresh_token": refresh}).status_code == 401


def test_only_hashes_of_refresh_tokens_are_stored(api: TestClient) -> None:
    refresh = sign_up(api).json()["refresh_token"]
    session = next(app.dependency_overrides[get_db]())
    assert session.query(RefreshTokenModel).one().token_hash != refresh


# ---- children -------------------------------------------------------------------------------------


def add_child(api: TestClient, token: str, name: str = "Nethmi", pin: str = "1234"):
    return api.post(
        "/api/v1/auth/children",
        json={"display_name": name, "pin": pin, "preferred_language": "si"},
        headers=bearer(token),
    )


def test_a_parent_adds_children_and_a_child_opens_their_profile_with_a_pin(api: TestClient) -> None:
    token = sign_up(api).json()["access_token"]
    nethmi = add_child(api, token).json()
    add_child(api, token, "Kavindu", "9876")

    children = api.get("/api/v1/auth/children", headers=bearer(token)).json()
    assert [c["display_name"] for c in children] == ["Nethmi", "Kavindu"]
    assert all("pin" not in c for c in children)
    # the child is an ordinary learner, so every module can use the id
    assert api.get(f"/api/v1/learners/{nethmi['id']}").json()["display_name"] == "Nethmi"

    selected = api.post(
        f"/api/v1/auth/children/{nethmi['id']}/select", json={"pin": "1234"}, headers=bearer(token)
    )
    assert selected.status_code == 200
    body = selected.json()
    assert body["role"] == "learner" and body["learner_id"] == nethmi["id"]
    assert body["refresh_token"] is None  # a child's session ends when the token does
    assert decode_access_token(body["access_token"], SETTINGS).learner_id == UUID(nethmi["id"])


def test_a_wrong_pin_is_refused_and_too_many_lock_the_profile(api: TestClient) -> None:
    token = sign_up(api).json()["access_token"]
    child = add_child(api, token).json()
    path = f"/api/v1/auth/children/{child['id']}/select"
    for _ in range(3):
        assert api.post(path, json={"pin": "0000"}, headers=bearer(token)).status_code == 401
    assert api.post(path, json={"pin": "1234"}, headers=bearer(token)).status_code == 429


def test_pins_must_be_four_digits(api: TestClient) -> None:
    token = sign_up(api).json()["access_token"]
    assert add_child(api, token, pin="12a4").status_code == 422


def test_a_parent_cannot_open_another_parents_child(api: TestClient) -> None:
    first = sign_up(api).json()["access_token"]
    child = add_child(api, first).json()
    other = sign_up(api, login="other@example.com").json()["access_token"]

    stolen = api.post(
        f"/api/v1/auth/children/{child['id']}/select", json={"pin": "1234"}, headers=bearer(other)
    )
    assert stolen.status_code == 404
    assert api.get("/api/v1/auth/children", headers=bearer(other)).json() == []


def test_a_child_token_cannot_add_children(api: TestClient) -> None:
    token = sign_up(api).json()["access_token"]
    child = add_child(api, token).json()
    child_token = api.post(
        f"/api/v1/auth/children/{child['id']}/select", json={"pin": "1234"}, headers=bearer(token)
    ).json()["access_token"]
    assert add_child(api, child_token).status_code == 403


# ---- tokens -----------------------------------------------------------------------------------------


def test_endpoints_need_a_valid_token(api: TestClient) -> None:
    assert api.get("/api/v1/auth/children").status_code == 401
    assert api.get("/api/v1/auth/children", headers=bearer("a.b.c")).status_code == 401
    forged = issue_access_token(
        AuthenticatedPrincipal(UUID(int=1), PrincipalRole.PARENT),
        Settings(
            _env_file=None,
            database_url="sqlite://",
            tutor_auth_jwt_secret="x" * 40,
            tutor_auth_jwt_issuer="mindbridge-test",
            tutor_auth_jwt_audience="mindbridge-app",
        ),
        minutes=15,
    )
    assert api.get("/api/v1/auth/children", headers=bearer(forged)).status_code == 401


def test_sign_in_answers_503_when_no_secret_is_set(client: TestClient) -> None:
    # _env_file=None: a developer's own .env (with a real secret) must not change this test
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, database_url="sqlite://", tutor_auth_jwt_secret=""
    )
    try:
        response = client.post("/api/v1/auth/sign-up", json={"login": PHONE, "password": "good-password"})
        assert response.status_code == 503 and response.json()["detail"]["code"] == "AUTH_NOT_CONFIGURED"
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_tokens_expire() -> None:
    issued = datetime(2026, 12, 29, tzinfo=UTC)
    token = issue_access_token(
        AuthenticatedPrincipal(UUID(int=1), PrincipalRole.PARENT), SETTINGS, minutes=15, now=issued
    )
    assert decode_access_token(token, SETTINGS, now=issued + timedelta(minutes=14))
    with pytest.raises(ValueError):
        decode_access_token(token, SETTINGS, now=issued + timedelta(minutes=16))


def test_the_tutor_accepts_the_same_tokens_in_production_mode() -> None:
    tutor = SETTINGS.model_copy(update={"tutor_api_mode": "production"})
    token = issue_access_token(
        AuthenticatedPrincipal(UUID(int=7), PrincipalRole.LEARNER, UUID(int=8)), tutor, minutes=15
    )
    principal = decode_tutor_access_token(token, tutor)
    assert principal.learner_id == UUID(int=8)


# ---- access check for other modules ------------------------------------------------------------------


def test_learner_access_check(api: TestClient) -> None:
    probe = FastAPI()

    @probe.get("/learners/{learner_id}/thing")
    def thing(
        learner_id: UUID, _: Annotated[AuthenticatedPrincipal, Depends(require_learner_access)]
    ) -> dict:
        return {"ok": True}

    probe.dependency_overrides = app.dependency_overrides
    probe_client = TestClient(probe)

    parent = sign_up(api).json()["access_token"]
    mine = add_child(api, parent).json()["id"]
    other_parent = sign_up(api, login="b@example.com").json()["access_token"]
    theirs = add_child(api, other_parent, "Other").json()["id"]
    child = api.post(
        f"/api/v1/auth/children/{mine}/select", json={"pin": "1234"}, headers=bearer(parent)
    ).json()["access_token"]

    def status(token: str, learner: str) -> int:
        return probe_client.get(f"/learners/{learner}/thing", headers=bearer(token)).status_code

    assert status(parent, mine) == 200
    assert status(parent, theirs) == 403
    assert status(child, mine) == 200
    assert status(child, theirs) == 403
    teacher = issue_access_token(
        AuthenticatedPrincipal(UUID(int=3), PrincipalRole.TEACHER), SETTINGS, minutes=15
    )
    assert status(teacher, theirs) == 200
    assert probe_client.get(f"/learners/{mine}/thing").status_code == 401
