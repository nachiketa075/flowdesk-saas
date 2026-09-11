"""Mail sending abstraction. The console backend below is the only implementation
today; swapping in SMTP/SendGrid/SES later means adding one class here, not
touching any caller."""

import logging
from typing import Protocol

logger = logging.getLogger("businessos.mail")


class MailService(Protocol):
    def send(self, to: str, subject: str, body: str) -> None: ...


class ConsoleMailService:
    """Logs the email instead of sending it -- fine for a demo/dev environment
    with no SMTP credentials configured."""

    def send(self, to: str, subject: str, body: str) -> None:
        logger.info("EMAIL -> %s | %s\n%s", to, subject, body)


def get_mail_service() -> MailService:
    return ConsoleMailService()
