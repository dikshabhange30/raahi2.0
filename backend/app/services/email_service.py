import json
import os
import smtplib
import sys
import urllib.error
import urllib.request
from email.message import EmailMessage

from app.core.config import settings

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def _send_via_brevo(
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str,
    api_key: str,
    sender_email: str,
    sender_name: str,
) -> bool:
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": to_email}],
        "subject": subject,
        "textContent": plain_body,
        "htmlContent": html_body,
    }
    req = urllib.request.Request(
        BREVO_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return 200 <= resp.status < 300
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Brevo API error ({exc.code}): {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Brevo network error: {exc.reason}") from exc


def send_otp_email(to_email: str, otp_code: str, purpose: str) -> bool:
    """
    Sends a 6-digit OTP email valid for 10 minutes via Brevo HTTPS API
    (with SMTP fallback if BREVO_API_KEY is not set).
    Skips real network delivery during Pytest runs.
    """
    if purpose == "register":
        action_label = "complete your Raahi registration"
    elif purpose == "reset_password":
        action_label = "reset your Raahi password"
    else:
        action_label = "sign in to your Raahi account"
        
    subject = f"{otp_code} is your Raahi verification code"

    plain_body = (
        f"Namaste,\n\n"
        f"Use the 6-digit code below to {action_label}:\n\n"
        f"    {otp_code}\n\n"
        f"This code is valid for {settings.OTP_EXPIRE_MINUTES} minutes only.\n"
        f"If you did not request this code, you can safely ignore this email.\n\n"
        f"— Team Raahi"
    )

    html_body = f"""
    <div style="background-color:#F3EBDD;padding:32px 16px;font-family:'DM Sans',Arial,sans-serif;color:#342A32;">
      <div style="max-width:480px;margin:0 auto;background-color:#FAF6EF;border:1px solid #D8C9B5;border-radius:12px;padding:28px;">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#B96D50;font-weight:700;">
          Raahi • City &amp; Community
        </p>
        <h2 style="margin:0 0 12px;font-family:Georgia,serif;color:#342A32;font-size:22px;">
          Your verification code
        </h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#684B43;">
          Enter the 6-digit code below to {action_label}:
        </p>
        <div style="background-color:#F3EBDD;border:1px solid #D8C9B5;border-radius:10px;padding:16px;text-align:center;margin-bottom:20px;">
          <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#342A32;">
            {otp_code}
          </span>
        </div>
        <p style="margin:0 0 8px;font-size:13px;color:#684B43;">
          This code expires in <strong>{settings.OTP_EXPIRE_MINUTES} minutes</strong>.
        </p>
        <p style="margin:0;font-size:12px;color:#A8A18E;">
          If you didn't request this email, you can safely ignore it.
        </p>
      </div>
    </div>
    """

    # Never send real emails during automated pytest runs
    if os.getenv("PYTEST_CURRENT_TEST"):
        print(f"[DEV EMAIL] To: {to_email} | Purpose: {purpose} | OTP: {otp_code}")
        return False

    brevo_api_key = (
        os.getenv("BREVO_API_KEY")
        or getattr(settings, "BREVO_API_KEY", "")
        or ""
    ).strip()
    brevo_sender_email = (
        os.getenv("BREVO_SENDER_EMAIL")
        or getattr(settings, "BREVO_SENDER_EMAIL", "")
        or getattr(settings, "SMTP_USER", "")
        or ""
    ).strip()
    brevo_sender_name = (
        os.getenv("BREVO_SENDER_NAME")
        or getattr(settings, "BREVO_SENDER_NAME", "")
        or getattr(settings, "SMTP_FROM_NAME", "")
        or "Raahi"
    ).strip()

    if brevo_api_key:
        if not brevo_sender_email:
            raise RuntimeError(
                "BREVO_API_KEY is set, but BREVO_SENDER_EMAIL is missing."
            )
        return _send_via_brevo(
            to_email=to_email,
            subject=subject,
            plain_body=plain_body,
            html_body=html_body,
            api_key=brevo_api_key,
            sender_email=brevo_sender_email,
            sender_name=brevo_sender_name,
        )

    if not settings.SMTP_ENABLED:
        print(f"[DEV EMAIL] To: {to_email} | Purpose: {purpose} | OTP: {otp_code}")
        return False

    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise RuntimeError(
            "SMTP_ENABLED is true, but SMTP_USER or SMTP_PASSWORD is missing in backend/.env."
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    msg["To"] = to_email
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)

    return True


if __name__ == "__main__":
    # Quick manual test: python -m app.services.email_service recipient@example.com
    default_target = (
        os.getenv("BREVO_SENDER_EMAIL")
        or getattr(settings, "BREVO_SENDER_EMAIL", "")
        or settings.SMTP_USER
    )
    target = sys.argv[1] if len(sys.argv) > 1 else default_target
    if not target:
        print("Usage: python -m app.services.email_service your_email@gmail.com")
        sys.exit(1)
    sent = send_otp_email(target, "482915", "register")
    print(f"Real email sent to {target}: {sent}")