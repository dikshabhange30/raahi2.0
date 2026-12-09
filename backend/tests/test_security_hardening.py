from app.core.rate_limit import auth_rate_limiter


def test_security_headers_present_on_responses(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert (
        res.headers.get("Referrer-Policy")
        == "strict-origin-when-cross-origin"
    )
    assert "camera=()" in res.headers.get("Permissions-Policy", "")


def test_auth_rate_limiter_blocks_brute_force_bursts(client, monkeypatch):
    monkeypatch.setattr(auth_rate_limiter, "bypass_in_tests", False)
    monkeypatch.setattr(auth_rate_limiter, "max_requests", 3)
    auth_rate_limiter.reset()

    for _ in range(3):
        r = client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPassword1"},
        )
        assert r.status_code == 401

    # 4th rapid attempt within the window must be blocked with 429
    blocked = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPassword1"},
    )
    assert blocked.status_code == 429
    assert "Too many authentication attempts" in blocked.json()["detail"]
    