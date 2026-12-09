import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.payments.razorpay_provider import RazorpayPaymentProvider

from app.core.config import settings
from app.models.user import User, UserEntitlement
from app.models.billing import (
    Plan,
    Subscription,
    Payment,
    PaymentWebhook,
    Invoice,
)
from app.payments.factory import get_payment_provider
from app.schemas.billing import (
    PlanCreateRequest,
    PlanUpdateRequest,
    CheckoutOrderOut,
    RefundRequest,
    SubscriptionOut,
    PaymentOut,
    InvoiceOut,
    BillingSummaryOut,
    RazorpayVerifyPaymentRequest,
)
from app.services.communication_service import create_notification
from app.services.safety_service import write_audit_log


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def recalculate_user_entitlements(
    db: Session, user_id: uuid.UUID
) -> tuple[UserEntitlement, int, int]:
    now = utc_now()

    active_subs = (
        db.query(Subscription)
        .options(joinedload(Subscription.plan))
        .filter(
            Subscription.user_id == user_id,
            Subscription.status == "active",
        )
        .all()
    )

    bonus_created = 0
    bonus_joined = 0
    changed = False

    for sub in active_subs:
        end_dt = _as_utc(sub.current_period_end)
        if end_dt and end_dt <= now:
            sub.status = "expired"
            changed = True
            continue

        if sub.plan:
            bonus_created += sub.plan.extra_creator_slots
            bonus_joined += sub.plan.extra_joiner_slots

    entitlement = (
        db.query(UserEntitlement)
        .filter(UserEntitlement.user_id == user_id)
        .with_for_update()
        .first()
    )
    if not entitlement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User entitlement record not found.",
        )

    new_max_created = settings.FREE_MAX_CREATED_COMMUNITIES + bonus_created
    new_max_joined = settings.FREE_MAX_JOINED_COMMUNITIES + bonus_joined

    if (
        entitlement.max_created_communities != new_max_created
        or entitlement.max_joined_communities != new_max_joined
        or changed
    ):
        entitlement.max_created_communities = new_max_created
        entitlement.max_joined_communities = new_max_joined
        db.commit()
        db.refresh(entitlement)

    return entitlement, bonus_created, bonus_joined


def list_active_plans(db: Session) -> list[Plan]:
    return (
        db.query(Plan)
        .filter(Plan.is_active.is_(True))
        .order_by(Plan.created_at.asc())
        .all()
    )


def create_checkout_order(
    db: Session, user: User, plan_id: uuid.UUID
) -> CheckoutOrderOut:
    plan = (
        db.query(Plan)
        .filter(Plan.id == plan_id, Plan.is_active.is_(True))
        .first()
    )
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected subscription plan is not available.",
        )

    provider = get_payment_provider()

    subscription = Subscription(
        user_id=user.id,
        plan_id=plan.id,
        status="pending",
        provider=provider.provider_name,
    )
    db.add(subscription)
    db.flush()

    payment = Payment(
        user_id=user.id,
        subscription_id=subscription.id,
        plan_id=plan.id,
        provider=provider.provider_name,
        amount_paise=plan.price_paise,
        currency=plan.currency,
        status="created",
    )
    db.add(payment)
    db.flush()

    notes = {
        "user_id": str(user.id),
        "plan_code": plan.code,
        "subscription_id": str(subscription.id),
    }

    # If Razorpay is active and a recurring Razorpay plan ID is configured,
    # create an auto-renewing Subscription; otherwise create a standard Order.
    if provider.provider_name == "razorpay" and plan.razorpay_plan_id:
        total_cycles = 12 if plan.billing_interval == "monthly" else 5
        order_result = provider.create_subscription(
            provider_plan_id=plan.razorpay_plan_id,
            total_count=total_cycles,
            notes=notes,
        )
        subscription.provider_subscription_id = (
            order_result.provider_subscription_id
        )
    else:
        order_result = provider.create_order(
            internal_payment_id=str(payment.id),
            amount_paise=plan.price_paise,
            currency=plan.currency,
            notes=notes,
        )
        payment.provider_order_id = order_result.provider_order_id

    # Attach prefill details for Razorpay Checkout modal on frontend
    checkout_payload = dict(order_result.checkout_payload)
    checkout_payload["prefill"] = {
        "name": user.profile.full_name if user.profile else "",
        "email": user.email,
    }
    checkout_payload["description"] = plan.name

    db.commit()

    return CheckoutOrderOut(
        payment_id=payment.id,
        subscription_id=subscription.id,
        provider=provider.provider_name,
        checkout_mode=order_result.checkout_mode,
        provider_order_id=order_result.provider_order_id,
        provider_subscription_id=order_result.provider_subscription_id,
        plan_name=plan.name,
        amount_paise=plan.price_paise,
        currency=plan.currency,
        checkout_payload=checkout_payload,
    )


