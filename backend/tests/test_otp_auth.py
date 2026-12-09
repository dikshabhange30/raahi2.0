from datetime import datetime, timedelta, timezone
from app.models.otp import EmailOTP


def test_register_and_login_via_email_otp(client):
    # 1. Request registration OTP
    send_res = client.post(
        "/api/v1/auth/otp/send",
        json={"email": "otpuser@example.com", "purpose": "register"},
    )
    assert send_res.status_code == 200
    assert send_res.json()["expires_in_seconds"] == 600
    otp_code = send_res.json()["dev_otp"]
    assert len(otp_code) == 6

    # 2. Verify registration OTP -> creates verified account and returns JWT tokens
    reg_res = client.post(
        "/api/v1/auth/otp/register/verify",
        json={
            "full_name": "OTP Tester",
            "email": "otpuser@example.com",
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "male",
            "city": "Pune",
            "preferred_language": "Marathi",
            "otp_code": otp_code,
        },
    )
    assert reg_res.status_code == 201
    assert "access_token" in reg_res.json()

    # 3. Request login OTP
    login_send = client.post(
        "/api/v1/auth/otp/send",
        json={"email": "otpuser@example.com", "purpose": "login"},
    )
    assert login_send.status_code == 200
    login_otp = login_send.json()["dev_otp"]

    # 4. Wrong OTP fails with 400
    bad_verify = client.post(
        "/api/v1/auth/otp/login/verify",
        json={"email": "otpuser@example.com", "otp_code": "000000"},
    )
    assert bad_verify.status_code == 400

    # 5. Correct OTP signs in and returns JWT tokens
    ok_verify = client.post(
        "/api/v1/auth/otp/login/verify",
        json={"email": "otpuser@example.com", "otp_code": login_otp},
    )
    assert ok_verify.status_code == 200
    assert "access_token" in ok_verify.json()


def test_expired_otp_is_rejected_and_resend_cooldown_enforced(client, db_session):
    res1 = client.post(
        "/api/v1/auth/otp/send",
        json={"email": "expiry@example.com", "purpose": "register"},
    )
    assert res1.status_code == 200
    otp_code = res1.json()["dev_otp"]

    # Immediate resend blocked by 30-second cooldown -> 429
    res2 = client.post(
        "/api/v1/auth/otp/send",
        json={"email": "expiry@example.com", "purpose": "register"},
    )
    assert res2.status_code == 429

    # Simulate 11 minutes passing -> OTP expired
    otp_row = (
        db_session.query(EmailOTP)
        .filter(EmailOTP.email == "expiry@example.com")
        .first()
    )
    otp_row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db_session.commit()

    expired_res = client.post(
        "/api/v1/auth/otp/register/verify",
        json={
            "full_name": "Late User",
            "email": "expiry@example.com",
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "female",
            "city": "Pune",
            "preferred_language": "Hindi",
            "otp_code": otp_code,
        },
    )
    assert expired_res.status_code == 400
    assert "expired" in expired_res.json()["detail"].lower()