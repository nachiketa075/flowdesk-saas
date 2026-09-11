"""Real concurrency test using independent DB connections/threads rather than the
shared-transaction `db`/`client` fixtures (which run every test inside one
connection wrapped in a savepoint, so they can't exhibit genuine row-lock
contention). This directly exercises the SELECT ... FOR UPDATE locking in
ProductRepository.get_for_update / OrderService.confirm_order that's supposed
to prevent two concurrent confirmations from overselling the same product.
"""

import threading

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.business import Business
from app.models.customer import Customer
from app.models.product import Product
from app.models.rbac import Role
from app.models.user import User
from app.schemas.order import OrderCreateRequest, OrderItemCreateRequest
from app.services.order_service import OrderService


def test_concurrent_order_confirmation_does_not_oversell():
    setup_db = SessionLocal()
    try:
        owner_role = setup_db.execute(select(Role).where(Role.name == "OWNER")).scalar_one()
        business = Business(name="Concurrency Test Co")
        setup_db.add(business)
        setup_db.flush()

        owner = User(
            business_id=business.id,
            role_id=owner_role.id,
            email="concurrency-test@example.com",
            hashed_password=hash_password("irrelevant"),
            full_name="Concurrency Owner",
        )
        customer = Customer(business_id=business.id, name="Concurrency Buyer")
        product = Product(
            business_id=business.id,
            sku="CONC-1",
            name="Limited Item",
            cost_price=1,
            selling_price=10,
            current_stock=5,
            minimum_stock=0,
        )
        setup_db.add_all([owner, customer, product])
        setup_db.commit()

        business_id, owner_id, customer_id, product_id = business.id, owner.id, customer.id, product.id
    finally:
        setup_db.close()

    results: list[str] = []
    results_lock = threading.Lock()

    def create_and_confirm(quantity: int) -> None:
        db = SessionLocal()
        try:
            service = OrderService(db, business_id)
            actor = db.get(User, owner_id)
            order = service.create_order(
                OrderCreateRequest(
                    customer_id=customer_id,
                    items=[OrderItemCreateRequest(product_id=product_id, quantity=quantity)],
                ),
                actor,
            )
            try:
                service.confirm_order(order.id, actor)
                outcome = "success"
            except Exception:
                outcome = "failed"
        finally:
            db.close()
        with results_lock:
            results.append(outcome)

    # Stock is 5; two threads each try to buy 3 -- at most one can succeed.
    threads = [threading.Thread(target=create_and_confirm, args=(3,)) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert sorted(results) == ["failed", "success"], (
        "exactly one of the two concurrent confirmations should have succeeded"
    )

    verify_db = SessionLocal()
    try:
        final_product = verify_db.get(Product, product_id)
        assert final_product.current_stock == 2, "stock should reflect exactly one successful sale of 3 units"
    finally:
        verify_db.close()