def _generate_invoice_number() -> str:
    year = utc_now().strftime("%Y")
    suffix = secrets.token_hex(4).upper()
    return f"RAAHI-{year}-{suffix}"


def _ensure_invoice(
    db: Session, payment: Payment, sub: Subscription | None, plan: Plan | None
) -> None:
    existing = (
        db.query(Invoice).filter(Invoice.payment_id == payment.id).first()
    )
    if not existing:
        db.add(
            Invoice(
                invoice_number=_generate_invoice_number(),
                user_id=payment.user_id,
                subscription_id=sub.id if sub else None,
                payment_id=payment.id,
                amount_paise=payment.amount_paise,
                currency=payment.currency,
                status="paid",
                plan_name_snapshot=plan.name if plan else "Raahi Plan",
            )
        )


def process_payment_webhook(
    db: Session,
    provider_name: str,
    raw_body: bytes,
    signature_header: str | None,
    headers: dict | None = None,
) -> dict:
    provider = get_payment_provider(provider_name)
    is_valid_sig = provider.verify_webhook_signature(raw_body, signature_header)

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed JSON webhook payload.",
        )

    event = provider.parse_webhook_event(payload, headers=headers)
    if not event.event_id or not event.event_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Webhook payload must include an event ID and event type.",
        )

    if not is_valid_sig:
        db.add(
            PaymentWebhook(
                provider=provider.provider_name,
                event_id=f"invalid_{uuid.uuid4().hex[:12]}_{event.event_id}"[:150],
                event_type=event.event_type,
                signature_verified=False,
                payload=payload,
                processed=False,
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook signature.",
        )

    # Idempotency check
    existing_webhook = (
        db.query(PaymentWebhook)
        .filter(PaymentWebhook.event_id == event.event_id)
        .first()
    )
    if existing_webhook and existing_webhook.processed:
        return {"status": "already_processed", "event_id": event.event_id}

    webhook_row = existing_webhook or PaymentWebhook(
        provider=provider.provider_name,
        event_id=event.event_id,
        event_type=event.event_type,
        signature_verified=True,
        payload=payload,
        processed=False,
    )
    if not existing_webhook:
        db.add(webhook_row)
        db.flush()

    now = utc_now()

    # 1. ONE-TIME ORDER CAPTURED
    if event.event_type == "payment.captured":
        payment = (
            db.query(Payment)
            .options(joinedload(Payment.plan), joinedload(Payment.subscription))
            .filter(Payment.provider_order_id == event.provider_order_id)
            .first()
        )
        if not payment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No payment found for order '{event.provider_order_id}'.",
            )

        payment.status = "captured"
        payment.provider_payment_id = (
            event.provider_payment_id or f"pay_{uuid.uuid4().hex[:14]}"
        )
        if event.amount_paise is not None:
            payment.amount_paise = event.amount_paise

        sub = payment.subscription
        plan = payment.plan
        if sub and plan:
            days = 365 if plan.billing_interval == "yearly" else 30
            sub.status = "active"
            sub.current_period_start = now
            sub.current_period_end = now + timedelta(days=days)
            sub.cancel_at_period_end = False

        _ensure_invoice(db, payment, sub, plan)
        webhook_row.processed = True
        db.flush()

        recalculate_user_entitlements(db, payment.user_id)
        create_notification(
            db,
            user_id=payment.user_id,
            notification_type="subscription_activated",
            title=f"Subscription Activated: {plan.name if plan else 'Raahi Pass'}",
            body="Your increased community capacity is now active.",
            link_url="/creator/subscription",
        )
        db.commit()

    # 2. AUTO-RENEWAL OR INITIAL RECURRING SUBSCRIPTION CHARGED (RAZORPAY)
    elif event.event_type == "subscription.charged":
        sub = (
            db.query(Subscription)
            .options(joinedload(Subscription.plan))
            .filter(
                Subscription.provider_subscription_id
                == event.provider_subscription_id
            )
            .first()
        )
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No subscription found for '{event.provider_subscription_id}'.",
            )

        plan = sub.plan
        days = 365 if (plan and plan.billing_interval == "yearly") else 30
        sub.status = "active"
        sub.current_period_start = event.period_start or now
        sub.current_period_end = event.period_end or (now + timedelta(days=days))
        sub.cancel_at_period_end = False

        # Reuse initial pending payment if first charge; create new payment row on renewals
        pending_pay = (
            db.query(Payment)
            .filter(
                Payment.subscription_id == sub.id,
                Payment.status == "created",
            )
            .first()
        )
        if pending_pay:
            payment = pending_pay
            payment.status = "captured"
            payment.provider_payment_id = (
                event.provider_payment_id or f"pay_{uuid.uuid4().hex[:14]}"
            )
            if event.amount_paise is not None:
                payment.amount_paise = event.amount_paise
        else:
            payment = Payment(
                user_id=sub.user_id,
                subscription_id=sub.id,
                plan_id=sub.plan_id,
                provider=provider.provider_name,
                provider_payment_id=(
                    event.provider_payment_id or f"pay_{uuid.uuid4().hex[:14]}"
                ),
                amount_paise=(
                    event.amount_paise
                    if event.amount_paise is not None
                    else (plan.price_paise if plan else None)
                ),
                currency=plan.currency if plan else "INR",
                status="captured",
            )
            db.add(payment)
            db.flush()

        _ensure_invoice(db, payment, sub, plan)
        webhook_row.processed = True
        db.flush()

        recalculate_user_entitlements(db, sub.user_id)
        create_notification(
            db,
            user_id=sub.user_id,
            notification_type="subscription_renewed",
            title=f"Pass Active: {plan.name if plan else 'Raahi Pass'}",
            body="Your subscription payment was confirmed and your capacity slots are active.",
            link_url="/creator/subscription",
        )
        db.commit()

    # 3. SUBSCRIPTION HALTED / CANCELLED / COMPLETED BY GATEWAY
    elif event.event_type in (
        "subscription.halted",
        "subscription.cancelled",
        "subscription.completed",
    ):
        sub = (
            db.query(Subscription)
            .filter(
                Subscription.provider_subscription_id
                == event.provider_subscription_id
            )
            .first()
        )
        if sub:
            sub.status = (
                "past_due"
                if event.event_type == "subscription.halted"
                else "expired"
            )
            sub.cancelled_at = now
            db.flush()
            recalculate_user_entitlements(db, sub.user_id)
        webhook_row.processed = True
        db.commit()

    # 4. PAYMENT FAILED
    elif event.event_type == "payment.failed":
        payment = (
            db.query(Payment)
            .options(joinedload(Payment.subscription))
            .filter(Payment.provider_order_id == event.provider_order_id)
            .first()
        )
        if payment:
            payment.status = "failed"
            payment.failure_reason = (
                event.failure_reason or "Payment declined by provider."
            )
            if payment.subscription and payment.subscription.status == "pending":
                payment.subscription.status = "past_due"
        webhook_row.processed = True
        db.commit()

    # 5. REFUND PROCESSED WEBHOOK
    elif event.event_type in ("refund.processed", "payment.refunded"):
        payment = (
            db.query(Payment)
            .options(joinedload(Payment.subscription))
            .filter(Payment.provider_payment_id == event.provider_payment_id)
            .first()
        )
        if payment:
            payment.status = "refunded"
            payment.provider_refund_id = event.provider_refund_id
            if event.amount_paise is not None:
                payment.refunded_amount_paise = event.amount_paise
            invoice = (
                db.query(Invoice)
                .filter(Invoice.payment_id == payment.id)
                .first()
            )
            if invoice:
                invoice.status = "refunded"
            if payment.subscription and payment.subscription.status == "active":
                payment.subscription.status = "cancelled"
                payment.subscription.cancelled_at = now
                db.flush()
                recalculate_user_entitlements(db, payment.user_id)
        webhook_row.processed = True
        db.commit()

    else:
        webhook_row.processed = True
        db.commit()

    return {"status": "processed", "event_id": event.event_id}

