"""
Role-Based Access Control (RBAC) dependencies for protected FastAPI endpoints.
"""

from __future__ import annotations

from fastapi import Depends, HTTPException, status

from ..models.user import User
from ..routers.auth import get_current_user


def require_roles(*allowed_roles: str):
    """Ensure the authenticated active user holds one of the allowed RBAC roles."""
    normalized_allowed = {role.strip().lower() for role in allowed_roles if role.strip()}

    def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        user_role = (getattr(current_user, "role", "user") or "user").strip().lower()
        if user_role not in normalized_allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions to access this resource.",
            )
        return current_user

    return _role_guard
