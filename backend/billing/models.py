from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


def money(value):
    """Round to 2 decimal places the way accounts expect."""
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

class Business(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="business"
    )
    name = models.CharField(max_length=200)
    gstin = models.CharField(max_length=15, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    state = models.CharField(max_length=50, blank=True)
    address = models.TextField(blank=True)
    upi_id = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return self.name


class Party(models.Model):
    CUSTOMER = "customer"
    SUPPLIER = "supplier"
    PARTY_TYPES = [(CUSTOMER, "Customer"), (SUPPLIER, "Supplier")]

    business = models.ForeignKey(Business, on_delete=models.CASCADE, related_name="parties")
    name = models.CharField(max_length=200)
    party_type = models.CharField(max_length=10, choices=PARTY_TYPES, default=CUSTOMER)
    phone = models.CharField(max_length=20, blank=True)
    gstin = models.CharField(max_length=15, blank=True)
    state = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return self.name

class Item(models.Model):
    business = models.ForeignKey(Business, on_delete=models.CASCADE, related_name="items")
    name = models.CharField(max_length=200)
    hsn_code = models.CharField(max_length=10, blank=True)
    unit = models.CharField(max_length=20, default="pcs")
    sale_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    purchase_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    def __str__(self):
        return self.name        

class Invoice(models.Model):
    SALE = "sale"
    PURCHASE = "purchase"
    INVOICE_TYPES = [(SALE, "Sale"), (PURCHASE, "Purchase")]

    business = models.ForeignKey(Business, on_delete=models.CASCADE, related_name="invoices")
    party = models.ForeignKey(Party, on_delete=models.PROTECT, related_name="invoices")
    invoice_type = models.CharField(max_length=10, choices=INVOICE_TYPES, default=SALE)
    number = models.CharField(max_length=30, blank=True)
    date = models.DateField(default=timezone.localdate)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cgst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    sgst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    igst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def __str__(self):
        return f"{self.number} - {self.party.name}"

    @property
    def is_interstate(self):
        shop_state = self.business.state.strip().lower()
        party_state = self.party.state.strip().lower()
        return bool(shop_state and party_state and shop_state != party_state)

    @property
    def balance_due(self):
        return self.total - self.amount_paid

    @property
    def status(self):
        if self.amount_paid <= 0:
            return "unpaid"
        if self.amount_paid >= self.total:
            return "paid"
        return "partial"

    def calculate_totals(self):
        subtotal = cgst = sgst = igst = Decimal("0")
        for line in self.lines.all():
            line.calculate(self.is_interstate)
            line.save()
            subtotal += line.taxable_amount
            cgst += line.cgst
            sgst += line.sgst
            igst += line.igst
        self.subtotal = subtotal
        self.cgst = cgst
        self.sgst = sgst
        self.igst = igst
        self.total = subtotal + cgst + sgst + igst
        self.save()

class InvoiceLine(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="lines")
    item = models.ForeignKey(Item, on_delete=models.PROTECT)
    quantity = models.DecimalField(max_digits=12, decimal_places=2, default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    taxable_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cgst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    sgst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    igst = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def calculate(self, interstate):
        taxable = self.quantity * self.unit_price
        tax = taxable * self.gst_rate / 100

        self.taxable_amount = money(taxable)
        if interstate:
            self.igst = money(tax)
            self.cgst = Decimal("0.00")
            self.sgst = Decimal("0.00")
        else:
            self.cgst = money(tax / 2)
            self.sgst = money(tax / 2)
            self.igst = Decimal("0.00")
        self.line_total = self.taxable_amount + self.cgst + self.sgst + self.igst

class Payment(models.Model):
    MODES = [
        ("cash", "Cash"),
        ("upi", "UPI"),
        ("bank", "Bank transfer"),
        ("card", "Card"),
        ("cheque", "Cheque"),
    ]

    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    date = models.DateField(default=timezone.localdate)
    mode = models.CharField(max_length=10, choices=MODES, default="cash")
    reference = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"{self.amount} on {self.invoice.number}"        