"""Domain exceptions, mapped to HTTP responses by handlers registered in main.py.

Services/repositories raise these instead of HTTPException so business logic
stays framework-agnostic and error responses stay consistent across the API.
"""

from fastapi import status


class AppError(Exception):
    status_code: int = status.HTTP_400_BAD_REQUEST
    code: str = "bad_request"

    def __init__(self, message: str, code: str | None = None):
        self.message = message
        if code:
            self.code = code
        super().__init__(message)


class NotFoundError(AppError):
    status_code = status.HTTP_404_NOT_FOUND
    code = "not_found"


class ConflictError(AppError):
    status_code = status.HTTP_409_CONFLICT
    code = "conflict"


class ValidationAppError(AppError):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    code = "validation_error"


class AuthenticationError(AppError):
    status_code = status.HTTP_401_UNAUTHORIZED
    code = "authentication_error"


class PermissionDeniedError(AppError):
    status_code = status.HTTP_403_FORBIDDEN
    code = "permission_denied"


class BusinessRuleError(AppError):
    """Raised when an operation is structurally valid but violates a business rule
    (e.g. selling more stock than available)."""

    status_code = status.HTTP_400_BAD_REQUEST
    code = "business_rule_violation"


class MailDeliveryError(AppError):
    """Raised when an outbound email could not be delivered by the configured
    mail provider (SMTP connection/auth failure, etc). Callers must log the
    underlying exception themselves before raising this -- only this generic,
    provider-detail-free message is allowed to reach the client."""

    status_code = status.HTTP_502_BAD_GATEWAY
    code = "mail_delivery_failed"
