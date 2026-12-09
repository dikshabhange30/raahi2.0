import hashlib
import hmac
from datetime import datetime, timezone
from fastapi import HTTPException, status
import razorpay

from app.core.config import settings
from app.payments.base import (
    BasePaymentProvider,
    NormalizedWebhookEvent,
    ProviderOrderResult,
    ProviderRefundResult,
)


def _unix_to_utc(ts: int | None) -> datetime | None:
    if not ts:
        return None
    return datetime.fromtimestamp(int(ts), tz=timezone.utc)


class RazorpayPaymentProvider(BasePaymentProvider):
    provider_name = "razorpay"

    def __init__(
        self,
        key_id: str | None = None,
        key_secret: str | None = None,
        webhook_secret: str | None = None,
    ) -> None:
        self.key_id = (key_id if key_id is not None else settings.RAZORPAY_KEY_ID).strip()
        self.key_secret = (
            key_secret if key_secret is not None else settings.RAZORPAY_KEY_SECRET
        ).strip()
        self.webhook_secret = (
            webhook_secret
            if webhook_secret is not None
            else (settings.RAZORPAY_WEBHOOK_SECRET or settings.PAYMENT_WEBHOOK_SECRET)
        ).strip()

    def _client(self) -> razorpay.Client:
        if not self.key_id or not self.key_secret:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Razorpay API keys are not configured in backend/.env.",
            )
        return razorpay.Client(auth=(self.key_id, self.key_secret))

    def create_order(
        self,
        internal_payment_id: str,
        amount_paise: int | None,
        currency: str,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        if amount_paise is None or amount_paise < 100:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Razorpay orders require a plan price of at least ₹1 (100 paise).",
            )

        client = self._client()
        order = client.order.create(
            {
                "amount": int(amount_paise),
                "currency": currency.upper(),
                "receipt": f"rcpt_{internal_payment_id.replace('-', '')[:30]}",
                "notes": notes or {},
            }
        )
        return ProviderOrderResult(
            provider=self.provider_name,
            checkout_mode="order",
            provider_order_id=order["id"],
            provider_subscription_id=None,
            amount_paise=int(order["amount"]),
            currency=order["currency"],
            checkout_payload={
                "mode": "razorpay_order",
                "key_id": self.key_id,
                "order_id": order["id"],
                "amount_paise": int(order["amount"]),
                "currency": order["currency"],
                "name": "Raahi",
                "notes": notes or {},
            },
        )

    def create_subscription(
        self,
        provider_plan_id: str,
        total_count: int,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        client = self._client()
        sub = client.subscription.create(
            {
                "plan_id": provider_plan_id,
                "total_count": total_count,
                "customer_notify": 1,
                "notes": notes or {},
            }
        )
        return ProviderOrderResult(
            provider=self.provider_name,
            checkout_mode="subscription",
            provider_order_id=None,
            provider_subscription_id=sub["id"],
            amount_paise=None,
            currency="INR",
            checkout_payload={
                "mode": "razorpay_subscription",
                "key_id": self.key_id,
                "subscription_id": sub["id"],
                "name": "Raahi",
                "notes": notes or {},
            },
        )

    def cancel_subscription(
        self,
        provider_subscription_id: str,
        cancel_at_cycle_end: bool = True,
    ) -> dict:
        client = self._client()
        return client.subscription.cancel(
            provider_subscription_id,
            {"cancel_at_cycle_end": 1 if cancel_at_cycle_end else 0},
        )

    def refund_payment(
        self,
        provider_payment_id: str,
        amount_paise: int | None = None,
        notes: dict | None = None,
    ) -> ProviderRefundResult:
        client = self._client()
        body: dict = {"notes": notes or {}}
        if amount_paise is not None:
            body["amount"] = int(amount_paise)

        refund = client.payment.refund(provider_payment_id, body)
        return ProviderRefundResult(
            provider_refund_id=refund["id"],
            amount_paise=int(refund.get("amount") or amount_paise or 0),
            status=str(refund.get("status") or "processed"),
        )

    def sign_payload(self, raw_body: bytes) -> str:
        return hmac.new(
            self.webhook_secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()

    def verify_webhook_signature(
        self, raw_body: bytes, signature: str | None
    ) -> bool:
        if not signature or not self.webhook_secret:
            return False
        expected = self.sign_payload(raw_body)
        return hmac.compare_digest(expected, signature.strip())

    def verify_checkout_order_signature(
        self,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
    ) -> bool:
        """Verifies Razorpay Checkout one-time order signature using KEY_SECRET."""
        if not self.key_secret or not razorpay_signature:
            return False
        message = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        expected = hmac.new(
            self.key_secret.encode("utf-8"), message, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, razorpay_signature.strip())

    def verify_checkout_subscription_signature(
        self,
        razorpay_subscription_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
    ) -> bool:
        """Verifies Razorpay Checkout recurring subscription signature using KEY_SECRET."""
        if not self.key_secret or not razorpay_signature:
            return False
        message = f"{razorpay_payment_id}|{razorpay_subscription_id}".encode("utf-8")
        expected = hmac.new(
            self.key_secret.encode("utf-8"), message, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, razorpay_signature.strip())

    def parse_webhook_event(
        self, payload: dict, headers: dict | None = None
    ) -> NormalizedWebhookEvent:
        headers_lower = {k.lower(): v for k, v in (headers or {}).items()}
        event_type = str(payload.get("event") or payload.get("event_type") or "")

        inner = payload.get("payload") or {}
        payment_entity = (inner.get("payment") or {}).get("entity") or {}
        sub_entity = (inner.get("subscription") or {}).get("entity") or {}
        refund_entity = (inner.get("refund") or {}).get("entity") or {}

        # Razorpay sends unique X-Razorpay-Event-Id header; fallback for local tests
        event_id = (
            headers_lower.get("x-razorpay-event-id")
            or payload.get("event_id")
            or f"rzp_{event_type}_{payment_entity.get('id') or sub_entity.get('id') or refund_entity.get('id') or ''}"
        )

        return NormalizedWebhookEvent(
            event_id=str(event_id),
            event_type=event_type,
            provider_order_id=payment_entity.get("order_id"),
            provider_payment_id=(
                payment_entity.get("id") or refund_entity.get("payment_id")
            ),
            provider_subscription_id=sub_entity.get("id"),
            provider_refund_id=refund_entity.get("id"),
            amount_paise=(
                refund_entity.get("amount") or payment_entity.get("amount")
            ),
            failure_reason=(
                payment_entity.get("error_description")
                or payment_entity.get("error_reason")
            ),
            period_start=_unix_to_utc(sub_entity.get("current_start")),
            period_end=_unix_to_utc(sub_entity.get("current_end")),
        )