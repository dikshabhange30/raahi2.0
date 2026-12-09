from app.models.rbac import PlatformRole, UserPlatformRole


def _create_verified_user(client, email: str, city: str = "Pune", lang: str = "Marathi"):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {email.split('@')[0]}",
            "email": email,
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "male",
            "city": city,
            "preferred_language": lang,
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
    return user_id, {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_community_creator_analytics_and_tenant_isolation(client):
    owner_id, owner_h = _create_verified_user(client, "owner_ana@example.com")
    member_id, member_h = _create_verified_user(client, "member_ana@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Data & AI Circle",
            "description": "Local data engineering and analytics study group.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Tech",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    # Member joins and creates a discussion + reaction
    client.post(f"/api/v1/communities/{cid}/join", headers=member_h)
    post = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=member_h,
        json={
            "post_type": "question",
            "title": "Best SQL & Pandas resources?",
            "content": "Looking for structured practice datasets.",
        },
    ).json()

    client.post(
        f"/api/v1/posts/{post['id']}/comments",
        headers=owner_h,
        json={"content": "Check the pinned thread for curated practice repos!"},
    )
    client.post(
        "/api/v1/reactions",
        headers=owner_h,
        json={"target_type": "post", "target_id": post["id"], "reaction_type": "helpful"},
    )

    # Regular member cannot view creator analytics -> 403
    forbidden = client.get(
        f"/api/v1/communities/{cid}/analytics", headers=member_h
    )
    assert forbidden.status_code == 403

    # Owner retrieves Pandas/NumPy analytics -> 200
    res = client.get(
        f"/api/v1/communities/{cid}/analytics?days=14", headers=owner_h
    )
    assert res.status_code == 200
    data = res.json()

    assert data["community_id"] == cid
    assert data["window_days"] == 14
    assert data["summary"]["total_active_members"] == 2
    assert data["summary"]["active_contributors"] == 2
    assert data["summary"]["engagement_rate_pct"] == 100.0
    assert data["summary"]["posts_count"] == 1
    assert data["summary"]["comments_count"] == 1
    assert data["summary"]["reactions_count"] == 1
    assert 0.0 <= data["summary"]["health_score"] <= 100.0
    assert len(data["daily_series"]) == 14
    assert len(data["top_contributors"]) == 2
    assert len(data["peak_hours"]) >= 1


def test_platform_analytics_access_control_and_aggregations(client, db_session):
    founder_id, founder_h = _create_verified_user(
        client, "founder_ana@raahi.in", city="Pune", lang="Marathi"
    )
    user_id, user_h = _create_verified_user(
        client, "bengaluru_user@example.com", city="Bengaluru", lang="Kannada"
    )

    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=founder_id, role_id=owner_role.id))
    db_session.commit()

    # Regular user blocked from platform analytics -> 403
    assert (
        client.get("/api/v1/platform/analytics", headers=user_h).status_code == 403
    )

    # Create a shared community so user can send a same-group private chat request
    shared_comm = client.post(
        "/api/v1/communities",
        headers=founder_h,
        json={
            "name": "Pune Welcome Circle",
            "description": "Helping newcomers settle into Pune.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Local Help",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    client.post(
        f"/api/v1/communities/{shared_comm['id']}/join", headers=user_h
    )

    # Send a help request to verify funnel metrics
    client.post(
        "/api/v1/help-requests",
        headers=user_h,
        json={
            "receiver_id": founder_id,
            "community_id": shared_comm["id"],
            "message": "Hi! Moving to Pune soon and would love neighborhood tips.",
        },
    )

    res = client.get("/api/v1/platform/analytics?days=7", headers=founder_h)
    assert res.status_code == 200
    data = res.json()

    assert data["overview"]["total_users"] >= 2
    assert data["help_request_funnel"]["total_sent"] >= 1
    assert any(c["city"] == "Bengaluru" for c in data["top_cities"])
    assert any(l["language"] == "Kannada" for l in data["top_languages"])
    assert len(data["daily_growth"]) == 7