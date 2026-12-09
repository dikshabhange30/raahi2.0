import json
from app.models.rbac import PlatformRole, UserPlatformRole
from app.payments.mock_provider import MockPaymentProvider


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


def test_webhook_rejects_forged_signature_and_enforces_idempotency(client):
    _, user_h = _create_verified_user(client, "subscriber@example.com")

    plans = client.get("/api/v1/plans").json()
    creator_plan = next(p for p in plans if p["code"] == "creator_plus_monthly")

    # Start checkout
    order_res = client.post(
        "/api/v1/billing/checkout",
        headers=user_h,
        json={"plan_id": creator_plan["id"]},
    )
    assert order_res.status_code == 201
    order_id = order_res.json()["provider_order_id"]

    webhook_payload = {
        "event_id": "evt_unique_test_001",
        "event_type": "payment.captured",
        "provider_order_id": order_id,
        "provider_payment_id": "pay_unique_test_001",
    }
    raw_bytes = json.dumps(webhook_payload).encode("utf-8")

    # 1. Forged signature -> rejected with 401
    forged = client.post(
        "/api/v1/webhooks/payments/mock",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Signature": "forged_bad_signature",
        },
    )
    assert forged.status_code == 401

    # 2. Authentic HMAC signature -> activates subscription (+6 creator slots -> 10 total)
    provider = MockPaymentProvider()
    valid_sig = provider.sign_payload(raw_bytes)

    ok_res = client.post(
        "/api/v1/webhooks/payments/mock",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Signature": valid_sig,
        },
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["status"] == "processed"

    # 3. Replay exact same webhook event -> idempotently ignored (no duplicate invoice)
    replay_res = client.post(
        "/api/v1/webhooks/payments/mock",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Signature": valid_sig,
        },
    )
    assert replay_res.status_code == 200
    assert replay_res.json()["status"] == "already_processed"

    summary = client.get("/api/v1/billing/me", headers=user_h).json()
    assert summary["max_created_communities"] == 10
    assert summary["max_joined_communities"] == 6  # Joiner slots unchanged!
    assert len(summary["invoices"]) == 1


def test_graceful_expiry_preserves_existing_communities_but_blocks_new_ones(
    client,
):
    _, creator_h = _create_verified_user(client, "builder@example.com")

    plans = client.get("/api/v1/plans").json()
    creator_plan = next(p for p in plans if p["code"] == "creator_plus_monthly")

    order = client.post(
        "/api/v1/billing/checkout",
        headers=creator_h,
        json={"plan_id": creator_plan["id"]},
    ).json()

    sim = client.post(
        "/api/v1/billing/dev/simulate-webhook",
        headers=creator_h,
        json={"provider_order_id": order["provider_order_id"], "outcome": "captured"},
    )
    assert sim.status_code == 200

    # Create 5 communities (exceeds the 4 free limit because Creator Pass is active)
    for i in range(1, 6):
        c_res = client.post(
            "/api/v1/communities",
            headers=creator_h,
            json={
                "name": f"Expanded Circle {i}",
                "description": "Building a thriving local community.",
                "city": "Pune",
                "primary_language": "Marathi",
                "category": "Tech",
                "gender_eligibility": "unisex",
                "visibility": "public",
            },
        )
        assert c_res.status_code == 201

    # Simulate subscription expiry -> capacity reverts to 4, all 5 existing communities stay intact!
    cancel_res = client.post(
        f"/api/v1/billing/subscriptions/{order['subscription_id']}/cancel?immediate_dev_expiry=true",
        headers=creator_h,
    )
    assert cancel_res.status_code == 200

    owned = client.get("/api/v1/communities/my/owned", headers=creator_h).json()
    assert len(owned) == 5

    # Creating a 6th community is now blocked (5/4 used)
    blocked = client.post(
        "/api/v1/communities",
        headers=creator_h,
        json={
            "name": "Sixth Circle",
            "description": "Should be blocked after expiry.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Tech",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    )
    assert blocked.status_code == 403


def test_platform_finance_admin_can_set_plan_pricing(client, db_session):
    founder_id, founder_h = _create_verified_user(client, "finance@raahi.in")
    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=founder_id, role_id=owner_role.id))
    db_session.commit()

    plans = client.get("/api/v1/plans").json()
    joiner_plan = next(p for p in plans if p["code"] == "joiner_plus_monthly")

    update_res = client.patch(
        f"/api/v1/platform/billing/plans/{joiner_plan['id']}",
        headers=founder_h,
        json={"price_paise": 14900},
    )
    assert update_res.status_code == 200
    assert update_res.json()["price_paise"] == 14900