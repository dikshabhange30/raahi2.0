# Create Auth & RBAC Dependencies (backend/app/api/deps.py)
# Why: FastAPI dependencies let us protect any route with a single line 
# like Depends(get_current_user) or Depends(require_platform_permission("users.suspend")).

import uuid
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session, joinedload

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User
from app.models.rbac import UserPlatformRole, RolePermission, Permission

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization header.",
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )

    user = (
        db.query(User)
        .options(
            joinedload(User.profile),
            joinedload(User.entitlement),
            joinedload(User.platform_roles).joinedload(UserPlatformRole.role),
        )
        .filter(User.id == user_id)
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found.",
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {user.status}.",
        )

    return user


def get_current_verified_user(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before performing this action.",
        )
    return current_user


def require_platform_permission(required_permission: str):
    """
    Dependency factory that verifies the authenticated user holds a platform
    role granting either 'platform.all' or the specific `required_permission`.
    """

    def _permission_checker(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        if not current_user.platform_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Platform administrative privileges required.",
            )

        user_permissions = (
            db.query(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .join(UserPlatformRole, UserPlatformRole.role_id == RolePermission.role_id)
            .filter(UserPlatformRole.user_id == current_user.id)
            .all()
        )
        granted = {row[0] for row in user_permissions}

        if "platform.all" not in granted and required_permission not in granted:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing required platform permission: {required_permission}",
            )

        return current_user

    return _permission_checker