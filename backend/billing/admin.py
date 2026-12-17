from django.contrib import admin
from .models import Business, Invoice, InvoiceLine, Item, Party

admin.site.register(Business)
admin.site.register(Party)
admin.site.register(Item)
admin.site.register(Invoice)
admin.site.register(InvoiceLine)