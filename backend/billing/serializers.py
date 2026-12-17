from django.db import transaction
from rest_framework import serializers

from .models import Business, Invoice, InvoiceLine, Item, Party, Payment

class PartySerializer(serializers.ModelSerializer):
    class Meta:
        model = Party
        fields = ["id", "name", "party_type", "phone", "gstin", "state"]


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = Item
        fields = [
            "id", "name", "hsn_code", "unit",
            "sale_price", "purchase_price", "gst_rate", "stock_quantity",
        ]

class InvoiceLineSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source="item.name", read_only=True)

    class Meta:
        model = InvoiceLine
        fields = [
            "id", "item", "item_name", "quantity", "unit_price", "gst_rate",
            "taxable_amount", "cgst", "sgst", "igst", "line_total",
        ]
        read_only_fields = ["taxable_amount", "cgst", "sgst", "igst", "line_total"]

    def validate_quantity(self, value):
            if value <= 0:
                raise serializers.ValidationError("Quantity must be greater than zero.")
            return value    

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ["id", "amount", "date", "mode", "reference"]

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value    

class BusinessSerializer(serializers.ModelSerializer):
    class Meta:
        model = Business
        fields = ["id", "name", "gstin", "phone", "state", "address", "upi_id"]

class InvoiceSerializer(serializers.ModelSerializer):
    lines = InvoiceLineSerializer(many=True)
    party_name = serializers.CharField(source="party.name", read_only=True)
    party_phone = serializers.CharField(source="party.phone", read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    status = serializers.CharField(read_only=True)

    class Meta:
        model = Invoice
        fields = [
            "id", "invoice_type", "number", "party", "party_name","party_phone", "date", "lines",
            "subtotal", "cgst", "sgst", "igst", "total", "amount_paid","balance_due", "status","payments",
            "amount_paid",
        ]
        read_only_fields = [
            "number", "subtotal", "cgst", "sgst", "igst", "total", "amount_paid",
        ]

    def validate_party(self, party):
        business = self.context["request"].user.business
        if party.business_id != business.id:
            raise serializers.ValidationError("Party not found.")
        return party

    def validate_lines(self, lines):
        if not lines:
            raise serializers.ValidationError("Add at least one item.")
        business = self.context["request"].user.business
        for line in lines:
            if line["item"].business_id != business.id:
                raise serializers.ValidationError("Item not found.")
        return lines

    @transaction.atomic
    def create(self, validated_data):
        lines_data = validated_data.pop("lines")
        business = self.context["request"].user.business

        invoice = Invoice.objects.create(business=business, **validated_data)
        invoice.number = f"INV-{invoice.id:05d}"

        for line_data in lines_data:
            item = line_data["item"]
            if "unit_price" not in line_data:
                if invoice.invoice_type == Invoice.SALE:
                    line_data["unit_price"] = item.sale_price
                else:
                    line_data["unit_price"] = item.purchase_price
            if "gst_rate" not in line_data:
                line_data["gst_rate"] = item.gst_rate
            InvoiceLine.objects.create(invoice=invoice, **line_data)

            if invoice.invoice_type == Invoice.SALE:
                item.stock_quantity -= line_data["quantity"]
            else:
                item.stock_quantity += line_data["quantity"]
            item.save()

        invoice.calculate_totals()
        return invoice        