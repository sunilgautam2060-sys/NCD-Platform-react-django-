from django.db import models
from django.conf import settings
from django.core.exceptions import ValidationError
from pathlib import Path
from uuid import uuid4


MAX_PROVIDER_DOCUMENT_SIZE = 10 * 1024 * 1024


def validate_provider_document_file(upload):
    if upload.size > MAX_PROVIDER_DOCUMENT_SIZE:
        raise ValidationError('Document file must be 10 MB or smaller.')

    extension = Path(upload.name).suffix.lower()
    if extension not in {'.pdf', '.jpg', '.jpeg', '.png'}:
        raise ValidationError('Upload a PDF, JPG, or PNG document.')

    header = upload.read(8)
    upload.seek(0)
    is_pdf = extension == '.pdf' and header.startswith(b'%PDF-')
    is_jpeg = extension in {'.jpg', '.jpeg'} and header.startswith(b'\xff\xd8\xff')
    is_png = extension == '.png' and header.startswith(b'\x89PNG\r\n\x1a\n')
    if not (is_pdf or is_jpeg or is_png):
        raise ValidationError('The file contents do not match a supported PDF, JPG, or PNG type.')


def provider_document_upload_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f'provider-documents/{instance.provider_id}/{uuid4().hex}{extension}'


class Patient(models.Model):
    id = models.BigAutoField(primary_key=True)
    name = models.CharField(max_length=255)
    date_of_birth = models.DateField()
    sex = models.CharField(max_length=20)
    contact = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'patients'
        ordering = ['-created_at']

    def __str__(self):
        return self.name


class Screening(models.Model):
    SCREENING_TYPES = [
        ('diabetes', 'Diabetes'),
        ('hypertension', 'Hypertension'),
        ('cardiovascular', 'Cardiovascular Risk'),
        ('other', 'Other'),
    ]

    id = models.BigAutoField(primary_key=True)
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='screenings')
    screening_date = models.DateField()
    screening_type = models.CharField(max_length=20, choices=SCREENING_TYPES)
    values = models.JSONField(default=dict, blank=True)
    follow_up_required = models.BooleanField(default=False)
    follow_up_note = models.TextField(blank=True, default='')
    follow_up_date = models.DateField(null=True, blank=True)
    follow_up_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'screenings'
        ordering = ['-screening_date']

    def __str__(self):
        return f'{self.patient.name} - {self.get_screening_type_display()} ({self.screening_date})'


class AccountProfile(models.Model):
    PATIENT = 'patient'
    PROVIDER = 'provider'
    VERIFICATION_PENDING = 'pending'
    VERIFICATION_APPROVED = 'approved'
    VERIFICATION_REJECTED = 'rejected'
    VERIFICATION_STATUS_CHOICES = [
        (VERIFICATION_PENDING, 'Pending'),
        (VERIFICATION_APPROVED, 'Approved'),
        (VERIFICATION_REJECTED, 'Rejected'),
    ]
    ROLE_CHOICES = [
        (PATIENT, 'Patient'),
        (PROVIDER, 'Provider'),
    ]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='account_profile')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    is_approved = models.BooleanField(default=False)
    verification_status = models.CharField(
        max_length=20,
        choices=VERIFICATION_STATUS_CHOICES,
        default=VERIFICATION_PENDING,
    )
    specialty = models.CharField(max_length=120, blank=True, default='')
    patient = models.OneToOneField(
        Patient,
        on_delete=models.SET_NULL,
        related_name='account_profile',
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'account_profiles'

    def __str__(self):
        return f'{self.user.get_username()} ({self.role})'


class ProviderDocument(models.Model):
    LICENSE = 'license'
    CERTIFICATION = 'certification'
    DIPLOMA = 'diploma'
    SPECIALTY_PROOF = 'specialty_proof'
    DOCUMENT_TYPE_CHOICES = [
        (LICENSE, 'License'),
        (CERTIFICATION, 'Certification'),
        (DIPLOMA, 'Diploma'),
        (SPECIALTY_PROOF, 'Specialty proof'),
    ]
    PENDING = 'pending'
    APPROVED = 'approved'
    REJECTED = 'rejected'
    STATUS_CHOICES = [
        (PENDING, 'Pending'),
        (APPROVED, 'Approved'),
        (REJECTED, 'Rejected'),
    ]

    provider = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='provider_documents',
    )
    document_type = models.CharField(max_length=30, choices=DOCUMENT_TYPE_CHOICES)
    specialty = models.CharField(max_length=120, blank=True, default='')
    file = models.FileField(upload_to=provider_document_upload_path, validators=[validate_provider_document_file])
    original_filename = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=PENDING)
    review_notes = models.TextField(blank=True, default='')
    uploaded_at = models.DateTimeField(auto_now_add=True)
    attested_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='reviewed_provider_documents',
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-uploaded_at', '-pk']

    def __str__(self):
        return f'{self.provider.email} — {self.get_document_type_display()}'


