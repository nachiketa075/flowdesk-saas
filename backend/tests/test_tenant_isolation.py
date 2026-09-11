def test_business_a_cannot_see_business_b_users(client, register_business):
    a_headers, a_payload = register_business(
        business_name="Business A", email="ownera@isolation.com"
    )
    register_business(business_name="Business B", email="ownerb@isolation.com")

    response = client.get("/api/users", headers=a_headers)
    assert response.status_code == 200

    emails = [u["email"] for u in response.json()["data"]]
    assert emails == ["ownera@isolation.com"]
    assert "ownerb@isolation.com" not in emails


def test_business_a_cannot_update_business_b_user(client, register_business):
    a_headers, _ = register_business(business_name="Business A2", email="ownera2@isolation.com")
    _, b_payload = register_business(business_name="Business B2", email="ownerb2@isolation.com")

    b_user_id = b_payload["user"]["id"]
    response = client.put(
        f"/api/users/{b_user_id}", json={"full_name": "Hijacked"}, headers=a_headers
    )
    # The repository's tenant-scoped query simply won't find a row owned by
    # another business, so this must 404 rather than leak or succeed.
    assert response.status_code == 404
