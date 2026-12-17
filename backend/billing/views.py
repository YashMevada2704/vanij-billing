from rest_framework import viewsets,mixins,status
from django.db import transaction
from rest_framework.decorators import action
from rest_framework.response import Response
from decimal import Decimal
from django.db.models import Sum
from rest_framework.views import APIView
from datetime import timedelta
from math import ceil

from django.utils import timezone

from .models import Invoice, InvoiceLine, Item, Party
from .serializers import (
    BusinessSerializer,
    InvoiceSerializer,
    ItemSerializer,
    PartySerializer,
    PaymentSerializer,
)


class BusinessScopedViewSet(viewsets.ModelViewSet):
    """Each user only sees and changes their own business's records."""

    def get_queryset(self):
        return super().get_queryset().filter(business=self.request.user.business)

    def perform_create(self, serializer):
        serializer.save(business=self.request.user.business)


class PartyViewSet(BusinessScopedViewSet):
    queryset = Party.objects.all()
    serializer_class = PartySerializer


class ItemViewSet(BusinessScopedViewSet):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer

class InvoiceViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Invoice.objects.select_related("party").prefetch_related(
     "lines__item", "payments"
     )
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        return super().get_queryset().filter(business=self.request.user.business)   

    @transaction.atomic
    def perform_destroy(self, invoice):
        for line in invoice.lines.select_related("item"):
            item = line.item
            if invoice.invoice_type == Invoice.SALE:
                item.stock_quantity += line.quantity
            else:
                item.stock_quantity -= line.quantity
            item.save()
        invoice.delete() 
        
        
    @action(detail=True, methods=["post"])
    def payments(self, request, pk=None):
        invoice = self.get_object()
        serializer = PaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount = serializer.validated_data["amount"]

        if amount > invoice.balance_due:
            return Response(
                {"amount": [f"Cannot be more than the balance due ({invoice.balance_due})."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            serializer.save(invoice=invoice)
            invoice.amount_paid += amount
            invoice.save()

        invoice = self.get_object()
        data = InvoiceSerializer(invoice, context={"request": request}).data
        return Response(data, status=status.HTTP_201_CREATED)  

class BusinessView(APIView):
    def get(self, request):
        return Response(BusinessSerializer(request.user.business).data)

    def put(self, request):
        serializer = BusinessSerializer(
            request.user.business, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class DashboardView(APIView):
    def get(self, request):
        business = request.user.business
        invoices = Invoice.objects.filter(business=business)
        sales = invoices.filter(invoice_type=Invoice.SALE)
        purchases = invoices.filter(invoice_type=Invoice.PURCHASE)

        def total(queryset, field):
            return queryset.aggregate(v=Sum(field))["v"] or Decimal("0")

        low_stock = Item.objects.filter(
            business=business, stock_quantity__lte=5
        ).values("id", "name", "stock_quantity")

        return Response({
            "total_sales": total(sales, "total"),
            "total_purchases": total(purchases, "total"),
            "to_receive": total(sales, "total") - total(sales, "amount_paid"),
            "to_pay": total(purchases, "total") - total(purchases, "amount_paid"),
            "invoice_count": sales.count(),
            "low_stock_items": list(low_stock),
        })     

class ReorderView(APIView):
    """Which items will run out soon, and how many to order."""

    def get(self, request):
        business = request.user.business
        days = 30
        since = timezone.localdate() - timedelta(days=days)

        sold = (
            InvoiceLine.objects.filter(
                invoice__business=business,
                invoice__invoice_type=Invoice.SALE,
                invoice__date__gte=since,
            )
            .values("item")
            .annotate(qty=Sum("quantity"))
        )
        sold_map = {row["item"]: row["qty"] for row in sold}

        results = []
        for item in Item.objects.filter(business=business):
            qty = sold_map.get(item.id)
            if not qty:
                continue  # no sales in the last 30 days, nothing to predict

            daily = qty / days
            stock = item.stock_quantity
            days_left = float(stock / daily) if stock > 0 else 0.0
            suggested = max(0, ceil(daily * 30 - stock))

            if days_left <= 7:
                status = "urgent"
            elif days_left <= 14:
                status = "soon"
            else:
                status = "ok"

            results.append({
                "id": item.id,
                "name": item.name,
                "unit": item.unit,
                "stock": float(stock),
                "sold_last_30_days": float(qty),
                "daily_rate": round(float(daily), 2),
                "days_left": round(days_left, 1),
                "suggested_qty": suggested,
                "status": status,
            })

        results.sort(key=lambda r: r["days_left"])
        return Response(results) 