from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime


@dataclass
class ProviderOrderResult:
    provider: str
    checkout_mode: str  # "order" | "subscription"
    provider_order_id: str | None
    provider_subscription_id: str | None
    amount_paise: int | None
    currency: str
    checkout_payload: dict


@dataclass
class ProviderRefundResult:
    provider_refund_id: str
    amount_paise: int
    status: str


@dataclass
class NormalizedWebhookEvent:
    event_id: str
    event_type: str  # payment.captured | payment.failed | subscription.charged | subscription.cancelled | subscription.halted | refund.processed
    provider_order_id: str | None = None
    provider_payment_id: str | None = None
    provider_subscription_id: str | None = None
    provider_refund_id: str | None = None
    amount_paise: int | None = None
    failure_reason: str | None = None
    period_start: datetime | None = None
    period_end: datetime | None = None


class BasePaymentProvider(ABC):
    provider_name: str

    @abstractmethod
    def create_order(
        self,
        internal_payment_id: str,
        amount_paise: int | None,
        currency: str,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        """Creates a one-time payment order with the gateway."""

    @abstractmethod
    def create_subscription(
        self,
        provider_plan_id: str,
        total_count: int,
        notes: dict | None = None,
    ) -> ProviderOrderResult:
        """Creates an auto-renewing subscription with the gateway."""

    @abstractmethod
    def cancel_subscription(
        self,
        provider_subscription_id: str,
        cancel_at_cycle_end: bool = True,
    ) -> dict:
        """Cancels an active auto-renewing subscription at the gateway."""

    @abstractmethod
    def refund_payment(
        self,
        provider_payment_id: str,
        amount_paise: int | None = None,
        notes: dict | None = None,
    ) -> ProviderRefundResult:
        """Issues a full or partial refund for a captured payment."""

    @abstractmethod
    def verify_webhook_signature(
        self, raw_body: bytes, signature: str | None
    ) -> bool:
        """Verifies the cryptographic HMAC signature sent by the gateway."""

    @abstractmethod
    def sign_payload(self, raw_body: bytes) -> str:
        """Generates a valid HMAC signature for a raw webhook payload."""

    @abstractmethod
    def parse_webhook_event(
        self, payload: dict, headers: dict | None = None
    ) -> NormalizedWebhookEvent:
        """Translates provider-specific webhook JSON into a standard event."""