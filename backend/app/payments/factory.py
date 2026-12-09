from fastapi import HTTPException, status
from app.core.config import settings
from app.payments.base import BasePaymentProvider
from app.payments.mock_provider import MockPaymentProvider


def get_payment_provider(provider_name: str | None = None) -> BasePaymentProvider:
    selected = (provider_name or settings.PAYMENT_PROVIDER).lower().strip()
    if selected == "mock":
        return MockPaymentProvider()
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Payment provider '{selected}' is not configured yet.",
    )