def verify_razorpay_checkout_payment(
    db: Session,
    user: User,
    payload: RazorpayVerifyPaymentRequest,
) -> BillingSummaryOut:
    """
    Cryptographically verifies the Razorpay Checkout callback signature using
    RAZORPAY_KEY_SECRET and immediately activates the subscription & invoice.
    Idempotent so subsequent Razorpay webhooks will never double-activate.
    """
    provider = RazorpayPaymentProvider()
    now = utc_now()

    if payload.razorpay_order_id:
        is_valid = provider.verify_checkout_order_signature(
            razorpay_order_id=payload.razorpay_order_id,
            razorpay_payment_id=payload.razorpay_payment_id,
            razorpay_signature=payload.razorpay_signature,
        )
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Razorpay payment signature.",
            )

        payment = (
            db.query(Payment)
            .options(joinedload(Payment.plan), joinedload(Payment.subscription))
            .filter(
                Payment.provider_order_id == payload.razorpay_order_id,
                Payment.user_id == user.id,
            )
            .first()
        )
        if not payment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Matching payment order not found for your account.",
            )

        if payment.status != "captured":
            payment.status = "captured"
            payment.provider_payment_id = payload.razorpay_payment_id
            sub = payment.subscription
            plan = payment.plan
            if sub and plan:
                days = 365 if plan.billing_interval == "yearly" else 30
                sub.status = "active"
                sub.current_period_start = now
                sub.current_period_end = now + timedelta(days=days)
                sub.cancel_at_period_end = False

            _ensure_invoice(db, payment, sub, plan)
            db.flush()
            recalculate_user_entitlements(db, user.id)
            create_notification(
                db,
                user_id=user.id,
                notification_type="subscription_activated",
                title=f"Subscription Activated: {plan.name if plan else 'Raahi Pass'}",
                body="Your Razorpay payment was verified and your extra community slots are now active.",
                link_url="/creator/subscription",
            )
            db.commit()

        return get_user_billing_summary(db, user)

    if payload.razorpay_subscription_id:
        is_valid = provider.verify_checkout_subscription_signature(
            razorpay_subscription_id=payload.razorpay_subscription_id,
            razorpay_payment_id=payload.razorpay_payment_id,
            razorpay_signature=payload.razorpay_signature,
        )
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Razorpay subscription signature.",
            )

        sub = (
            db.query(Subscription)
            .options(joinedload(Subscription.plan))
            .filter(
                Subscription.provider_subscription_id
                == payload.razorpay_subscription_id,
                Subscription.user_id == user.id,
            )
            .first()
        )
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Matching subscription not found for your account.",
            )

        already_recorded = (
            db.query(Payment)
            .filter(
                Payment.provider_payment_id == payload.razorpay_payment_id,
                Payment.status == "captured",
            )
            .first()
        )
        if not already_recorded:
            plan = sub.plan
            days = 365 if (plan and plan.billing_interval == "yearly") else 30
            sub.status = "active"
            sub.current_period_start = now
            sub.current_period_end = now + timedelta(days=days)
            sub.cancel_at_period_end = False

            payment = (
                db.query(Payment)
                .filter(
                    Payment.subscription_id == sub.id,
                    Payment.status == "created",
                )
                .first()
            )
            if payment:
                payment.status = "captured"
                payment.provider_payment_id = payload.razorpay_payment_id
            else:
                payment = Payment(
                    user_id=user.id,
                    subscription_id=sub.id,
                    plan_id=sub.plan_id,
                    provider="razorpay",
                    provider_payment_id=payload.razorpay_payment_id,
                    amount_paise=plan.price_paise if plan else None,
                    currency=plan.currency if plan else "INR",
                    status="captured",
                )
                db.add(payment)
                db.flush()

            _ensure_invoice(db, payment, sub, plan)
            db.flush()
            recalculate_user_entitlements(db, user.id)
            create_notification(
                db,
                user_id=user.id,
                notification_type="subscription_activated",
                title=f"Auto-Renewing Pass Active: {plan.name if plan else 'Raahi Pass'}",
                body="Your Razorpay subscription is verified and your extra community slots are active.",
                link_url="/creator/subscription",
            )
            db.commit()

        return get_user_billing_summary(db, user)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Either razorpay_order_id or razorpay_subscription_id is required.",
    )


