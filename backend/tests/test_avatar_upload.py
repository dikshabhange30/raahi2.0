import io
from PIL import Image
from app.services import media_service


def _create_verified_user(client, email: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Photo Tester",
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
    client.post("/api/v1/auth/verify-email", json={"token": token})
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123"},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _make_sample_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (600, 400), color=(185, 109, 80)).save(buf, format="PNG")
    return buf.getvalue()


def test_upload_replace_and_remove_profile_avatar(client, monkeypatch, tmp_path):
    monkeypatch.setattr(media_service, "UPLOAD_ROOT", tmp_path)
    headers = _create_verified_user(client, "avatar@example.com")

    # 1. Upload valid PNG -> converted & cropped to 400x400 JPEG
    upload_res = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("me.png", _make_sample_png_bytes(), "image/png")},
    )
    assert upload_res.status_code == 200
    avatar_url = upload_res.json()["profile"]["avatar_url"]
    assert avatar_url.startswith("/uploads/avatars/")
    assert avatar_url.endswith(".jpg")

    saved_file = tmp_path / "avatars" / avatar_url.split("/")[-1]
    assert saved_file.exists()
    with Image.open(saved_file) as saved_img:
        assert saved_img.size == (400, 400)

    # 2. Remove avatar -> clears URL and deletes local file
    del_res = client.delete("/api/v1/users/me/avatar", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["profile"]["avatar_url"] is None
    assert not saved_file.exists()


def test_reject_non_image_avatar_upload(client, monkeypatch, tmp_path):
    monkeypatch.setattr(media_service, "UPLOAD_ROOT", tmp_path)
    headers = _create_verified_user(client, "badfile@example.com")

    # Wrong MIME type
    res1 = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert res1.status_code == 400

    # Fake image bytes disguised as JPEG
    res2 = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("fake.jpg", b"not real image bytes", "image/jpeg")},
    )
    assert res2.status_code == 400