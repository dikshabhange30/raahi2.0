import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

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
    SubscriptionOut,
    PaymentOut,
    InvoiceOut,
    BillingSummaryOut,
)
from app.services.communication_service import create_notification
from app.services.safety_service import write_audit_log


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def recalculate_user_entitlements(
    db: Session, user_id: uuid.UUID
) -> tuple[UserEntitlement, int, int]:
    """
    1. Automatically transitions any expired active subscriptions to 'expired'.
    2. Sums base free slots (4 create / 6 join) + all active subscription add-ons.
    3. Preserves existing communities/memberships on expiry—only blocks new additions.
    """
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
        if sub.current_period_end and sub.current_period_end <= now:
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

    order_result = provider.create_order(
        internal_payment_id=str(payment.id),
        amount_paise=plan.price_paise,
        currency=plan.currency,
        notes={
            "user_id": str(user.id),
            "plan_code": plan.code,
            "subscription_id": str(subscription.id),
        },
    )

    payment.provider_order_id = order_result.provider_order_id
    db.commit()

    return CheckoutOrderOut(
        payment_id=payment.id,
        subscription_id=subscription.id,
        provider=provider.provider_name,
        provider_order_id=order_result.provider_order_id,
        plan_name=plan.name,
        amount_paise=plan.price_paise,
        currency=plan.currency,
        checkout_payload=order_result.checkout_payload,
    )


def _generate_invoice_number() -> str:
    year = utc_now().strftime("%Y")
    suffix = secrets.token_hex(4).upper()
    return f"RAAHI-{year}-{suffix}"


def process_payment_webhook(
    db: Session,
    provider_name: str,
    raw_body: bytes,
    signature_header: str | None,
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

    event_id = str(payload.get("event_id") or "")
    event_type = str(payload.get("event_type") or "")
    if not event_id or not event_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Webhook payload must include 'event_id' and 'event_type'.",
        )

    if not is_valid_sig:
        # Log rejected unverified attempt with a unique rejection key
        db.add(
            PaymentWebhook(
                provider=provider.provider_name,
                event_id=f"invalid_{uuid.uuid4().hex[:12]}_{event_id}"[:150],
                event_type=event_type,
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

    # Idempotency check: if we already processed this event_id, acknowledge cleanly
    existing_webhook = (
        db.query(PaymentWebhook)
        .filter(PaymentWebhook.event_id == event_id)
        .first()
    )
    if existing_webhook and existing_webhook.processed:
        return {
            "status": "already_processed",
            "event_id": event_id,
        }

    webhook_row = existing_webhook or PaymentWebhook(
        provider=provider.provider_name,
        event_id=event_id,
        event_type=event_type,
        signature_verified=True,
        payload=payload,
        processed=False,
    )
    if not existing_webhook:
        db.add(webhook_row)
        db.flush()

    order_id = payload.get("provider_order_id")
    payment = (
        db.query(Payment)
        .options(
            joinedload(Payment.plan),
            joinedload(Payment.subscription),
        )
        .filter(Payment.provider_order_id == order_id)
        .first()
    )
    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No payment found for order '{order_id}'.",
        )

    now = utc_now()

    if event_type == "payment.captured":
        payment.status = "captured"
        payment.provider_payment_id = payload.get(
            "provider_payment_id", f"mock_pay_{uuid.uuid4().hex[:14]}"
        )

        sub = payment.subscription
        plan = payment.plan
        if sub and plan:
            days = 365 if plan.billing_interval == "yearly" else 30
            sub.status = "active"
            sub.current_period_start = now
            sub.current_period_end = now + timedelta(days=days)
            sub.cancel_at_period_end = False

        # Create invoice if not already created
        existing_invoice = (
            db.query(Invoice)
            .filter(Invoice.payment_id == payment.id)
            .first()
        )
        if not existing_invoice:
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

        webhook_row.processed = True
        db.flush()

        # Recalculate user's total creator/joiner slots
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

    elif event_type == "payment.failed":
        payment.status = "failed"
        payment.failure_reason = payload.get(
            "failure_reason", "Payment declined by provider."
        )
        if payment.subscription and payment.subscription.status == "pending":
            payment.subscription.status = "past_due"
        webhook_row.processed = True
        db.commit()

    else:
        webhook_row.processed = True
        db.commit()

    return {"status": "processed", "event_id": event_id}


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
        sub.cancel_at_period_end = True
        sub.cancelled_at = now
        db.commit()

    db.refresh(sub)
    return _serialize_subscription(sub)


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
        current_period_start=sub.current_period_start,
        current_period_end=sub.current_period_end,
        cancel_at_period_end=sub.cancel_at_period_end,
        created_at=sub.created_at,
    )


def get_user_billing_summary(
    db: Session, user: User
) -> BillingSummaryOut:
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
        .options(joinedload(Payment.plan))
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
        payments=[
            PaymentOut(
                id=p.id,
                user_id=p.user_id,
                subscription_id=p.subscription_id,
                plan_name=p.plan.name if p.plan else None,
                provider=p.provider,
                provider_order_id=p.provider_order_id,
                provider_payment_id=p.provider_payment_id,
                amount_paise=p.amount_paise,
                currency=p.currency,
                status=p.status,
                failure_reason=p.failure_reason,
                created_at=p.created_at,
            )
            for p in payments
        ],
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
    return [
        PaymentOut(
            id=p.id,
            user_id=p.user_id,
            user_email=p.user.email if p.user else None,
            subscription_id=p.subscription_id,
            plan_name=p.plan.name if p.plan else None,
            provider=p.provider,
            provider_order_id=p.provider_order_id,
            provider_payment_id=p.provider_payment_id,
            amount_paise=p.amount_paise,
            currency=p.currency,
            status=p.status,
            failure_reason=p.failure_reason,
            created_at=p.created_at,
        )
        for p in rows
    ]