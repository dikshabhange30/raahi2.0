# Let's create an idempotent seed script so your database starts with the exact Platform Roles and Permissions we designed.

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.rbac import PlatformRole, Permission, RolePermission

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


def seed_rbac(db: Session) -> None:
    # 1. Insert permissions if missing
    perm_map: dict[str, Permission] = {}
    for code, desc in PERMISSIONS:
        perm = db.query(Permission).filter(Permission.code == code).first()
        if not perm:
            perm = Permission(code=code, description=desc)
            db.add(perm)
            db.flush()
        perm_map[code] = perm

    # 2. Insert roles and map permissions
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


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed_rbac(db)
    finally:
        db.close()