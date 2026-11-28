from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django import forms
from django.contrib.admin import helpers
from django.http import FileResponse, Http404
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html
from .models import AccountProfile, Patient, Screening, ProviderDocument, refresh_provider_verification_status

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
    list_display = ('account_email', 'role', 'is_approved', 'verification_status', 'specialty')
    list_display_links = ('account_email',)
    list_filter = ('role', 'is_approved', 'verification_status')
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


@admin.register(ProviderDocument)
class ProviderDocumentAdmin(admin.ModelAdmin):
    list_display = ('provider_email', 'document_type', 'specialty', 'status', 'uploaded_at', 'attested_at', 'reviewed_at')
    list_filter = ('document_type', 'status', 'uploaded_at')
    search_fields = ('provider__email', 'provider__first_name', 'provider__last_name', 'specialty')
    fields = (
        'provider', 'document_type', 'specialty', 'file_for_review', 'original_filename',
        'uploaded_at', 'attested_at', 'status', 'review_notes', 'reviewed_by', 'reviewed_at',
    )
    readonly_fields = (
        'provider', 'document_type', 'specialty', 'file_for_review', 'original_filename',
        'uploaded_at', 'attested_at', 'reviewed_by', 'reviewed_at',
    )

    @admin.display(description='Provider email')
    def provider_email(self, document):
        return document.provider.email

    @admin.display(description='Uploaded file')
    def file_for_review(self, document):
        if not document.pk or not document.file:
            return 'No file uploaded'
        url = reverse('admin:core_providerdocument_download', args=[document.pk])
        return format_html('<a href="{}">Download {}</a>', url, document.original_filename)

    def get_urls(self):
        custom_urls = [
            path(
                '<int:document_id>/download/',
                self.admin_site.admin_view(self.download_document),
                name='core_providerdocument_download',
            ),
        ]
        return custom_urls + super().get_urls()

    def download_document(self, request, document_id):
        document = self.get_object(request, document_id)
        if not document or not self.has_view_permission(request, document):
            raise Http404
        try:
            file_handle = document.file.open('rb')
        except (FileNotFoundError, OSError):
            raise Http404
        response = FileResponse(file_handle, as_attachment=True, filename=document.original_filename)
        response['X-Content-Type-Options'] = 'nosniff'
        return response

    def save_model(self, request, obj, form, change):
        if obj.status == ProviderDocument.PENDING:
            obj.reviewed_by = None
            obj.reviewed_at = None
        else:
            obj.reviewed_by = request.user
            obj.reviewed_at = timezone.now()
        super().save_model(request, obj, form, change)
        refresh_provider_verification_status(obj.provider_id)

    def has_delete_permission(self, request, obj=None):
        return False

    def has_add_permission(self, request):
        return False