def refresh_provider_verification_status(provider_id):
    profile = AccountProfile.objects.filter(
        user_id=provider_id,
        role=AccountProfile.PROVIDER,
    ).first()
    if not profile:
        return

    latest_by_type = {}
    documents = ProviderDocument.objects.filter(provider_id=provider_id).order_by('-uploaded_at', '-pk')
    for document in documents:
        latest_by_type.setdefault(document.document_type, document)

    if not latest_by_type or any(document.status == ProviderDocument.PENDING for document in latest_by_type.values()):
        next_status = AccountProfile.VERIFICATION_PENDING
    elif any(document.status == ProviderDocument.REJECTED for document in latest_by_type.values()):
        next_status = AccountProfile.VERIFICATION_REJECTED
    else:
        next_status = AccountProfile.VERIFICATION_APPROVED

    if profile.verification_status != next_status:
        profile.verification_status = next_status
        profile.save(update_fields=['verification_status'])


class Appointment(models.Model):
    REQUESTED = 'requested'
    CONFIRMED = 'confirmed'
    CANCELLED = 'cancelled'
    COMPLETED = 'completed'
    STATUS_CHOICES = [
        (REQUESTED, 'Requested'),
        (CONFIRMED, 'Confirmed'),
        (CANCELLED, 'Cancelled'),
        (COMPLETED, 'Completed'),
    ]

    id = models.BigAutoField(primary_key=True)
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='appointments')
    appointment_date = models.DateTimeField()
    proposed_appointment_date = models.DateTimeField(null=True, blank=True)
    purpose = models.CharField(max_length=500, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=REQUESTED)
    provider = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='appointments',
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'appointments'
        ordering = ['-appointment_date']

    def __str__(self):
        return f'{self.patient.name} - {self.appointment_date} ({self.get_status_display()})'


class Notification(models.Model):
    TYPE_APPOINTMENT_REQUEST = 'appointment_request'
    TYPE_APPOINTMENT_STATUS = 'appointment_status'
    TYPE_FOLLOW_UP = 'follow_up'
    TYPE_PROVIDER_ENROLLMENT = 'provider_enrollment'
    TYPE_CHOICES = [
        (TYPE_APPOINTMENT_REQUEST, 'Appointment Request'),
        (TYPE_APPOINTMENT_STATUS, 'Appointment Status Change'),
        (TYPE_FOLLOW_UP, 'Follow-up Scheduled'),
        (TYPE_PROVIDER_ENROLLMENT, 'Provider Enrollment Request'),
    ]

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    type = models.CharField(max_length=30, choices=TYPE_CHOICES)
    title = models.CharField(max_length=255)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    related_appointment = models.ForeignKey(
        Appointment,
        on_delete=models.SET_NULL,
        related_name='notifications',
        null=True,
        blank=True,
    )
    related_screening = models.ForeignKey(
        Screening,
        on_delete=models.SET_NULL,
        related_name='notifications',
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.user.get_username()} - {self.type} - {self.title}'
