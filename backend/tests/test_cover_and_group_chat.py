import io
from PIL import Image
from app.services import media_service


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


def _make_cover_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (1400, 600), color=(52, 42, 50)).save(buf, format="PNG")
    return buf.getvalue()


def test_community_cover_upload_and_remove(client, monkeypatch, tmp_path):
    monkeypatch.setattr(media_service, "UPLOAD_ROOT", tmp_path)
    _, owner_h = _create_verified_user(client, "coverowner@example.com")
    _, member_h = _create_verified_user(client, "covermember@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Cafe Hoppers",
            "description": "Weekend coffee and conversation circle.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Cafe Hopping",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    # Non-owner blocked from uploading cover -> 403
    forbidden = client.post(
        f"/api/v1/communities/{cid}/cover",
        headers=member_h,
        files={"file": ("cover.png", _make_cover_png_bytes(), "image/png")},
    )
    assert forbidden.status_code == 403

    # Owner uploads cover -> cropped to 1200x400 JPEG
    up = client.post(
        f"/api/v1/communities/{cid}/cover",
        headers=owner_h,
        files={"file": ("cover.png", _make_cover_png_bytes(), "image/png")},
    )
    assert up.status_code == 200
    cover_url = up.json()["image_url"]
    assert cover_url.startswith("/uploads/covers/")

    saved = tmp_path / "covers" / cover_url.split("/")[-1]
    assert saved.exists()
    with Image.open(saved) as img:
        assert img.size == (1200, 400)

    # Owner removes cover
    rem = client.delete(f"/api/v1/communities/{cid}/cover", headers=owner_h)
    assert rem.status_code == 200
    assert rem.json()["image_url"] is None
    assert not saved.exists()


def test_group_members_directory_and_same_group_private_requests(client):
    owner_id, owner_h = _create_verified_user(client, "grp_owner@example.com")
    member_id, member_h = _create_verified_user(client, "grp_member@example.com")
    outsider_id, outsider_h = _create_verified_user(client, "grp_outsider@example.com")

    comm = client.post(
        "/api/v1/communities",
        headers=owner_h,
        json={
            "name": "Pune Music & Jam Circle",
            "description": "Acoustic jam sessions around Pune.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Music",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    ).json()
    cid = comm["id"]

    client.post(f"/api/v1/communities/{cid}/join", headers=member_h)

    # Outsider cannot see group members or send private request -> 403
    assert (
        client.get(
            f"/api/v1/communities/{cid}/chat/members", headers=outsider_h
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/help-requests",
            headers=outsider_h,
            json={
                "receiver_id": member_id,
                "message": "Hello from outside the group!",
            },
        ).status_code
        == 403
    )

    # Both creator and active member can view all group members
    members_res = client.get(
        f"/api/v1/communities/{cid}/chat/members", headers=member_h
    )
    assert members_res.status_code == 200
    members = members_res.json()
    assert len(members) == 2
    assert any(m["user_id"] == owner_id and m["role"] == "owner" for m in members)

    # Group member sends private chat request to creator -> 201
    req = client.post(
        "/api/v1/help-requests",
        headers=member_h,
        json={
            "receiver_id": owner_id,
            "community_id": cid,
            "message": "Hi! Would love to coordinate guitars for Sunday's jam.",
        },
    )
    assert req.status_code == 201
    req_id = req.json()["id"]

    # Receiver accepts -> unlocks private 1-on-1 chat
    dec = client.patch(
        f"/api/v1/help-requests/{req_id}",
        headers=owner_h,
        json={"decision": "accept"},
    )
    assert dec.status_code == 200
    assert dec.json()["status"] == "accepted"
    assert dec.json()["conversation_id"] is not None