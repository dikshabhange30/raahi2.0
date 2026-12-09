import json
import uuid
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_current_user,
    get_current_verified_user,
    require_platform_permission,
)
from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.models.billing import Plan
from app.payments.factory import get_payment_provider
from app.schemas.billing import (
    PlanOut,
    PlanCreateRequest,
    PlanUpdateRequest,
    CheckoutCreateRequest,
    CheckoutOrderOut,
    DevWebhookSimulateRequest,
    RefundRequest,
    SubscriptionOut,
    PaymentOut,
    BillingSummaryOut,
    RazorpayVerifyPaymentRequest,
)
from app.services import billing_service

router = APIRouter(tags=["Subscriptions, Entitlements & Payments"])


@router.get("/plans", response_model=list[PlanOut])
def get_available_plans(db: Session = Depends(get_db)):
    return billing_service.list_active_plans(db)


@router.get("/billing/me", response_model=BillingSummaryOut)
def get_my_billing(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return billing_service.get_user_billing_summary(db, current_user)


@router.post(
    "/billing/checkout",
    response_model=CheckoutOrderOut,
    status_code=status.HTTP_201_CREATED,
)
def start_checkout(
    payload: CheckoutCreateRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    return billing_service.create_checkout_order(
        db, current_user, payload.plan_id
    )

@router.post("/billing/razorpay/verify", response_model=BillingSummaryOut)
def verify_razorpay_payment(
    payload: RazorpayVerifyPaymentRequest,
    current_user: User = Depends(get_current_verified_user),
    db: Session = Depends(get_db),
):
    return billing_service.verify_razorpay_checkout_payment(
        db, current_user, payload
    )


@router.post(
    "/billing/subscriptions/{subscription_id}/cancel",
    response_model=SubscriptionOut,
)
def cancel_my_subscription(
    subscription_id: uuid.UUID,
    immediate_dev_expiry: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return billing_service.cancel_subscription(
        db,
        current_user,
        subscription_id,
        immediate_dev_expiry=immediate_dev_expiry,
    )


@router.post("/webhooks/payments/{provider}")
async def receive_payment_webhook(
    provider: str,
    request: Request,
    x_webhook_signature: str | None = Header(default=None),
    x_razorpay_signature: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    signature = x_razorpay_signature or x_webhook_signature
    return billing_service.process_payment_webhook(
        db,
        provider_name=provider,
        raw_body=raw_body,
        signature_header=signature,
        headers=dict(request.headers),
    )


@router.post("/billing/dev/simulate-webhook")
def dev_simulate_signed_webhook(
    payload: DevWebhookSimulateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if settings.ENVIRONMENT != "development":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Not available in production.",
        )

    provider = get_payment_provider("mock")
    event_body = {
        "event_id": f"evt_mock_{uuid.uuid4().hex[:14]}",
        "event_type": (
            "payment.captured"
            if payload.outcome == "captured"
            else "payment.failed"
        ),
        "provider_order_id": payload.provider_order_id,
        "provider_payment_id": f"pay_mock_{uuid.uuid4().hex[:14]}",
        "failure_reason": payload.failure_reason,
    }
    raw_bytes = json.dumps(event_body).encode("utf-8")
    signature = provider.sign_payload(raw_bytes)

    return billing_service.process_payment_webhook(
        db,
        provider_name="mock",
        raw_body=raw_bytes,
        signature_header=signature,
    )


# ---------------- PLATFORM FINANCE & SUBSCRIPTION ADMIN ---------------- #


@router.get("/platform/billing/plans", response_model=list[PlanOut])
def platform_list_all_plans(
    _: User = Depends(require_platform_permission("subscriptions.manage")),
    db: Session = Depends(get_db),
):
    return db.query(Plan).order_by(Plan.created_at.asc()).all()


@router.post(
    "/platform/billing/plans",
    response_model=PlanOut,
    status_code=status.HTTP_201_CREATED,
)
def platform_create_plan(
    payload: PlanCreateRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("subscriptions.manage")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    return billing_service.platform_create_plan(
        db, actor, payload, ip_address=ip_addr
    )


@router.patch("/platform/billing/plans/{plan_id}", response_model=PlanOut)
def platform_update_plan(
    plan_id: uuid.UUID,
    payload: PlanUpdateRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("subscriptions.manage")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    return billing_service.platform_update_plan(
        db, actor, plan_id, payload, ip_address=ip_addr
    )


@router.get("/platform/billing/payments", response_model=list[PaymentOut])
def platform_list_payments(
    _: User = Depends(require_platform_permission("payments.view")),
    db: Session = Depends(get_db),
):
    return billing_service.platform_list_payments(db)


@router.post(
    "/platform/billing/payments/{payment_id}/refund",
    response_model=PaymentOut,
)
def platform_refund_payment(
    payment_id: uuid.UUID,
    payload: RefundRequest,
    request: Request,
    actor: User = Depends(require_platform_permission("subscriptions.manage")),
    db: Session = Depends(get_db),
):
    ip_addr = request.client.host if request.client else None
    return billing_service.platform_refund_payment(
        db, actor, payment_id, payload, ip_address=ip_addr
    )