def cancel_subscription(
    db: Session,
    user: User,
    subscription_id: uuid.UUID,
    immediate_dev_expiry: bool = False,
) -> SubscriptionOut:
    sub = (
        db.query(Subscription)
        .options(joinedload(Subscription.plan))
        .filter(
            Subscription.id == subscription_id,
            Subscription.user_id == user.id,
        )
        .first()
    )
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found.",
        )

    if sub.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel subscription in '{sub.status}' state.",
        )

    now = utc_now()
    if immediate_dev_expiry and settings.ENVIRONMENT == "development":
        sub.status = "expired"
        sub.current_period_end = now
        sub.cancelled_at = now
        db.flush()
        recalculate_user_entitlements(db, user.id)
    else:
        # Cancel auto-renewal at Razorpay if this is a recurring gateway subscription
        if sub.provider_subscription_id:
            provider = get_payment_provider(sub.provider)
            provider.cancel_subscription(
                sub.provider_subscription_id, cancel_at_cycle_end=True
            )
        sub.cancel_at_period_end = True
        sub.cancelled_at = now
        db.commit()

    db.refresh(sub)
    return _serialize_subscription(sub)


def platform_refund_payment(
    db: Session,
    actor: User,
    payment_id: uuid.UUID,
    payload: RefundRequest,
    ip_address: str | None = None,
) -> PaymentOut:
    payment = (
        db.query(Payment)
        .options(
            joinedload(Payment.user),
            joinedload(Payment.plan),
            joinedload(Payment.subscription),
        )
        .filter(Payment.id == payment_id)
        .first()
    )
    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment record not found.",
        )
    if payment.status != "captured":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only captured payments can be refunded (current status: '{payment.status}').",
        )
    if not payment.provider_payment_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment is missing provider payment reference.",
        )

    refund_amount = (
        payload.amount_paise
        if payload.amount_paise is not None
        else payment.amount_paise
    )
    if (
        payment.amount_paise is not None
        and refund_amount is not None
        and refund_amount > payment.amount_paise
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Refund amount cannot exceed the captured payment amount.",
        )

    provider = get_payment_provider(payment.provider)
    refund_result = provider.refund_payment(
        provider_payment_id=payment.provider_payment_id,
        amount_paise=refund_amount,
        notes={"reason": payload.reason.strip(), "actor_id": str(actor.id)},
    )

    now = utc_now()
    payment.status = "refunded"
    payment.provider_refund_id = refund_result.provider_refund_id
    payment.refunded_amount_paise = refund_result.amount_paise or (
        refund_amount or 0
    )

    invoice = (
        db.query(Invoice).filter(Invoice.payment_id == payment.id).first()
    )
    if invoice:
        invoice.status = "refunded"

    if payload.revoke_subscription and payment.subscription:
        if payment.subscription.provider_subscription_id:
            try:
                provider.cancel_subscription(
                    payment.subscription.provider_subscription_id,
                    cancel_at_cycle_end=False,
                )
            except Exception:
                pass
        payment.subscription.status = "cancelled"
        payment.subscription.cancelled_at = now
        db.flush()
        recalculate_user_entitlements(db, payment.user_id)

    create_notification(
        db,
        user_id=payment.user_id,
        notification_type="payment_refunded",
        title="Payment Refunded",
        body=f"Refund issued for {payment.plan.name if payment.plan else 'your pass'}. Reason: {payload.reason.strip()[:140]}",
        link_url="/creator/subscription",
    )

    write_audit_log(
        db,
        actor=actor,
        action="platform.refund_payment",
        resource_type="payment",
        resource_id=str(payment.id),
        details={
            "provider_refund_id": payment.provider_refund_id,
            "refunded_amount_paise": payment.refunded_amount_paise,
            "reason": payload.reason.strip(),
        },
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(payment)

    return _serialize_payment(payment)


def _serialize_subscription(sub: Subscription) -> SubscriptionOut:
    plan = sub.plan
    return SubscriptionOut(
        id=sub.id,
        plan_id=sub.plan_id,
        plan_code=plan.code if plan else "",
        plan_name=plan.name if plan else "Plan",
        entitlement_type=plan.entitlement_type if plan else "bundle",
        extra_creator_slots=plan.extra_creator_slots if plan else 0,
        extra_joiner_slots=plan.extra_joiner_slots if plan else 0,
        billing_interval=plan.billing_interval if plan else "monthly",
        status=sub.status,
        provider=sub.provider,
        provider_subscription_id=sub.provider_subscription_id,
        current_period_start=sub.current_period_start,
        current_period_end=sub.current_period_end,
        cancel_at_period_end=sub.cancel_at_period_end,
        created_at=sub.created_at,
    )


def _serialize_payment(p: Payment) -> PaymentOut:
    return PaymentOut(
        id=p.id,
        user_id=p.user_id,
        user_email=p.user.email if p.user else None,
        subscription_id=p.subscription_id,
        plan_name=p.plan.name if p.plan else None,
        provider=p.provider,
        provider_order_id=p.provider_order_id,
        provider_payment_id=p.provider_payment_id,
        provider_refund_id=p.provider_refund_id,
        refunded_amount_paise=p.refunded_amount_paise or 0,
        amount_paise=p.amount_paise,
        currency=p.currency,
        status=p.status,
        failure_reason=p.failure_reason,
        created_at=p.created_at,
    )


def get_user_billing_summary(db: Session, user: User) -> BillingSummaryOut:
    entitlement, bonus_created, bonus_joined = recalculate_user_entitlements(
        db, user.id
    )

    subs = (
        db.query(Subscription)
        .options(joinedload(Subscription.plan))
        .filter(Subscription.user_id == user.id)
        .order_by(Subscription.created_at.desc())
        .all()
    )

    payments = (
        db.query(Payment)
        .options(joinedload(Payment.plan), joinedload(Payment.user))
        .filter(Payment.user_id == user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )

    invoices = (
        db.query(Invoice)
        .filter(Invoice.user_id == user.id)
        .order_by(Invoice.issued_at.desc())
        .all()
    )

    return BillingSummaryOut(
        can_create_communities=entitlement.can_create_communities,
        base_created_slots=settings.FREE_MAX_CREATED_COMMUNITIES,
        bonus_created_slots=bonus_created,
        max_created_communities=entitlement.max_created_communities,
        base_joined_slots=settings.FREE_MAX_JOINED_COMMUNITIES,
        bonus_joined_slots=bonus_joined,
        max_joined_communities=entitlement.max_joined_communities,
        subscriptions=[_serialize_subscription(s) for s in subs],
        payments=[_serialize_payment(p) for p in payments],
        invoices=[
            InvoiceOut.model_validate(inv, from_attributes=True)
            for inv in invoices
        ],
    )


# ---------------- PLATFORM FINANCE & PLAN ADMINISTRATION ---------------- #


def platform_create_plan(
    db: Session,
    actor: User,
    payload: PlanCreateRequest,
    ip_address: str | None = None,
) -> Plan:
    normalized_code = payload.code.lower().strip()
    existing = db.query(Plan).filter(Plan.code == normalized_code).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Plan code '{normalized_code}' already exists.",
        )

    plan = Plan(
        code=normalized_code,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        entitlement_type=payload.entitlement_type,
        extra_creator_slots=payload.extra_creator_slots,
        extra_joiner_slots=payload.extra_joiner_slots,
        billing_interval=payload.billing_interval,
        price_paise=payload.price_paise,
        currency=payload.currency.upper().strip(),
        razorpay_plan_id=(
            payload.razorpay_plan_id.strip()
            if payload.razorpay_plan_id
            else None
        ),
        is_active=True,
    )
    db.add(plan)
    db.flush()

    write_audit_log(
        db,
        actor=actor,
        action="platform.create_plan",
        resource_type="plan",
        resource_id=str(plan.id),
        details={"code": plan.code, "price_paise": plan.price_paise},
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(plan)
    return plan


def platform_update_plan(
    db: Session,
    actor: User,
    plan_id: uuid.UUID,
    payload: PlanUpdateRequest,
    ip_address: str | None = None,
) -> Plan:
    plan = db.query(Plan).filter(Plan.id == plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found.",
        )

    if payload.name is not None:
        plan.name = payload.name.strip()
    if payload.description is not None:
        plan.description = payload.description.strip()
    if payload.extra_creator_slots is not None:
        plan.extra_creator_slots = payload.extra_creator_slots
    if payload.extra_joiner_slots is not None:
        plan.extra_joiner_slots = payload.extra_joiner_slots
    if payload.price_paise is not None:
        plan.price_paise = payload.price_paise
    if payload.razorpay_plan_id is not None:
        plan.razorpay_plan_id = payload.razorpay_plan_id.strip() or None
    if payload.is_active is not None:
        plan.is_active = payload.is_active

    write_audit_log(
        db,
        actor=actor,
        action="platform.update_plan",
        resource_type="plan",
        resource_id=str(plan.id),
        details={
            "code": plan.code,
            "price_paise": plan.price_paise,
            "razorpay_plan_id": plan.razorpay_plan_id,
            "is_active": plan.is_active,
        },
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(plan)
    return plan


def platform_list_payments(
    db: Session, limit: int = 100
) -> list[PaymentOut]:
    rows = (
        db.query(Payment)
        .options(joinedload(Payment.user), joinedload(Payment.plan))
        .order_by(Payment.created_at.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_payment(p) for p in rows]