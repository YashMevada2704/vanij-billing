from decimal import Decimal

from rest_framework.test import APITestCase

from .models import Business, Item, Party


class BillingApiTests(APITestCase):
    def setUp(self):
        # setUp runs before every test: register a shop and log in
        res = self.client.post(
            "/api/auth/register/",
            {
                "username": "ravi",
                "password": "Str0ng!Pass#9",
                "business_name": "Ravi Traders",
                "state": "Gujarat",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + res.data["access"])

        self.business = Business.objects.get(owner__username="ravi")
        self.item = Item.objects.create(
            business=self.business,
            name="Rice 25kg",
            sale_price=Decimal("1000"),
            purchase_price=Decimal("800"),
            gst_rate=Decimal("5"),
            stock_quantity=Decimal("50"),
        )
        self.local = Party.objects.create(
            business=self.business, name="Local Shop", state="Gujarat"
        )
        self.outside = Party.objects.create(
            business=self.business, name="Delhi Shop", state="Delhi"
        )
        self.supplier = Party.objects.create(
            business=self.business,
            name="Rice Mill",
            party_type="supplier",
            state="Gujarat",
        )

    def make_sale(self, party, quantity="10"):
        return self.client.post(
            "/api/invoices/",
            {
                "invoice_type": "sale",
                "party": party.id,
                "lines": [{"item": self.item.id, "quantity": quantity}],
            },
            format="json",
        )

    # ---------- login ----------
    def test_login_and_me(self):
        res = self.client.post(
            "/api/auth/login/",
            {"username": "ravi", "password": "Str0ng!Pass#9"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("access", res.data)
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.data["business"], "Ravi Traders")

    def test_api_requires_login(self):
        self.client.credentials()  # remove the token
        self.assertEqual(self.client.get("/api/items/").status_code, 401)

    # ---------- GST ----------
    def test_same_state_splits_into_cgst_and_sgst(self):
        res = self.make_sale(self.local)
        self.assertEqual(res.status_code, 201, res.data)
        # 10 x 1000 = 10000, GST 5% = 500 -> 250 + 250
        self.assertEqual(Decimal(res.data["subtotal"]), Decimal("10000.00"))
        self.assertEqual(Decimal(res.data["cgst"]), Decimal("250.00"))
        self.assertEqual(Decimal(res.data["sgst"]), Decimal("250.00"))
        self.assertEqual(Decimal(res.data["igst"]), Decimal("0.00"))
        self.assertEqual(Decimal(res.data["total"]), Decimal("10500.00"))

    def test_other_state_uses_igst(self):
        res = self.make_sale(self.outside)
        self.assertEqual(Decimal(res.data["igst"]), Decimal("500.00"))
        self.assertEqual(Decimal(res.data["cgst"]), Decimal("0.00"))
        self.assertEqual(Decimal(res.data["sgst"]), Decimal("0.00"))
        self.assertEqual(Decimal(res.data["total"]), Decimal("10500.00"))

    def test_invoice_number_is_generated(self):
        res = self.make_sale(self.local)
        self.assertTrue(res.data["number"].startswith("INV-"))

    def test_quantity_must_be_positive(self):
        res = self.make_sale(self.local, quantity="0")
        self.assertEqual(res.status_code, 400)

    # ---------- stock ----------
    def test_sale_reduces_stock_and_delete_restores_it(self):
        res = self.make_sale(self.local, quantity="10")
        self.item.refresh_from_db()
        self.assertEqual(self.item.stock_quantity, Decimal("40.00"))

        deleted = self.client.delete(f"/api/invoices/{res.data['id']}/")
        self.assertEqual(deleted.status_code, 204)
        self.item.refresh_from_db()
        self.assertEqual(self.item.stock_quantity, Decimal("50.00"))

    def test_purchase_increases_stock(self):
        res = self.client.post(
            "/api/invoices/",
            {
                "invoice_type": "purchase",
                "party": self.supplier.id,
                "lines": [{"item": self.item.id, "quantity": "20"}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.stock_quantity, Decimal("70.00"))

    # ---------- payments ----------
    def test_payments_update_status_and_block_overpayment(self):
        res = self.make_sale(self.local)
        url = f"/api/invoices/{res.data['id']}/payments/"

        part = self.client.post(url, {"amount": "4000", "mode": "upi"}, format="json")
        self.assertEqual(part.status_code, 201, part.data)
        self.assertEqual(part.data["status"], "partial")
        self.assertEqual(Decimal(part.data["balance_due"]), Decimal("6500.00"))

        too_much = self.client.post(url, {"amount": "9999"}, format="json")
        self.assertEqual(too_much.status_code, 400)

        rest = self.client.post(url, {"amount": "6500"}, format="json")
        self.assertEqual(rest.data["status"], "paid")

    # ---------- data separation between shops ----------
    def test_users_only_see_their_own_items(self):
        other = self.client.post(
            "/api/auth/register/",
            {
                "username": "meena",
                "password": "An0ther!Pass#7",
                "business_name": "Meena Store",
            },
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + other.data["access"])
        self.assertEqual(self.client.get("/api/items/").data, [])

    def test_cannot_invoice_another_shops_party(self):
        other = self.client.post(
            "/api/auth/register/",
            {
                "username": "meena",
                "password": "An0ther!Pass#7",
                "business_name": "Meena Store",
            },
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + other.data["access"])
        res = self.make_sale(self.local, quantity="1")  # party belongs to Ravi
        self.assertEqual(res.status_code, 400)

    # ---------- dashboard and reorder ----------
    def test_dashboard_totals(self):
        res = self.make_sale(self.local)
        self.client.post(
            f"/api/invoices/{res.data['id']}/payments/",
            {"amount": "500"},
            format="json",
        )
        dash = self.client.get("/api/dashboard/").data
        self.assertEqual(Decimal(str(dash["total_sales"])), Decimal("10500.00"))
        self.assertEqual(Decimal(str(dash["to_receive"])), Decimal("10000.00"))

    def test_reorder_suggestion(self):
        shirt = Item.objects.create(
            business=self.business,
            name="Shirt",
            sale_price=Decimal("500"),
            gst_rate=Decimal("5"),
            stock_quantity=Decimal("20"),
        )
        self.client.post(
            "/api/invoices/",
            {
                "invoice_type": "sale",
                "party": self.local.id,
                "lines": [{"item": shirt.id, "quantity": "15"}],
            },
            format="json",
        )
        # stock is now 5, sold 15 in 30 days -> 0.5 per day -> 10 days left
        rows = self.client.get("/api/reorder/").data
        row = next(r for r in rows if r["name"] == "Shirt")
        self.assertEqual(row["status"], "soon")
        self.assertEqual(row["days_left"], 10.0)
        self.assertEqual(row["suggested_qty"], 10)