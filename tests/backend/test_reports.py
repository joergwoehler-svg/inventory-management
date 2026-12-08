"""
Tests for the reports endpoints (quarterly and monthly trends).
"""
import pytest


class TestReportsEndpoints:
    """Reports must agree with /api/orders and honour the global filters."""

    def test_quarterly_matches_orders_totals(self, client):
        orders = client.get("/api/orders").json()
        quarterly = client.get("/api/reports/quarterly").json()

        assert sum(q["total_orders"] for q in quarterly) == len(orders)
        for q in quarterly:
            assert q["quarter"].startswith("Q")
            assert 0 <= q["fulfillment_rate"] <= 100

    def test_monthly_matches_orders_totals(self, client):
        orders = client.get("/api/orders").json()
        monthly = client.get("/api/reports/monthly-trends").json()

        assert sum(m["order_count"] for m in monthly) == len(orders)
        # Chronological order is what the month-over-month table relies on
        assert [m["month"] for m in monthly] == sorted(m["month"] for m in monthly)

    @pytest.mark.parametrize("params", [
        {"status": "Delivered"},
        {"warehouse": "all", "category": "all", "status": "all"},
    ])
    def test_status_filter_applies_to_both_endpoints(self, client, params):
        orders = client.get("/api/orders", params=params).json()
        quarterly = client.get("/api/reports/quarterly", params=params).json()
        monthly = client.get("/api/reports/monthly-trends", params=params).json()

        assert sum(q["total_orders"] for q in quarterly) == len(orders)
        assert sum(m["order_count"] for m in monthly) == len(orders)

    def test_month_filter_applies(self, client):
        monthly_all = client.get("/api/reports/monthly-trends").json()
        target = monthly_all[0]["month"]

        monthly = client.get("/api/reports/monthly-trends", params={"month": target}).json()
        assert [m["month"] for m in monthly] == [target]

    def test_quarter_filter_applies(self, client):
        quarterly = client.get("/api/reports/quarterly", params={"month": "Q1-2025"}).json()
        assert all(q["quarter"] == "Q1-2025" for q in quarterly)

    def test_no_matches_returns_empty_list(self, client):
        response = client.get("/api/reports/quarterly", params={"warehouse": "Nowhere"})
        assert response.status_code == 200
        assert response.json() == []
