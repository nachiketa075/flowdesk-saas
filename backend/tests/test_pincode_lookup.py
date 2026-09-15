import httpx
import pytest


def _login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


class _FakeResponse:
    def __init__(self, payload, status_code=200):
        self._payload = payload
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("error", request=None, response=self)

    def json(self):
        return self._payload


def _mock_upstream(monkeypatch, *, payload=None, raises=None, status_code=200):
    def fake_get(url, timeout=None):
        if raises:
            raise raises
        return _FakeResponse(payload, status_code=status_code)

    monkeypatch.setattr("app.services.pincode_lookup_service.httpx.get", fake_get)


def test_pincode_lookup_requires_authentication(client):
    assert client.get("/api/settings/pincode/400097").status_code == 401


def test_pincode_lookup_requires_permission(client, register_business):
    owner_headers, _ = register_business(email="pincode-perm@settings.com")
    employee = client.post(
        "/api/users",
        json={"full_name": "Employee", "email": "pincode-employee@settings.com", "role": "EMPLOYEE"},
        headers=owner_headers,
    ).json()["data"]
    employee_headers = _login(client, "pincode-employee@settings.com", employee["temporary_password"])

    assert client.get("/api/settings/pincode/400097", headers=employee_headers).status_code == 403
    assert client.get("/api/settings/pincode/400097", headers=owner_headers).status_code == 200


@pytest.mark.parametrize("invalid", ["00000", "000000", "12345", "1234567", "abcdef", "40009A"])
def test_pincode_lookup_rejects_invalid_format(client, register_business, invalid):
    headers, _ = register_business(email=f"pincode-fmt-{invalid}@settings.com")
    response = client.get(f"/api/settings/pincode/{invalid}", headers=headers)
    assert response.status_code == 422


def test_pincode_lookup_returns_single_match(client, register_business, monkeypatch):
    headers, _ = register_business(email="pincode-single@settings.com")
    _mock_upstream(monkeypatch, payload=[{
        "Status": "Success",
        "PostOffice": [{"Name": "Malad East", "District": "Mumbai", "State": "Maharashtra"}],
    }])

    response = client.get("/api/settings/pincode/400097", headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["available"] is True
    assert data["matches"] == [{
        "post_office": "Malad East", "city": "Mumbai", "state": "Maharashtra",
        "country": "India", "postal_code": "400097",
    }]


def test_pincode_lookup_returns_multiple_matches(client, register_business, monkeypatch):
    headers, _ = register_business(email="pincode-multi@settings.com")
    _mock_upstream(monkeypatch, payload=[{
        "Status": "Success",
        "PostOffice": [
            {"Name": "Sector 62", "District": "Gautam Buddh Nagar", "State": "Uttar Pradesh"},
            {"Name": "Noida Sector 62 IT Park", "District": "Gautam Buddh Nagar", "State": "Uttar Pradesh"},
        ],
    }])

    response = client.get("/api/settings/pincode/201309", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["available"] is True
    assert len(data["matches"]) == 2
    assert {m["post_office"] for m in data["matches"]} == {"Sector 62", "Noida Sector 62 IT Park"}


def test_pincode_lookup_no_match_found(client, register_business, monkeypatch):
    headers, _ = register_business(email="pincode-nomatch@settings.com")
    _mock_upstream(monkeypatch, payload=[{"Status": "Error", "PostOffice": None}])

    response = client.get("/api/settings/pincode/999999", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["available"] is True
    assert data["matches"] == []


def test_pincode_lookup_upstream_unavailable(client, register_business, monkeypatch):
    headers, _ = register_business(email="pincode-down@settings.com")
    _mock_upstream(monkeypatch, raises=httpx.ConnectTimeout("timed out"))

    response = client.get("/api/settings/pincode/400097", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["available"] is False
    assert data["matches"] == []


def test_pincode_lookup_upstream_bad_response(client, register_business, monkeypatch):
    headers, _ = register_business(email="pincode-bad@settings.com")
    _mock_upstream(monkeypatch, payload={"unexpected": "shape"})

    response = client.get("/api/settings/pincode/400097", headers=headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["available"] is False
    assert data["matches"] == []


def test_pincode_lookup_is_tenant_agnostic_read_only(client, register_business, monkeypatch):
    """The lookup is a stateless proxy -- it must never touch or be scoped by
    business data, so it succeeds identically for any authenticated tenant."""
    headers_a, _ = register_business(business_name="Tenant A", email="pincode-tenant-a@settings.com")
    headers_b, _ = register_business(business_name="Tenant B", email="pincode-tenant-b@settings.com")
    _mock_upstream(monkeypatch, payload=[{
        "Status": "Success",
        "PostOffice": [{"Name": "Indiranagar", "District": "Bengaluru", "State": "Karnataka"}],
    }])

    for headers in (headers_a, headers_b):
        response = client.get("/api/settings/pincode/560038", headers=headers)
        assert response.status_code == 200
        assert response.json()["data"]["matches"][0]["city"] == "Bengaluru"
