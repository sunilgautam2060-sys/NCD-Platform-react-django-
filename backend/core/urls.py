from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AppointmentViewSet,
    ChangePasswordView,
    CurrentAccountView,
    NotificationViewSet,
    PatientRegistrationView,
    PatientViewSet,
    ProviderListView,
    ProviderDocumentListCreateView,
    ProviderDocumentFileView,
    ProfileUpdateView,
    ProviderRegistrationView,
    ScreeningViewSet,
    SignInView,
    SignOutView,
    health_check,
)

router = DefaultRouter()
router.register(r'patients', PatientViewSet, basename='patient')
router.register(r'appointments', AppointmentViewSet, basename='appointment')
router.register(r'notifications', NotificationViewSet, basename='notification')

# Nested screening routes under patient
screening_router = DefaultRouter()
screening_router.register(r'screenings', ScreeningViewSet, basename='patient-screening')

urlpatterns = [
    path('health/', health_check, name='health-check'),
    path('auth/register/patient/', PatientRegistrationView.as_view(), name='patient-register'),
    path('auth/register/provider/', ProviderRegistrationView.as_view(), name='provider-register'),
    path('auth/sign-in/', SignInView.as_view(), name='sign-in'),
    path('auth/me/', CurrentAccountView.as_view(), name='current-account'),
    path('auth/sign-out/', SignOutView.as_view(), name='sign-out'),
    path('auth/password/', ChangePasswordView.as_view(), name='change-password'),
    path('auth/profile/', ProfileUpdateView.as_view(), name='profile-update'),
    path('providers/', ProviderListView.as_view(), name='provider-list'),
    path('provider-documents/', ProviderDocumentListCreateView.as_view(), name='provider-document-list-create'),
    path('provider-documents/<int:document_id>/file/', ProviderDocumentFileView.as_view(), name='provider-document-file'),
    path('', include(router.urls)),
    path('patients/<int:patient_pk>/', include(screening_router.urls)),
]
