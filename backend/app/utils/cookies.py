from fastapi import Response

from app.core.config import settings

REFRESH_COOKIE_NAME = "refresh_token"


def set_refresh_cookie(response: Response, token: str) -> None:
    # Frontend and backend are commonly deployed on different subdomains/
    # domains (e.g. a static host for the SPA, a separate host for the API).
    # A cross-site fetch only carries the cookie if it's SameSite=None, which
    # in turn requires Secure — so both are tied to ENVIRONMENT=="production"
    # rather than hardcoded, since local dev serves both from localhost
    # (same-site) over plain HTTP.
    is_production = settings.ENVIRONMENT == "production"
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=is_production,
        samesite="none" if is_production else "lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path="/api/auth",
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/auth")
