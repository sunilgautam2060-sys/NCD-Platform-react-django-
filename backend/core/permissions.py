from rest_framework.permissions import BasePermission
from .models import AccountProfile


def account_role(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return 'provider'
    try:
        profile = user.account_profile
    except AttributeError:
        return None
    if profile.role == 'provider' and not profile.is_approved:
        return None
    return profile.role


def linked_patient_id(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return None
    try:
        profile = user.account_profile
    except AttributeError:
        return None
    return profile.patient_id if profile.role == 'patient' else None


def provider_verification_status(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return AccountProfile.VERIFICATION_APPROVED
    try:
        profile = user.account_profile
    except AttributeError:
        return None
    return profile.verification_status if profile.role == AccountProfile.PROVIDER else None


class IsClinicAccount(BasePermission):
    message = 'A patient or provider account is required.'

    def has_permission(self, request, view):
        role = account_role(request.user)
        return role == 'patient' or (
            role == 'provider'
            and provider_verification_status(request.user) == AccountProfile.VERIFICATION_APPROVED
        )


class IsProvider(BasePermission):
    message = 'Provider access is required for this action.'

    def has_permission(self, request, view):
        return (
            account_role(request.user) == 'provider'
            and provider_verification_status(request.user) == AccountProfile.VERIFICATION_APPROVED
        )


class IsProviderEnrollmentUser(BasePermission):
    message = 'An approved provider account is required.'

    def has_permission(self, request, view):
        return account_role(request.user) == AccountProfile.PROVIDER


