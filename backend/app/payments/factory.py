import os
from fastapi import HTTPException, status
from app.core.config import settings
from app.payments.base import BasePaymentProvider
from app.payments.mock_provider import MockPaymentProvider
from app.payments.razorpay_provider import RazorpayPaymentProvider


def get_payment_provider(provider_name: str | None = None) -> BasePaymentProvider:
    if provider_name is None and os.getenv("PYTEST_CURRENT_TEST"):
        selected = "mock"
    else:
        selected = (provider_name or settings.PAYMENT_PROVIDER).lower().strip()

    if selected == "mock":
        return MockPaymentProvider()
    if selected == "razorpay":
        return RazorpayPaymentProvider()
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Payment provider '{selected}' is not supported.",
    )