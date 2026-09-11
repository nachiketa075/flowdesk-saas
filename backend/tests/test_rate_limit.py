"""The global test env raises RATE_LIMIT_LOGIN so other tests aren't throttled
(see conftest.py). This test drives the limiter directly instead, so the
production rate-limiting behavior itself still gets exercised."""

from app.core.rate_limit import limiter


def test_login_endpoint_is_rate_limited(client):
    limiter.reset()
    try:
        responses = [
            client.post("/api/auth/login", json={"email": "nobody@ratelimit.com", "password": "x"})
            for _ in range(1005)
        ]
    finally:
        limiter.reset()

    assert any(r.status_code == 429 for r in responses)
