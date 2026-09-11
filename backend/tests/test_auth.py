def test_register_creates_business_and_owner(client, register_business):
    headers, payload = register_business()

    assert payload["user"]["role"] == "OWNER"
    assert payload["user"]["business_name"] == "Test Business"
    assert payload["access_token"]
    assert "users:create" in payload["user"]["permissions"]


def test_register_rejects_duplicate_email(client, register_business):
    register_business(email="dupe@testbusiness.com")
    response = client.post(
        "/api/auth/register",
        json={
            "business_name": "Another Co",
            "full_name": "Someone Else",
            "email": "dupe@testbusiness.com",
            "password": "TestPass123",
        },
    )
    assert response.status_code == 409


def test_register_rejects_weak_password(client):
    response = client.post(
        "/api/auth/register",
        json={
            "business_name": "Weak Co",
            "full_name": "Weak Owner",
            "email": "weak@testbusiness.com",
            "password": "short",
        },
    )
    assert response.status_code == 422


def test_login_returns_token_and_rejects_bad_password(client, register_business):
    register_business(email="login@testbusiness.com", password="TestPass123")

    ok = client.post(
        "/api/auth/login", json={"email": "login@testbusiness.com", "password": "TestPass123"}
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["access_token"]

    bad = client.post(
        "/api/auth/login", json={"email": "login@testbusiness.com", "password": "WrongPass123"}
    )
    assert bad.status_code == 401


def test_password_is_not_stored_in_plaintext(client, register_business, db):
    from sqlalchemy import select

    from app.models.user import User

    register_business(email="hash@testbusiness.com", password="TestPass123")
    user = db.execute(select(User).where(User.email == "hash@testbusiness.com")).scalar_one()

    assert user.hashed_password != "TestPass123"
    assert user.hashed_password.startswith("$argon2")


def test_me_requires_authentication(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_returns_current_user(client, register_business):
    headers, _ = register_business(email="me@testbusiness.com")
    response = client.get("/api/auth/me", headers=headers)

    assert response.status_code == 200
    assert response.json()["data"]["email"] == "me@testbusiness.com"


def test_refresh_rotates_token_and_logout_revokes_it(client, register_business):
    register_business(email="refresh@testbusiness.com", password="TestPass123")
    client.post(
        "/api/auth/login", json={"email": "refresh@testbusiness.com", "password": "TestPass123"}
    )

    refreshed = client.post("/api/auth/refresh")
    assert refreshed.status_code == 200
    assert refreshed.json()["data"]["access_token"]

    assert client.post("/api/auth/logout").status_code == 200
    # The cookie is cleared on logout, so there is no token left to refresh with.
    assert client.post("/api/auth/refresh").status_code == 401


def test_change_password_invalidates_old_password(client, register_business):
    headers, _ = register_business(email="change@testbusiness.com", password="TestPass123")

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "TestPass123", "new_password": "BrandNewPass456"},
        headers=headers,
    )
    assert changed.status_code == 200

    old = client.post(
        "/api/auth/login", json={"email": "change@testbusiness.com", "password": "TestPass123"}
    )
    assert old.status_code == 401

    new = client.post(
        "/api/auth/login", json={"email": "change@testbusiness.com", "password": "BrandNewPass456"}
    )
    assert new.status_code == 200


def test_forgot_password_does_not_leak_account_existence(client):
    response = client.post("/api/auth/forgot-password", json={"email": "nobody@testbusiness.com"})
    assert response.status_code == 200


def test_reset_password_with_valid_token(client, register_business, db):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import select

    from app.core.security import generate_secure_token, hash_token
    from app.models.auth_tokens import PasswordResetToken
    from app.models.user import User
    from app.services.auth_service import AuthService

    register_business(email="reset@testbusiness.com", password="TestPass123")
    user = db.execute(select(User).where(User.email == "reset@testbusiness.com")).scalar_one()

    # Mirror what /auth/forgot-password does internally, but capture the raw
    # token (only its hash is ever persisted) so we can drive /reset-password.
    raw_token = generate_secure_token()
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
    )
    db.commit()

    AuthService(db).reset_password(raw_token, "ResetPass789")

    assert (
        client.post(
            "/api/auth/login", json={"email": "reset@testbusiness.com", "password": "ResetPass789"}
        ).status_code
        == 200
    )


def test_reset_password_rejects_invalid_token(client):
    response = client.post(
        "/api/auth/reset-password", json={"token": "not-a-real-token", "new_password": "Whatever123"}
    )
    assert response.status_code == 401
