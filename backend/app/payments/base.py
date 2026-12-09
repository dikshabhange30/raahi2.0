from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class ProviderOrderResult:
    provider: str
    provider_order_id: str
    amount_paise: int | None
    currency: str
    checkout_payload: dict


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
        """Creates an order/intent with the payment gateway."""

    @abstractmethod
    def verify_webhook_signature(
        self, raw_body: bytes, signature: str | None
    ) -> bool:
        """Verifies the cryptographic HMAC signature sent by the gateway."""

    @abstractmethod
    def sign_payload(self, raw_body: bytes) -> str:
        """Generates a valid HMAC signature for a raw webhook payload."""