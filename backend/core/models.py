from django.db import models
from django.conf import settings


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
    ROLE_CHOICES = [
        (PATIENT, 'Patient'),
        (PROVIDER, 'Provider'),
    ]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='account_profile')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    is_approved = models.BooleanField(default=False)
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
