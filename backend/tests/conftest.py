import os

# Point every subsequent import at the test database. Must run before app.core.config
# is imported, since Settings is cached at first access.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://businessos:businessos@localhost:5432/businessos_test",
)
# The auth-endpoint rate limit is real product behavior, but it would otherwise
# throttle the many rapid registrations other tests in this suite perform.
os.environ["RATE_LIMIT_LOGIN"] = "1000/minute"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.database import engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.permission_service import refresh_permission_cache  # noqa: E402
from scripts.seed_rbac import seed_rbac  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    """Migrate the test database once per session, then seed the fixed RBAC rows."""
    config = Config("alembic.ini")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    seed_rbac()
    yield


@pytest.fixture
def db(migrated_database) -> Session:
    """Each test runs inside a transaction that is rolled back afterwards, so tests
    never see each other's data and the schema is only built once."""
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    refresh_permission_cache(session)

    yield session

    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db: Session) -> TestClient:
    def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def register_business(client: TestClient):
    """Registers a fresh tenant and returns (auth_headers, response_payload)."""

    def _register(
        business_name: str = "Test Business",
        email: str = "owner@testbusiness.com",
        password: str = "TestPass123",
        full_name: str = "Test Owner",
    ):
        response = client.post(
            "/api/auth/register",
            json={
                "business_name": business_name,
                "full_name": full_name,
                "email": email,
                "password": password,
            },
        )
        assert response.status_code == 201, response.text
        payload = response.json()["data"]
        headers = {"Authorization": f"Bearer {payload['access_token']}"}
        return headers, payload

    return _register
