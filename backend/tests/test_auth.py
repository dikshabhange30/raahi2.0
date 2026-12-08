from fastapi import Depends
from app.main import app
from app.api.deps import require_platform_permission
from app.models.user import User
from app.models.rbac import PlatformRole, UserPlatformRole


# Temporary test-only route to verify RBAC enforcement
@app.get("/api/v1/_test/platform-only")
def _test_platform_route(
    _: User = Depends(require_platform_permission("users.suspend")),
):
    return {"ok": True}


def _sample_user_payload(email: str = "arjun@example.com"):
    return {
        "full_name": "Arjun Sharma",
        "email": email,
        "password": "Password123",
        "confirm_password": "Password123",
        "gender": "male",
        "city": "Pune",
        "preferred_language": "Marathi",
        "bio": "Moved to Pune for my software engineering job.",
    }


def test_register_verify_and_login_flow(client):
    # 1. Register
    reg_res = client.post("/api/v1/auth/register", json=_sample_user_payload())
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert reg_data["email"] == "arjun@example.com"
    verify_token = reg_data["dev_verification_token"]
    assert verify_token is not None

    # 2. Duplicate registration blocked
    dup_res = client.post("/api/v1/auth/register", json=_sample_user_payload())
    assert dup_res.status_code == 409

    # 3. Verify email
    ver_res = client.post("/api/v1/auth/verify-email", json={"token": verify_token})
    assert ver_res.status_code == 200

    # 4. Login
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "arjun@example.com", "password": "Password123"},
    )
    assert login_res.status_code == 200
    tokens = login_res.json()
    assert "access_token" in tokens
    assert "refresh_token" in tokens

    # 5. Fetch /users/me and confirm free entitlements (4 created, 6 joined)
    me_res = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me_res.status_code == 200
    me = me_res.json()
    assert me["is_email_verified"] is True
    assert me["profile"]["gender"] == "male"
    assert me["profile"]["is_gender_public"] is False
    assert me["entitlement"]["max_created_communities"] == 4
    assert me["entitlement"]["max_joined_communities"] == 6


def test_refresh_token_rotation_and_reuse_protection(client):
    client.post("/api/v1/auth/register", json=_sample_user_payload("meera@example.com"))
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "meera@example.com", "password": "Password123"},
    )
    first_refresh = login_res.json()["refresh_token"]

    # Rotate once -> succeeds
    rot_res = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": first_refresh}
    )
    assert rot_res.status_code == 200
    second_refresh = rot_res.json()["refresh_token"]
    assert second_refresh != first_refresh

    # Replay old refresh token -> rejected (reuse detection)
    replay_res = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": first_refresh}
    )
    assert replay_res.status_code == 401


def test_gender_cannot_be_edited_directly_and_correction_workflow(client):
    client.post("/api/v1/auth/register", json=_sample_user_payload("sam@example.com"))
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "sam@example.com", "password": "Password123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # Attempt to sneak 'gender' into normal profile update
    patch_res = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"city": "Mumbai", "gender": "non_binary"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["profile"]["city"] == "Mumbai"
    assert patch_res.json()["profile"]["gender"] == "male"  # Unchanged!

    # Submit controlled gender correction request
    corr_res = client.post(
        "/api/v1/users/me/gender-correction",
        headers=headers,
        json={
            "requested_gender": "non_binary",
            "reason": "Selected wrong option by mistake during signup.",
        },
    )
    assert corr_res.status_code == 201
    assert corr_res.json()["status"] == "pending"


def test_rbac_blocks_regular_user_and_allows_platform_owner(client, db_session):
    reg_res = client.post(
        "/api/v1/auth/register", json=_sample_user_payload("founder@example.com")
    )
    user_id = reg_res.json()["user_id"]

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "founder@example.com", "password": "Password123"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # Regular user is blocked (403 Forbidden)
    blocked_res = client.get("/api/v1/_test/platform-only", headers=headers)
    assert blocked_res.status_code == 403

    # Grant platform_owner role in DB
    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=user_id, role_id=owner_role.id))
    db_session.commit()

    # Now allowed (200 OK)
    allowed_res = client.get("/api/v1/_test/platform-only", headers=headers)
    assert allowed_res.status_code == 200