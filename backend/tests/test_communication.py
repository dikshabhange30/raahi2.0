def _create_verified_user(client, email: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {email.split('@')[0]}",
            "email": email,
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "female",
            "city": "Pune",
            "preferred_language": "Hindi",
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
    access_token = login.json()["access_token"]
    return user_id, access_token, {"Authorization": f"Bearer {access_token}"}


def test_help_request_to_private_chat_and_privacy_isolation(client):
    alice_id, _, alice_h = _create_verified_user(client, "alice@example.com")
    bob_id, _, bob_h = _create_verified_user(client, "bob@example.com")
    _, _, owner_h = _create_verified_user(client, "commowner@example.com")


# Both users must belong to the same community group before sending a private request
    shared_comm = client.post(
        "/api/v1/communities",
        headers=alice_h,
        json={
            "name": "Pune Help Circle",
            "description": "Shared community for local newcomers.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Local Help",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    client.post(f"/api/v1/communities/{shared_comm['id']}/join", headers=bob_h)




    

    # Alice sends a help request to Bob
    req_res = client.post(
        "/api/v1/help-requests",
        headers=alice_h,
        json={
            "receiver_id": bob_id,
            "message": "Hi Bob, saw your post about Baner PGs. Could I ask a quick question?",
        },
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    # Duplicate pending request blocked
    dup_res = client.post(
        "/api/v1/help-requests",
        headers=alice_h,
        json={
            "receiver_id": bob_id,
            "message": "Sending a second duplicate request.",
        },
    )
    assert dup_res.status_code == 409

    # Bob received a notification
    notifs = client.get("/api/v1/notifications", headers=bob_h).json()
    assert notifs["unread_count"] >= 1

    # Bob accepts the help request -> unlocks 1-on-1 conversation
    accept_res = client.patch(
        f"/api/v1/help-requests/{req_id}",
        headers=bob_h,
        json={"decision": "accept"},
    )
    assert accept_res.status_code == 200
    conv_id = accept_res.json()["conversation_id"]
    assert conv_id is not None

    # Alice sends a private message to Bob
    msg_res = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_h,
        json={"content": "Thank you for accepting! Which area has better bus access?"},
    )
    assert msg_res.status_code == 201

    # Community owner / third party is strictly blocked from reading private chat -> 403
    snooping = client.get(
        f"/api/v1/conversations/{conv_id}/messages", headers=owner_h
    )
    assert snooping.status_code == 403


def test_community_group_chat_for_members_and_owner(client):
    _, _, owner_h = _create_verified_user(client, "leader@example.com")
    _, _, member_h = _create_verified_user(client, "joiner@example.com")
    _, _, outsider_h = _create_verified_user(client, "outsider@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Book & Chai Circle",
            "description": "Weekly book discussions and neighborhood tips.",
            "city": "Pune",
            "primary_language": "Hindi",
            "category": "Books",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    # Outsider cannot access community group chat -> 403
    assert (
        client.get(f"/api/v1/communities/{cid}/chat", headers=outsider_h).status_code
        == 403
    )

    # Member joins community -> both owner and member can chat in the group room
    client.post(f"/api/v1/communities/{cid}/join", headers=member_h)

    chat_room = client.get(
        f"/api/v1/communities/{cid}/chat", headers=member_h
    ).json()
    conv_id = chat_room["id"]

    m1 = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=member_h,
        json={"content": "Hello everyone! Excited to be here."},
    )
    assert m1.status_code == 201

    m2 = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=owner_h,
        json={"content": "Welcome to the circle!"},
    )
    assert m2.status_code == 201
    assert m2.json()["sender_role"] == "owner"

    history = client.get(
        f"/api/v1/conversations/{conv_id}/messages", headers=member_h
    ).json()
    assert len(history) == 2


def test_blocking_cancels_pending_requests_and_blocks_chat(client):
    alice_id, _, alice_h = _create_verified_user(client, "sender@example.com")
    bob_id, _, bob_h = _create_verified_user(client, "blocker@example.com")

    client.post(
        "/api/v1/help-requests",
        headers=alice_h,
        json={
            "receiver_id": bob_id,
            "message": "Hello, can we connect?",
        },
    )

    # Bob blocks Alice -> cancels pending request
    block_res = client.post(f"/api/v1/users/{alice_id}/block", headers=bob_h)
    assert block_res.status_code == 200

    # Alice can no longer send help requests to Bob -> 403
    blocked_req = client.post(
        "/api/v1/help-requests",
        headers=alice_h,
        json={
            "receiver_id": bob_id,
            "message": "Trying again after block.",
        },
    )
    assert blocked_req.status_code == 403