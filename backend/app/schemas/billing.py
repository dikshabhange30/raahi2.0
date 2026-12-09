import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

AllowedEntitlementType = Literal["creator_slots", "joiner_slots", "bundle"]
AllowedBillingInterval = Literal["monthly", "yearly"]


class PlanOut(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    description: str | None
    entitlement_type: str
    extra_creator_slots: int
    extra_joiner_slots: int
    billing_interval: str
    price_paise: int | None
    currency: str
    razorpay_plan_id: str | None = None
    is_active: bool

    model_config = {"from_attributes": True}


class PlanCreateRequest(BaseModel):
    code: str = Field(..., min_length=3, max_length=60)
    name: str = Field(..., min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    entitlement_type: AllowedEntitlementType
    extra_creator_slots: int = Field(default=0, ge=0, le=100)
    extra_joiner_slots: int = Field(default=0, ge=0, le=100)
    billing_interval: AllowedBillingInterval
    price_paise: int | None = Field(default=None, ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=10)
    razorpay_plan_id: str | None = Field(default=None, max_length=100)


class PlanUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    extra_creator_slots: int | None = Field(default=None, ge=0, le=100)
    extra_joiner_slots: int | None = Field(default=None, ge=0, le=100)
    price_paise: int | None = Field(default=None, ge=0)
    razorpay_plan_id: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None


class CheckoutCreateRequest(BaseModel):
    plan_id: uuid.UUID


class CheckoutOrderOut(BaseModel):
    payment_id: uuid.UUID
    subscription_id: uuid.UUID
    provider: str
    checkout_mode: str = "order"
    provider_order_id: str | None = None
    provider_subscription_id: str | None = None
    plan_name: str
    amount_paise: int | None
    currency: str
    checkout_payload: dict

class RazorpayVerifyPaymentRequest(BaseModel):
    razorpay_payment_id: str = Field(..., min_length=5, max_length=150)
    razorpay_signature: str = Field(..., min_length=10, max_length=256)
    razorpay_order_id: str | None = Field(default=None, max_length=150)
    razorpay_subscription_id: str | None = Field(default=None, max_length=150)


class DevWebhookSimulateRequest(BaseModel):
    provider_order_id: str
    outcome: Literal["captured", "failed"] = "captured"
    failure_reason: str | None = None


class RefundRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=500)
    amount_paise: int | None = Field(default=None, ge=100)
    revoke_subscription: bool = True


class SubscriptionOut(BaseModel):
    id: uuid.UUID
    plan_id: uuid.UUID
    plan_code: str
    plan_name: str
    entitlement_type: str
    extra_creator_slots: int
    extra_joiner_slots: int
    billing_interval: str
    status: str
    provider: str
    provider_subscription_id: str | None = None
    current_period_start: datetime | None
    current_period_end: datetime | None
    cancel_at_period_end: bool
    created_at: datetime


class PaymentOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_email: str | None = None
    subscription_id: uuid.UUID | None
    plan_name: str | None = None
    provider: str
    provider_order_id: str | None
    provider_payment_id: str | None
    provider_refund_id: str | None = None
    refunded_amount_paise: int = 0
    amount_paise: int | None
    currency: str
    status: str
    failure_reason: str | None
    created_at: datetime


class InvoiceOut(BaseModel):
    id: uuid.UUID
    invoice_number: str
    plan_name_snapshot: str
    amount_paise: int | None
    currency: str
    status: str
    issued_at: datetime

    model_config = {"from_attributes": True}


class BillingSummaryOut(BaseModel):
    can_create_communities: bool
    base_created_slots: int
    bonus_created_slots: int
    max_created_communities: int
    base_joined_slots: int
    bonus_joined_slots: int
    max_joined_communities: int
    subscriptions: list[SubscriptionOut]
    payments: list[PaymentOut]
    invoices: list[InvoiceOut]