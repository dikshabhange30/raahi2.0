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
    return user_id, {"Authorization": f"Bearer {login.json()['access_token']}"}


def _setup_community_with_members(client):
    owner_id, owner_h = _create_verified_user(client, "owner@example.com")
    mod_id, mod_h = _create_verified_user(client, "mod@example.com")
    member_id, member_h = _create_verified_user(client, "member@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Tech Circle",
            "description": "Local tech newcomers and interns in Pune.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Tech",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    client.post(f"/api/v1/communities/{cid}/join", headers=mod_h)
    client.post(f"/api/v1/communities/{cid}/join", headers=member_h)

    # Owner appoints mod
    role_res = client.patch(
        f"/api/v1/communities/{cid}/members/{mod_id}/role",
        headers=owner_h,
        json={"role": "moderator"},
    )
    assert role_res.status_code == 200

    return cid, (owner_id, owner_h), (mod_id, mod_h), (member_id, member_h)


def test_post_types_and_announcement_permissions(client):
    cid, (_, owner_h), (_, mod_h), (_, member_h) = _setup_community_with_members(client)

    # Regular member cannot post an announcement -> 403
    blocked = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=member_h,
        json={
            "post_type": "announcement",
            "title": "Fake Announcement",
            "content": "Members should not be able to post announcements.",
        },
    )
    assert blocked.status_code == 403

    # Regular member CAN post a question
    q_res = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=member_h,
        json={
            "post_type": "question",
            "title": "Best PG areas near Hinjewadi Phase 1?",
            "content": "Looking for clean single-sharing options with WiFi.",
        },
    )
    assert q_res.status_code == 201

    # Moderator CAN post an announcement
    ann_res = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=mod_h,
        json={
            "post_type": "announcement",
            "title": "Weekend Chai Meetup",
            "content": "Meeting at FC Road this Saturday at 5 PM.",
        },
    )
    assert ann_res.status_code == 201

    # Pin announcement and verify pinned order
    pin_res = client.post(
        f"/api/v1/posts/{ann_res.json()['id']}/pin", headers=owner_h
    )
    assert pin_res.status_code == 200
    assert pin_res.json()["is_pinned"] is True

    feed = client.get(f"/api/v1/communities/{cid}/posts", headers=member_h).json()
    assert len(feed) == 2
    assert feed[0]["post_type"] == "announcement"


def test_nested_comments_reactions_and_saved_posts(client):
    cid, (_, owner_h), (_, _), (_, member_h) = _setup_community_with_members(client)

    post = client.post(
        f"/api/v1/communities/{cid}/posts",
        headers=owner_h,
        json={
            "post_type": "recommendation",
            "title": "Best Reading Libraries in Kothrud",
            "content": "Here is a list of quiet study spaces with power backup.",
        },
    ).json()
    pid = post["id"]

    # Member comments and owner replies
    c1 = client.post(
        f"/api/v1/posts/{pid}/comments",
        headers=member_h,
        json={"content": "Thanks for sharing! Are any open on Sundays?"},
    ).json()

    c2 = client.post(
        f"/api/v1/posts/{pid}/comments",
        headers=owner_h,
        json={
            "content": "Yes, the first two stay open until 9 PM on Sundays.",
            "parent_comment_id": c1["id"],
        },
    ).json()
    assert c2["parent_comment_id"] == c1["id"]

    # React 'helpful' to post
    react = client.post(
        "/api/v1/reactions",
        headers=member_h,
        json={"target_type": "post", "target_id": pid, "reaction_type": "helpful"},
    ).json()
    assert react["helpful"] == 1
    assert react["user_reaction"] == "helpful"

    # Save post and verify in /users/me/saved-posts
    save_res = client.post(f"/api/v1/posts/{pid}/save", headers=member_h).json()
    assert save_res["is_saved"] is True

    saved_list = client.get("/api/v1/users/me/saved-posts", headers=member_h).json()
    assert len(saved_list) == 1
    assert saved_list[0]["id"] == pid


def test_moderator_hierarchy_and_audit_logs(client):
    cid, (owner_id, owner_h), (mod_id, mod_h), (member_id, member_h) = (
        _setup_community_with_members(client)
    )

    # Moderator cannot remove owner -> 403
    mod_vs_owner = client.post(
        f"/api/v1/communities/{cid}/members/{owner_id}/remove",
        headers=mod_h,
        json={"reason": "Invalid attempt"},
    )
    assert mod_vs_owner.status_code == 403

    # Moderator CAN remove & ban a regular member -> 200
    mod_vs_member = client.post(
        f"/api/v1/communities/{cid}/members/{member_id}/remove",
        headers=mod_h,
        json={"reason": "Repeated spam links", "ban_from_community": True},
    )
    assert mod_vs_member.status_code == 200

    # Banned member cannot rejoin
    rejoin = client.post(f"/api/v1/communities/{cid}/join", headers=member_h)
    assert rejoin.status_code == 403

    # Audit log captures moderator appointment and member ban
    logs = client.get(
        f"/api/v1/communities/{cid}/mod-logs", headers=owner_h
    ).json()
    actions = [entry["action"] for entry in logs]
    assert "ban_member" in actions
    assert "appoint_moderator" in actions