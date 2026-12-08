# Exports all models so SQLAlchemy and Alembic automatically recognize every table.

from app.models.user import (
    User,
    UserProfile,
    UserEntitlement,
    UserSession,
    VerificationToken,
    GenderCorrectionRequest,
)
from app.models.rbac import (
    PlatformRole,
    Permission,
    RolePermission,
    UserPlatformRole,
)

__all__ = [
    "User",
    "UserProfile",
    "UserEntitlement",
    "UserSession",
    "VerificationToken",
    "GenderCorrectionRequest",
    "PlatformRole",
    "Permission",
    "RolePermission",
    "UserPlatformRole",
]