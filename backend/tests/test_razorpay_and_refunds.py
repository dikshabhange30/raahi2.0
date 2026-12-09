import json
from datetime import datetime, timedelta, timezone
from app.models.billing import Plan, Subscription
from app.models.rbac import PlatformRole, UserPlatformRole
from app.payments.razorpay_provider import RazorpayPaymentProvider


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


def test_razorpay_subscription_auto_renewal_webhook(client, db_session, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", "rzp_test_wh_secret")

    user_id, user_h = _create_verified_user(client, "rzprenew@example.com")
    plan = db_session.query(Plan).filter(Plan.code == "joiner_plus_monthly").first()
    plan.price_paise = 9900
    db_session.commit()

    # Create a pending Razorpay subscription linked to this user
    sub = Subscription(
        user_id=user_id,
        plan_id=plan.id,
        status="pending",
        provider="razorpay",
        provider_subscription_id="sub_RzpLive001",
    )
    db_session.add(sub)
    db_session.commit()

    now = datetime.now(timezone.utc)
    next_month = now + timedelta(days=30)

    rzp_payload = {
        "event": "subscription.charged",
        "payload": {
            "subscription": {
                "entity": {
                    "id": "sub_RzpLive001",
                    "current_start": int(now.timestamp()),
                    "current_end": int(next_month.timestamp()),
                }
            },
            "payment": {
                "entity": {
                    "id": "pay_RzpAuto001",
                    "amount": 9900,
                }
            },
        },
    }
    raw_bytes = json.dumps(rzp_payload).encode("utf-8")
    provider = RazorpayPaymentProvider(webhook_secret="rzp_test_wh_secret")
    valid_sig = provider.sign_payload(raw_bytes)

    # Forged Razorpay signature -> 401
    bad = client.post(
        "/api/v1/webhooks/payments/razorpay",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Razorpay-Signature": "bad_sig",
            "X-Razorpay-Event-Id": "evt_rzp_001",
        },
    )
    assert bad.status_code == 401

    # Valid signed auto-renewal webhook -> 200 and +6 joiner slots (12 total)
    ok = client.post(
        "/api/v1/webhooks/payments/razorpay",
        content=raw_bytes,
        headers={
            "Content-Type": "application/json",
            "X-Razorpay-Signature": valid_sig,
            "X-Razorpay-Event-Id": "evt_rzp_001",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["status"] == "processed"

    summary = client.get("/api/v1/billing/me", headers=user_h).json()
    assert summary["max_joined_communities"] == 12
    assert len(summary["invoices"]) == 1


def test_platform_owner_refund_revokes_bonus_slots(client, db_session):
    founder_id, founder_h = _create_verified_user(client, "refundadmin@raahi.in")
    owner_role = (
        db_session.query(PlatformRole)
        .filter(PlatformRole.code == "platform_owner")
        .first()
    )
    db_session.add(UserPlatformRole(user_id=founder_id, role_id=owner_role.id))
    db_session.commit()

    _, user_h = _create_verified_user(client, "refunduser@example.com")
    plans = client.get("/api/v1/plans").json()
    creator_plan = next(p for p in plans if p["code"] == "creator_plus_monthly")

    order = client.post(
        "/api/v1/billing/checkout",
        headers=user_h,
        json={"plan_id": creator_plan["id"]},
    ).json()

    client.post(
        "/api/v1/billing/dev/simulate-webhook",
        headers=user_h,
        json={"provider_order_id": order["provider_order_id"], "outcome": "captured"},
    )

    before = client.get("/api/v1/billing/me", headers=user_h).json()
    assert before["max_created_communities"] == 10

    # Platform Owner issues refund
    refund_res = client.post(
        f"/api/v1/platform/billing/payments/{order['payment_id']}/refund",
        headers=founder_h,
        json={"reason": "Customer requested cancellation within 24 hours."},
    )
    assert refund_res.status_code == 200
    assert refund_res.json()["status"] == "refunded"
    assert refund_res.json()["provider_refund_id"] is not None

    after = client.get("/api/v1/billing/me", headers=user_h).json()
    assert after["max_created_communities"] == 4
    assert after["invoices"][0]["status"] == "refunded"

def test_razorpay_checkout_instant_signature_verification(client, db_session, monkeypatch):
    import hashlib
    import hmac
    from app.core.config import settings
    from app.models.billing import Payment

    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_key123")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "rzp_test_secret456")

    user_id, user_h = _create_verified_user(client, "rzpverify@example.com")
    plan = db_session.query(Plan).filter(Plan.code == "joiner_plus_monthly").first()
    plan.price_paise = 9900

    sub = Subscription(
        user_id=user_id,
        plan_id=plan.id,
        status="pending",
        provider="razorpay",
    )
    db_session.add(sub)
    db_session.flush()

    pay = Payment(
        user_id=user_id,
        subscription_id=sub.id,
        plan_id=plan.id,
        provider="razorpay",
        provider_order_id="order_RzpLive999",
        amount_paise=9900,
        currency="INR",
        status="created",
    )
    db_session.add(pay)
    db_session.commit()

    # Forged signature -> 401
    forged = client.post(
        "/api/v1/billing/razorpay/verify",
        headers=user_h,
        json={
            "razorpay_order_id": "order_RzpLive999",
            "razorpay_payment_id": "pay_RzpLive888",
            "razorpay_signature": "forged_signature_123456",
        },
    )
    assert forged.status_code == 401

    # Valid HMAC-SHA256 checkout signature -> 200 and +6 joiner slots (12 total)
    valid_sig = hmac.new(
        b"rzp_test_secret456",
        b"order_RzpLive999|pay_RzpLive888",
        hashlib.sha256,
    ).hexdigest()

    verified = client.post(
        "/api/v1/billing/razorpay/verify",
        headers=user_h,
        json={
            "razorpay_order_id": "order_RzpLive999",
            "razorpay_payment_id": "pay_RzpLive888",
            "razorpay_signature": valid_sig,
        },
    )
    assert verified.status_code == 200
    assert verified.json()["max_joined_communities"] == 12
    assert len(verified.json()["invoices"]) == 1