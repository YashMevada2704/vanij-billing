from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BusinessView,
    DashboardView,
    InvoiceViewSet,
    ItemViewSet,
    PartyViewSet,
    ReorderView,
)

router = DefaultRouter()
router.register("parties", PartyViewSet)
router.register("items", ItemViewSet)
router.register("invoices", InvoiceViewSet)

urlpatterns = [
    path("business/", BusinessView.as_view()),
    path("dashboard/", DashboardView.as_view()),
    path("", include(router.urls)),
    path("reorder/", ReorderView.as_view()),
]