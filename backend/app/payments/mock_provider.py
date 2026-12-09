import hashlib
import hmac
import uuid
from app.core.config import settings
from app.payments.base import (
    BasePaymentProvider,
    NormalizedWebhookEvent,
    ProviderOrderResult,
    ProviderRefundResult,
)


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
            checkout_mode="order",
            provider_order_id=order_id,
            provider_subscription_id=None,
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

    def create_subscription(
        self,
        provider_plan_id: str,
        total_count: int,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        sub_id = f"mock_sub_{uuid.uuid4().hex[:14]}"
        return ProviderOrderResult(
            provider=self.provider_name,
            checkout_mode="subscription",
            provider_order_id=None,
            provider_subscription_id=sub_id,
            amount_paise=None,
            currency="INR",
            checkout_payload={
                "mode": "mock_sandbox",
                "subscription_id": sub_id,
                "plan_id": provider_plan_id,
                "notes": notes or {},
            },
        )

    def cancel_subscription(
        self,
        provider_subscription_id: str,
        cancel_at_cycle_end: bool = True,
    ) -> dict:
        return {
            "id": provider_subscription_id,
            "status": "cancelled",
            "cancel_at_cycle_end": cancel_at_cycle_end,
        }

    def refund_payment(
        self,
        provider_payment_id: str,
        amount_paise: int | None = None,
        notes: dict | None = None,
    ) -> ProviderRefundResult:
        return ProviderRefundResult(
            provider_refund_id=f"mock_rfnd_{uuid.uuid4().hex[:14]}",
            amount_paise=amount_paise or 0,
            status="processed",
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

    def parse_webhook_event(
        self, payload: dict, headers: dict | None = None
    ) -> NormalizedWebhookEvent:
        return NormalizedWebhookEvent(
            event_id=str(payload.get("event_id") or ""),
            event_type=str(payload.get("event_type") or ""),
            provider_order_id=payload.get("provider_order_id"),
            provider_payment_id=payload.get("provider_payment_id"),
            provider_subscription_id=payload.get("provider_subscription_id"),
            provider_refund_id=payload.get("provider_refund_id"),
            amount_paise=payload.get("amount_paise"),
            failure_reason=payload.get("failure_reason"),
        )