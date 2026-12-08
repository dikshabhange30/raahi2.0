import sys
from app.db.session import SessionLocal
from app.models.user import User
from app.models.rbac import PlatformRole, UserPlatformRole


def promote_to_platform_owner(email: str) -> None:
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email.lower().strip()).first()
        if not user:
            print(f"Error: No user found with email '{email}'. Register first.")
            return

        owner_role = (
            db.query(PlatformRole)
            .filter(PlatformRole.code == "platform_owner")
            .first()
        )
        if not owner_role:
            print("Error: 'platform_owner' role missing. Run: python -m app.db.seed")
            return

        existing = (
            db.query(UserPlatformRole)
            .filter(
                UserPlatformRole.user_id == user.id,
                UserPlatformRole.role_id == owner_role.id,
            )
            .first()
        )
        if existing:
            print(f"'{email}' is already a Platform Owner.")
            return

        db.add(UserPlatformRole(user_id=user.id, role_id=owner_role.id))
        db.commit()
        print(f"Success: '{email}' has been granted the 'platform_owner' role.")
    finally:
        db.close()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python -m app.db.promote_owner your_email@example.com")
        sys.exit(1)
    promote_to_platform_owner(sys.argv[1])