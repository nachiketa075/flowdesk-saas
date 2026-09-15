"""Mail sending abstraction. Two implementations today:

- ConsoleMailService: logs the email instead of sending it -- used whenever
  SMTP isn't configured, which is the default for local/dev.
- SmtpMailService: sends for real over SMTP (stdlib smtplib, no extra
  dependency) -- used whenever SMTP_HOST is set.

Adding a different real provider later (SendGrid, Resend, SES) means adding
one more class here and a branch in get_mail_service(); callers never touch
provider-specific code, they only ever call `.send(...)`.
"""

import logging
import smtplib
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Protocol

from app.core.config import settings

logger = logging.getLogger("businessos.mail")


class MailService(Protocol):
    def send(
        self,
        to: str,
        subject: str,
        body: str,
        *,
        attachment_filename: str | None = None,
        attachment_content: bytes | None = None,
        attachment_content_type: str = "application/octet-stream",
    ) -> None: ...


class ConsoleMailService:
    """Logs the email instead of sending it -- fine for a demo/dev environment
    with no SMTP credentials configured. Never logs attachment bytes, only its
    filename and size."""

    def send(
        self,
        to: str,
        subject: str,
        body: str,
        *,
        attachment_filename: str | None = None,
        attachment_content: bytes | None = None,
        attachment_content_type: str = "application/octet-stream",
    ) -> None:
        attachment_note = ""
        if attachment_filename:
            size = len(attachment_content) if attachment_content is not None else 0
            attachment_note = f"\n[Attachment: {attachment_filename}, {size} bytes]"
        logger.info("EMAIL -> %s | %s\n%s%s", to, subject, body, attachment_note)


class SmtpMailService:
    """Sends real email over SMTP. Uses implicit TLS (SMTP_SSL) on port 465,
    and STARTTLS on every other port -- covers the two conventions virtually
    every provider (Gmail, SendGrid SMTP relay, Mailgun, SES SMTP) supports,
    without needing an extra settings flag."""

    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        from_email: str,
        from_name: str,
    ):
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.from_email = from_email
        self.from_name = from_name

    def send(
        self,
        to: str,
        subject: str,
        body: str,
        *,
        attachment_filename: str | None = None,
        attachment_content: bytes | None = None,
        attachment_content_type: str = "application/octet-stream",
    ) -> None:
        message = MIMEMultipart()
        message["From"] = f"{self.from_name} <{self.from_email}>" if self.from_name else self.from_email
        message["To"] = to
        message["Subject"] = subject
        message.attach(MIMEText(body, "plain"))

        if attachment_filename and attachment_content is not None:
            maintype, _, subtype = attachment_content_type.partition("/")
            part = MIMEApplication(attachment_content, _subtype=subtype or "octet-stream")
            part.add_header("Content-Disposition", "attachment", filename=attachment_filename)
            message.attach(part)

        smtp_cls = smtplib.SMTP_SSL if self.port == 465 else smtplib.SMTP
        with smtp_cls(self.host, self.port, timeout=15) as server:
            if smtp_cls is smtplib.SMTP:
                server.starttls()
            if self.username and self.password:
                server.login(self.username, self.password)
            server.sendmail(self.from_email, [to], message.as_string())


def get_mail_service() -> MailService:
    if settings.SMTP_HOST:
        return SmtpMailService(
            host=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USERNAME,
            password=settings.SMTP_PASSWORD,
            from_email=settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME,
            from_name=settings.SMTP_FROM_NAME or settings.APP_NAME,
        )
    if settings.ENVIRONMENT == "production":
        raise RuntimeError(
            "SMTP is not configured (SMTP_HOST is empty). Set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, "
            "SMTP_PASSWORD, and SMTP_FROM_EMAIL before sending email in production."
        )
    return ConsoleMailService()
