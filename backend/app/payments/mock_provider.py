import hashlib
import hmac
import uuid
from app.core.config import settings
from app.payments.base import BasePaymentProvider, ProviderOrderResult


class MockPaymentProvider(BasePaymentProvider):
    provider_name = "mock"

    def __init__(self, webhook_secret: str | None = None) -> None:
        self.webhook_secret = (
            webhook_secret or settings.PAYMENT_WEBHOOK_SECRET
        ).encode("utf-8")

    def create_order(
        self,
        internal_payment_id: str,
        amount_paise: int | None,
        currency: str,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        order_id = f"mock_order_{uuid.uuid4().hex[:16]}"
        return ProviderOrderResult(
            provider=self.provider_name,
            provider_order_id=order_id,
            amount_paise=amount_paise,
            currency=currency,
            checkout_payload={
                "mode": "mock_sandbox",
                "order_id": order_id,
                "payment_id": internal_payment_id,
                "amount_paise": amount_paise,
                "currency": currency,
                "notes": notes or {},
            },
        )

    def sign_payload(self, raw_body: bytes) -> str:
        return hmac.new(
            self.webhook_secret, raw_body, hashlib.sha256
        ).hexdigest()

    def verify_webhook_signature(
        self, raw_body: bytes, signature: str | None
    ) -> bool:
        if not signature:
            return False
        expected = self.sign_payload(raw_body)
        return hmac.compare_digest(expected, signature.strip())