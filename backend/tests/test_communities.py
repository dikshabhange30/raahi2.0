from app.models.community import CommunityBan


def _create_verified_user(client, email: str, gender: str = "male", city: str = "Pune"):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {email.split('@')[0]}",
            "email": email,
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": gender,
            "city": city,
            "preferred_language": "Hindi",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["dev_verification_token"]
    user_id = reg.json()["user_id"]

    ver = client.post("/api/v1/auth/verify-email", json={"token": token})
    assert ver.status_code == 200

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123"},
    )
    access_token = login.json()["access_token"]
    return user_id, {"Authorization": f"Bearer {access_token}"}


def _community_payload(
    name: str,
    gender_eligibility: str = "unisex",
    visibility: str = "public",
):
    return {
        "name": name,
        "description": "A welcoming local community for newcomers and students.",
        "city": "Pune",
        "primary_language": "Hindi",
        "category": "Newcomers",
        "gender_eligibility": gender_eligibility,
        "visibility": visibility,
    }


def test_four_community_creation_limit_and_separate_join_slots(client):
    _, creator_headers = _create_verified_user(client, "creator@example.com")

    # Create 4 communities -> all succeed
    for i in range(1, 5):
        res = client.post(
            "/api/v1/communities",
            headers=creator_headers,
            json=_community_payload(f"Pune Circle {i}"),
        )
        assert res.status_code == 201

    # 5th community creation -> blocked with 403
    fifth_res = client.post(
        "/api/v1/communities",
        headers=creator_headers,
        json=_community_payload("Pune Circle 5"),
    )
    assert fifth_res.status_code == 403

    # Verify capacity: 4 created, 0 joined (owned communities don't consume join slots!)
    cap = client.get("/api/v1/communities/my/capacity", headers=creator_headers).json()
    assert cap["created_count"] == 4
    assert cap["joined_count"] == 0
    assert cap["max_joined_communities"] == 6


def test_six_community_join_limit_and_leave_frees_slot(client):
    _, owner_a = _create_verified_user(client, "ownera@example.com")
    _, owner_b = _create_verified_user(client, "ownerb@example.com")
    _, joiner = _create_verified_user(client, "joiner@example.com")

    community_ids = []
    for i in range(1, 5):
        r = client.post(
            "/api/v1/communities",
            headers=owner_a,
            json=_community_payload(f"Alpha Group {i}"),
        )
        community_ids.append(r.json()["id"])

    for i in range(1, 4):
        r = client.post(
            "/api/v1/communities",
            headers=owner_b,
            json=_community_payload(f"Beta Group {i}"),
        )
        community_ids.append(r.json()["id"])

    # Join 6 communities -> succeeds
    for cid in community_ids[:6]:
        join_res = client.post(f"/api/v1/communities/{cid}/join", headers=joiner)
        assert join_res.status_code == 200
        assert join_res.json()["membership_status"] == "active"

    # 7th join -> blocked with 403
    seventh = client.post(
        f"/api/v1/communities/{community_ids[6]}/join", headers=joiner
    )
    assert seventh.status_code == 403

    # Leave 1 community -> frees slot -> 7th join now succeeds
    leave_res = client.delete(
        f"/api/v1/communities/{community_ids[0]}/leave", headers=joiner
    )
    assert leave_res.status_code == 200

    retry_seventh = client.post(
        f"/api/v1/communities/{community_ids[6]}/join", headers=joiner
    )
    assert retry_seventh.status_code == 200


def test_gender_eligibility_rules(client):
    _, female_owner = _create_verified_user(
        client, "priya@example.com", gender="female"
    )
    _, nb_owner = _create_verified_user(
        client, "alex@example.com", gender="non_binary"
    )
    _, male_joiner = _create_verified_user(
        client, "rohan@example.com", gender="male"
    )

    female_comm = client.post(
        "/api/v1/communities",
        headers=female_owner,
        json=_community_payload("Pune Women in Tech", gender_eligibility="female_only"),
    ).json()

    nb_comm = client.post(
        "/api/v1/communities",
        headers=nb_owner,
        json=_community_payload("Pune Non-Binary Circle", gender_eligibility="non_binary_only"),
    ).json()

    unisex_comm = client.post(
        "/api/v1/communities",
        headers=female_owner,
        json=_community_payload("Pune All-Welcome Book Club", gender_eligibility="unisex"),
    ).json()

    # Male user cannot join female_only or non_binary_only, but CAN join unisex
    assert (
        client.post(
            f"/api/v1/communities/{female_comm['id']}/join", headers=male_joiner
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/communities/{nb_comm['id']}/join", headers=male_joiner
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/communities/{unisex_comm['id']}/join", headers=male_joiner
        ).status_code
        == 200
    )


def test_private_community_approval_ban_and_ownership_transfer(client, db_session):
    _, owner_headers = _create_verified_user(client, "lead@example.com")
    member_id, member_headers = _create_verified_user(client, "member@example.com")
    banned_id, banned_headers = _create_verified_user(client, "banned@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_headers,
        json=_community_payload("Private Founders Circle", visibility="private"),
    ).json()
    cid = comm["id"]

    # Member requests to join -> status is 'pending'
    req_res = client.post(
        f"/api/v1/communities/{cid}/join",
        headers=member_headers,
        json={"join_note": "Building an edtech startup in Pune."},
    )
    assert req_res.status_code == 200
    assert req_res.json()["membership_status"] == "pending"

    # Owner views pending requests and approves
    pending_list = client.get(
        f"/api/v1/communities/{cid}/members?status_filter=pending",
        headers=owner_headers,
    ).json()
    assert len(pending_list) == 1
    record_id = pending_list[0]["id"]

    approve_res = client.post(
        f"/api/v1/communities/{cid}/requests/{record_id}/decision",
        headers=owner_headers,
        json={"decision": "approve"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["membership_status"] == "active"

    # Banned user cannot join
    db_session.add(
        CommunityBan(
            community_id=cid,
            user_id=banned_id,
            reason="Spamming links",
        )
    )
    db_session.commit()

    ban_attempt = client.post(
        f"/api/v1/communities/{cid}/join", headers=banned_headers
    )
    assert ban_attempt.status_code == 403

    # Transfer ownership to active member
    transfer_res = client.post(
        f"/api/v1/communities/{cid}/transfer-ownership",
        headers=owner_headers,
        json={"new_owner_user_id": member_id},
    )
    assert transfer_res.status_code == 200
    assert transfer_res.json()["owner_id"] == member_id