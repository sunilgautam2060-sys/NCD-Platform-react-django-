from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django import forms
from django.contrib.admin import helpers
from .models import AccountProfile, Patient, Screening

User = get_user_model()


class EmailAdminLabel:
    def __init__(self, email, pk):
        self.email = email
        self.pk = pk

    def __str__(self):
        return self.email


class EmailActionCheckboxMixin:
    def account_identifier(self, obj):
        raise NotImplementedError

    def account_email_for_object(self, obj):
        raise NotImplementedError

    def action_checkbox(self, obj):
        attrs = {
            'class': 'action-select',
            'aria-label': f'Select this object for an action - {self.account_identifier(obj)}',
        }
        checkbox = forms.CheckboxInput(attrs, lambda value: False)
        return checkbox.render(helpers.ACTION_CHECKBOX_NAME, str(obj.pk))

    def changeform_view(self, request, object_id=None, form_url='', extra_context=None):
        obj = self.get_object(request, object_id) if object_id else None
        account_email = self.account_email_for_object(obj) if obj else None
        extra_context = dict(extra_context or {})
        if account_email:
            extra_context['subtitle'] = account_email
        response = super().changeform_view(request, object_id, form_url, extra_context)
        if account_email and getattr(response, 'context_data', None) is not None:
            response.context_data['original'] = EmailAdminLabel(account_email, obj.pk)
        return response


class EmailFirstUserAdmin(EmailActionCheckboxMixin, DjangoUserAdmin):
    """Use the account email as the visible identifier in Django admin."""

    list_display = ('email', 'first_name', 'last_name', 'is_staff', 'is_active')
    list_display_links = ('email',)
    ordering = ('email',)
    search_fields = ('email', 'first_name', 'last_name')

    def account_identifier(self, obj):
        return obj.email

    def account_email_for_object(self, obj):
        return obj.email

    def get_fieldsets(self, request, obj=None):
        fieldsets = super().get_fieldsets(request, obj)
        if obj is None:
            return fieldsets
        # The unique username is an internal key when two roles share email.
        # Keep it stable and out of the user-facing account detail form.
        return [
            (title, {**options, 'fields': tuple(field for field in options['fields'] if field != 'username')})
            for title, options in fieldsets
        ]


admin.site.unregister(User)
admin.site.register(User, EmailFirstUserAdmin)


@admin.register(AccountProfile)
class AccountProfileAdmin(EmailActionCheckboxMixin, admin.ModelAdmin):
    list_display = ('account_email', 'role', 'is_approved', 'specialty')
    list_display_links = ('account_email',)
    list_filter = ('role', 'is_approved')
    list_editable = ('is_approved',)
    search_fields = ('user__email', 'user__first_name', 'user__last_name')

    @admin.display(description='Email / sign-in')
    def account_email(self, profile):
        return profile.user.email

    def account_identifier(self, profile):
        return profile.user.email

    def account_email_for_object(self, profile):
        return profile.user.email

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        form_field = super().formfield_for_foreignkey(db_field, request, **kwargs)
        if db_field.name == 'user' and form_field:
            form_field.label_from_instance = lambda user: user.email
        return form_field

admin.site.register(Patient)
admin.site.register(Screening)
