from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.rbac import PlatformRole, Permission, RolePermission
from app.models.billing import Plan

PERMISSIONS = [
    ("platform.all", "Full wildcard access for Platform Owner"),
    ("users.view", "View platform user directory"),
    ("users.suspend", "Suspend or restrict user accounts"),
    ("users.gender_correction", "Approve or reject gender correction requests"),
    ("communities.view", "View all public and private communities"),
    ("communities.restrict", "Restrict, suspend, or remove communities"),
    ("creators.manage", "Warn creators or revoke community creation privileges"),
    ("reports.view_all", "View escalated and owner-targeted safety reports"),
    ("reports.resolve", "Investigate and resolve safety reports"),
    ("appeals.review", "Review and decide on moderation appeals"),
    ("staff.manage", "Create staff accounts and assign platform roles"),
    ("subscriptions.manage", "Manage subscription plans and user entitlements"),
    ("payments.view", "View payment transactions, invoices, and webhooks"),
    ("analytics.view_platform", "View platform-wide analytics"),
    ("audit.view", "View immutable platform audit logs"),
]

ROLES = {
    "platform_owner": {
        "name": "Platform Owner",
        "description": "Founder / Company owner with full platform authority.",
        "permissions": ["platform.all"],
    },
    "platform_admin": {
        "name": "Platform Administrator",
        "description": "Manages users, communities, creators, and platform operations.",
        "permissions": [
            "users.view",
            "users.suspend",
            "users.gender_correction",
            "communities.view",
            "communities.restrict",
            "creators.manage",
            "reports.view_all",
            "reports.resolve",
            "appeals.review",
            "analytics.view_platform",
            "audit.view",
        ],
    },
    "safety_moderator": {
        "name": "Safety Moderator",
        "description": "Investigates safety reports, owner complaints, and appeals.",
        "permissions": [
            "users.view",
            "users.suspend",
            "communities.view",
            "communities.restrict",
            "creators.manage",
            "reports.view_all",
            "reports.resolve",
            "appeals.review",
            "audit.view",
        ],
    },
    "support_staff": {
        "name": "Support Staff",
        "description": "Handles user support and verified gender correction requests.",
        "permissions": [
            "users.view",
            "users.gender_correction",
            "communities.view",
        ],
    },
    "finance_admin": {
        "name": "Finance & Billing Administrator",
        "description": "Manages subscription plans, payments, and revenue analytics.",
        "permissions": [
            "users.view",
            "subscriptions.manage",
            "payments.view",
            "analytics.view_platform",
        ],
    },
}

DEFAULT_PLANS = [
    {
        "code": "joiner_plus_monthly",
        "name": "Joiner Circle Pass (Monthly)",
        "description": "Adds +6 extra community joining slots (12 total joined communities) without changing creator limits.",
        "entitlement_type": "joiner_slots",
        "extra_creator_slots": 0,
        "extra_joiner_slots": 6,
        "billing_interval": "monthly",
        "price_paise": 900,
    },
    {
        "code": "creator_plus_monthly",
        "name": "Community Steward Pass (Monthly)",
        "description": "Adds +6 extra community creation slots (10 total owned communities) for active organizers.",
        "entitlement_type": "creator_slots",
        "extra_creator_slots": 6,
        "extra_joiner_slots": 0,
        "billing_interval": "monthly",
        "price_paise": 4900,
    },
    {
        "code": "raahi_bundle_yearly",
        "name": "Raahi Complete Circle Bundle (Yearly)",
        "description": "Adds +6 creator slots and +9 joiner slots for power community builders.",
        "entitlement_type": "bundle",
        "extra_creator_slots": 8,
        "extra_joiner_slots": 10,
        "billing_interval": "yearly",
        "price_paise": 9900,
    },
]


def seed_rbac(db: Session) -> None:
    perm_map: dict[str, Permission] = {}
    for code, desc in PERMISSIONS:
        perm = db.query(Permission).filter(Permission.code == code).first()
        if not perm:
            perm = Permission(code=code, description=desc)
            db.add(perm)
            db.flush()
        perm_map[code] = perm

    for role_code, info in ROLES.items():
        role = db.query(PlatformRole).filter(PlatformRole.code == role_code).first()
        if not role:
            role = PlatformRole(
                code=role_code,
                name=info["name"],
                description=info["description"],
            )
            db.add(role)
            db.flush()

        for perm_code in info["permissions"]:
            perm = perm_map[perm_code]
            exists = (
                db.query(RolePermission)
                .filter(
                    RolePermission.role_id == role.id,
                    RolePermission.permission_id == perm.id,
                )
                .first()
            )
            if not exists:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))

    db.commit()
    print("Platform roles and permissions seeded successfully.")


def seed_plans(db: Session) -> None:
    for item in DEFAULT_PLANS:
        existing = db.query(Plan).filter(Plan.code == item["code"]).first()
        if not existing:
            db.add(Plan(**item, currency="INR", is_active=True))
        else:
            existing.price_paise = item["price_paise"]
    db.commit()
    print("Default subscription plans seeded with INR prices successfully.")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed_rbac(db)
        seed_plans(db)
    finally:
        db.close()