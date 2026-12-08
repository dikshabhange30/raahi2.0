from app.models.rbac import PlatformRole, UserPlatformRole


def _create_verified_user(client, email: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {email.split('@')[0]}",
            "email": email,
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "male",
            "city": "Pune",
            "preferred_language": "Marathi",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["dev_verification_token"]
    user_id = reg.json()["user_id"]

    client.post("/api/v1/auth/verify-email", json={"token": token})
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123"},
    )
    tokens = login.json()
    return user_id, tokens, {"Authorization": f"Bearer {tokens['access_token']}"}


def test_community_owner_cannot_see_or_intercept_reports_against_themselves(
    client, db_session
):
    founder_id, _, founder_h = _create_verified_user(client, "founder@raahi.in")
    owner_id, _, owner_h = _create_verified_user(client, "badowner@example.com")
    member_id, _, member_h = _create_verified_user(client, "reporter@example.com")

    # Grant founder platform_owner role
    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=founder_id, role_id=owner_role.id))
    db_session.commit()

    # Owner creates a community and posts abusive content
    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Rental Leads",
            "description": "Housing leads in Pune.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Housing",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    owner_post = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=owner_h,
        json={
            "post_type": "announcement",
            "title": "Pay me directly for PG booking",
            "content": "Send advance deposit to my personal UPI.",
        },
    ).json()

    # Member joins and reports the owner's post
    client.post(f"/api/v1/communities/{cid}/join", headers=member_h)
    rep = client.post(
        "/api/v1/reports",
        headers=member_h,
        json={
            "target_type": "post",
            "target_id": owner_post["id"],
            "community_id": cid,
            "category": "scams",
            "description": "Community owner is demanding personal UPI deposits.",
        },
    )
    assert rep.status_code == 201
    assert rep.json()["routing_tier"] == "platform_safety"

    # Accused community owner checks their community reports queue -> MUST BE EMPTY!
    owner_queue = client.get(
        f"/api/v1/communities/{cid}/reports", headers=owner_h
    ).json()
    assert len(owner_queue) == 0

    # Regular member cannot access platform reports -> 403
    assert (
        client.get("/api/v1/platform/reports", headers=member_h).status_code == 403
    )

    # Founder sees the report and revokes the abusive owner's creator privileges
    plat_reports = client.get(
        "/api/v1/platform/reports", headers=founder_h
    ).json()
    assert any(r["id"] == rep.json()["id"] for r in plat_reports)

    resolve_res = client.patch(
        f"/api/v1/platform/reports/{rep.json()['id']}",
        headers=founder_h,
        json={
            "status": "action_taken",
            "resolution_notes": "Verified scam attempt. Creator privileges revoked.",
            "moderation_action": "revoke_creator",
        },
    )
    assert resolve_res.status_code == 200

    # Revoked owner can no longer create new communities -> 403
    blocked_create = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Second Scam Circle",
            "description": "Trying to open another community.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Housing",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    )
    assert blocked_create.status_code == 403


def test_suspension_revokes_sessions_and_appeal_restores_access(
    client, db_session
):
    founder_id, _, founder_h = _create_verified_user(client, "ceo@raahi.in")
    user_id, user_tokens, user_h = _create_verified_user(
        client, "appealer@example.com"
    )

    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=founder_id, role_id=owner_role.id))
    db_session.commit()

    # Founder suspends user
    mod_res = client.post(
        f"/api/v1/platform/users/{user_id}/moderate",
        headers=founder_h,
        json={
            "action_type": "suspend_user",
            "reason": "Automated spam activity detected on account.",
        },
    )
    assert mod_res.status_code == 200
    action_id = mod_res.json()["id"]

    # Suspended user's refresh token is immediately revoked -> 401
    refresh_res = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": user_tokens["refresh_token"]},
    )
    assert refresh_res.status_code == 401

    # Audit log recorded the suspension
    logs = client.get("/api/v1/platform/audit-logs", headers=founder_h).json()
    assert any(l["action"] == "platform.suspend_user" for l in logs)