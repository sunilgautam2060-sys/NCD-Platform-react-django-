from django.core.exceptions import ValidationError as DjangoValidationError
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from uuid import uuid4
from rest_framework import serializers
from .models import AccountProfile, Patient, Screening, Appointment, Notification, ProviderDocument
from .permissions import account_role

User = get_user_model()


def validate_account_password(password, user):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as error:
        raise serializers.ValidationError({'password': error.messages})


def role_email_exists(email, role, exclude_user_id=None):
    users = User.objects.filter(account_profile__role=role).filter(
        Q(email__iexact=email) | Q(username__iexact=email),
    )
    if exclude_user_id is not None:
        users = users.exclude(pk=exclude_user_id)
    return users.exists()


def username_for_role(email, role, exclude_user_id=None):
    existing = User.objects.filter(username__iexact=email)
    if exclude_user_id is not None:
        existing = existing.exclude(pk=exclude_user_id)
    if not existing.exists():
        return email
    return f'{role}-{uuid4().hex}'


class PatientSerializer(serializers.ModelSerializer):
    providers = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = ['id', 'name', 'date_of_birth', 'sex', 'contact', 'providers', 'created_at', 'updated_at']
        read_only_fields = ['id', 'providers', 'created_at', 'updated_at']

    def get_providers(self, patient):
        accepted_appointments = Appointment.objects.filter(
            patient_id=patient.pk,
            status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
            provider__isnull=False,
        ).select_related('provider__account_profile').order_by('provider__first_name', 'provider__last_name', 'provider_id')
        providers = []
        seen_ids = set()
        for appointment in accepted_appointments:
            provider = appointment.provider
            if provider.pk in seen_ids:
                continue
            seen_ids.add(provider.pk)
            profile = getattr(provider, 'account_profile', None)
            providers.append({
                'id': provider.pk,
                'name': provider.get_full_name().strip() or provider.email or provider.get_username(),
                'specialty': profile.specialty if profile else '',
            })
        return providers

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            try:
                is_patient = request.user.account_profile.role == AccountProfile.PATIENT
            except AttributeError:
                is_patient = False
            if is_patient:
                fields['date_of_birth'].read_only = True
                fields['sex'].read_only = True
        return fields

    def validate_name(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError('Name is required.')
        return value.strip()

    def validate_sex(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError('Sex is required.')
        allowed = {'M', 'F', 'Male', 'Female', 'Other'}
        if value.strip() not in allowed:
            raise serializers.ValidationError("Sex must be one of: M, F, Male, Female, Other.")
        return value.strip()

    def validate_date_of_birth(self, value):
        from datetime import date
        if value and value > date.today():
            raise serializers.ValidationError('Date of birth cannot be in the future.')
        return value


class ScreeningSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source='patient.name', read_only=True)

    class Meta:
        model = Screening
        fields = ['id', 'patient', 'patient_name', 'screening_date', 'screening_type', 'values', 'follow_up_required', 'follow_up_note', 'follow_up_date', 'follow_up_completed', 'created_at', 'updated_at']
        read_only_fields = ['id', 'patient', 'created_at', 'updated_at']

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        view = self.context.get('view')
        if (
            request
            and request.user.is_authenticated
            and account_role(request.user) == AccountProfile.PROVIDER
            and not request.user.is_superuser
            and view
        ):
            patient_id = view.kwargs.get('patient_pk')
            has_accepted_appointment = Appointment.objects.filter(
                patient_id=patient_id,
                provider=request.user,
                status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
            ).exists()
            if not has_accepted_appointment:
                allowed = {'id', 'patient', 'patient_name', 'screening_date', 'screening_type', 'created_at', 'updated_at'}
                return {name: field for name, field in fields.items() if name in allowed}
        return fields

    def validate_screening_date(self, value):
        from datetime import date
        if value and value > date.today():
            raise serializers.ValidationError('Screening date cannot be in the future.')
        return value

    def validate(self, attrs):
        follow_up_required = attrs.get(
            'follow_up_required',
            getattr(self.instance, 'follow_up_required', False),
        )
        follow_up_date = attrs.get(
            'follow_up_date',
            getattr(self.instance, 'follow_up_date', None),
        )

        if follow_up_required and not follow_up_date:
            raise serializers.ValidationError({'follow_up_date': 'Follow-up date is required when follow-up is required.'})

        if not follow_up_required:
            attrs['follow_up_date'] = None
            attrs['follow_up_note'] = ''

        return attrs


class PatientRegistrationSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    name = serializers.CharField(max_length=255)
    date_of_birth = serializers.DateField()
    sex = serializers.CharField(max_length=20)
    contact = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')

    def validate_email(self, value):
        email = value.strip().lower()
        if role_email_exists(email, AccountProfile.PATIENT):
            raise serializers.ValidationError('A patient account with this email already exists.')
        return email

    def validate(self, attrs):
        patient_data = {key: attrs[key] for key in ('name', 'date_of_birth', 'sex', 'contact') if key in attrs}
        patient_serializer = PatientSerializer(data=patient_data)
        patient_serializer.is_valid(raise_exception=True)
        attrs['_patient_data'] = patient_serializer.validated_data
        user = User(username=attrs['email'], email=attrs['email'])
        validate_account_password(attrs['password'], user)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        patient_data = validated_data.pop('_patient_data')
        password = validated_data.pop('password')
        email = validated_data.pop('email')
        patient = Patient.objects.create(**patient_data)
        user = User.objects.create_user(
            username=username_for_role(email, AccountProfile.PATIENT),
            email=email,
            password=password,
        )
        AccountProfile.objects.create(user=user, role=AccountProfile.PATIENT, patient=patient)
        return user


class ProviderRegistrationSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    specialty = serializers.CharField(max_length=120, required=False, allow_blank=True, default='')

    def validate_email(self, value):
        email = value.strip().lower()
        if role_email_exists(email, AccountProfile.PROVIDER):
            raise serializers.ValidationError('A provider account with this email already exists.')
        return email

    def validate(self, attrs):
        user = User(username=attrs['email'], email=attrs['email'], first_name=attrs['first_name'], last_name=attrs['last_name'])
        validate_account_password(attrs['password'], user)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        password = validated_data.pop('password')
        email = validated_data.pop('email')
        specialty = validated_data.pop('specialty', '').strip()
        user = User.objects.create_user(
            username=username_for_role(email, AccountProfile.PROVIDER),
            email=email,
            password=password,
            **validated_data,
        )
        AccountProfile.objects.create(
            user=user,
            role=AccountProfile.PROVIDER,
            specialty=specialty,
            is_approved=False,
            verification_status=AccountProfile.VERIFICATION_PENDING,
        )
        return user


class SignInSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    expected_role = serializers.ChoiceField(
        choices=[AccountProfile.PATIENT, AccountProfile.PROVIDER],
        required=False,
        write_only=True,
    )

    def validate(self, attrs):
        from django.contrib.auth import authenticate

        email = attrs['email'].strip().lower()
        user_records = User.objects.filter(Q(email__iexact=email) | Q(username__iexact=email))
        authenticated = []
        pending_provider_match = False
        for user_record in user_records:
            user = authenticate(username=user_record.username, password=attrs['password'])
            if not user or not user.is_active:
                continue
            try:
                profile = user.account_profile
            except AttributeError:
                profile = None
            if profile and profile.role == AccountProfile.PROVIDER and not profile.is_approved:
                pending_provider_match = True
                continue
            role = account_role(user)
            if role in {'patient', 'provider'}:
                authenticated.append((user, role))

        expected_role = attrs.get('expected_role')
        matching_role = [(user, role) for user, role in authenticated if not expected_role or role == expected_role]
        if len(matching_role) > 1:
            raise serializers.ValidationError({
                'detail': 'This email has more than one account. Choose Patient Sign In or Provider Sign In.'
            })
        if not matching_role:
            if expected_role == AccountProfile.PROVIDER and pending_provider_match:
                raise serializers.ValidationError({'detail': 'Your provider account is awaiting clinic administrator approval.'})
            if expected_role and authenticated:
                role_label = 'provider' if expected_role == AccountProfile.PROVIDER else 'patient'
                raise serializers.ValidationError({'detail': f'This account is not registered as a {role_label}.'})
            if pending_provider_match and not authenticated:
                raise serializers.ValidationError({'detail': 'Your provider account is awaiting clinic administrator approval.'})
            raise serializers.ValidationError({'detail': 'Email or password is incorrect.'})
        user, role = matching_role[0]
        if not user.is_superuser and user.account_profile.role == AccountProfile.PATIENT and not user.account_profile.patient_id:
            raise serializers.ValidationError({'detail': 'This patient account is not linked to a patient record.'})
        attrs['user'] = user
        return attrs


class AppointmentSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source='patient.name', read_only=True)
    provider_name = serializers.SerializerMethodField()
    provider_specialty = serializers.SerializerMethodField()
    patient_screening_history = serializers.SerializerMethodField()
    provider = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(
            is_active=True,
            account_profile__role=AccountProfile.PROVIDER,
            account_profile__is_approved=True,
            account_profile__verification_status=AccountProfile.VERIFICATION_APPROVED,
        ),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Appointment
        fields = ['id', 'patient', 'patient_name', 'patient_screening_history', 'appointment_date', 'proposed_appointment_date', 'purpose', 'status', 'provider', 'provider_name', 'provider_specialty', 'created_at', 'updated_at']
        read_only_fields = ['id', 'patient', 'created_at', 'updated_at']

    def get_patient_screening_history(self, appointment):
        request = self.context.get('request')
        if (
            not request
            or account_role(request.user) != AccountProfile.PROVIDER
            or appointment.status != Appointment.REQUESTED
        ):
            return []
        return [
            {
                'screening_date': screening.screening_date,
                'screening_type': screening.screening_type,
            }
            for screening in appointment.patient.screenings.all()
        ]

    def get_provider_specialty(self, appointment):
        if not appointment.provider_id:
            return None
        profile = getattr(appointment.provider, 'account_profile', None)
        return (profile.specialty.strip() or None) if profile else None

    def get_provider_name(self, appointment):
        if not appointment.provider_id:
            return None
        provider = appointment.provider
        return provider.get_full_name().strip() or provider.email or provider.get_username()

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request')
        if request and account_role(request.user) == AccountProfile.PATIENT and self.instance is not None:
            fields['appointment_date'].read_only = True
            fields['proposed_appointment_date'].read_only = True
            fields['purpose'].read_only = True
            fields['provider'].read_only = True
        return fields

    def validate_appointment_date(self, value):
        from django.utils import timezone
        if value and value < timezone.now():
            raise serializers.ValidationError('Appointment date cannot be in the past.')
        return value

    def validate_proposed_appointment_date(self, value):
        from django.utils import timezone
        if value and value < timezone.now():
            raise serializers.ValidationError('Proposed appointment time cannot be in the past.')
        if self.instance and self.instance.status != Appointment.REQUESTED:
            raise serializers.ValidationError('Only pending requests can receive a proposed time.')
        return value

    def validate(self, attrs):
        status = attrs.get('status', getattr(self.instance, 'status', Appointment.REQUESTED))
        current_provider = attrs.get('provider', getattr(self.instance, 'provider', None))
        request = self.context.get('request')
        if status in {Appointment.CONFIRMED, Appointment.COMPLETED} and not current_provider and request and account_role(request.user) == AccountProfile.PROVIDER:
            attrs['provider'] = request.user
        return attrs


class NotificationSerializer(serializers.ModelSerializer):
    appointment_id = serializers.IntegerField(source='related_appointment.id', read_only=True, allow_null=True)
    screening_id = serializers.IntegerField(source='related_screening.id', read_only=True, allow_null=True)

    class Meta:
        model = Notification
        fields = ['id', 'type', 'title', 'message', 'is_read', 'appointment_id', 'screening_id', 'created_at']
        read_only_fields = ['id', 'type', 'title', 'message', 'appointment_id', 'screening_id', 'created_at']


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user = User()
        try:
            validate_password(value, user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages)
        return value


class ProfileUpdateSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(max_length=150)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    specialty = serializers.CharField(source='account_profile.specialty', max_length=120, required=False, allow_blank=True)
    verification_status = serializers.CharField(source='account_profile.verification_status', read_only=True)

    class Meta:
        model = User
        fields = ['email', 'first_name', 'last_name', 'specialty', 'verification_status']

    def validate_email(self, value):
        email = value.strip().lower()
        try:
            current_role = self.instance.account_profile.role
        except AttributeError:
            current_role = AccountProfile.PROVIDER if self.instance.is_superuser else None
        if current_role and role_email_exists(email, current_role, exclude_user_id=self.instance.pk):
            raise serializers.ValidationError(f'A {current_role} account with this email already exists.')
        return email

    def validate_specialty(self, value):
        try:
            is_provider = self.instance.account_profile.role == AccountProfile.PROVIDER
        except AttributeError:
            is_provider = False
        if not is_provider:
            raise serializers.ValidationError('Only providers can update their listed specialty.')
        return value.strip()

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('account_profile', {})
        email = validated_data.get('email', instance.email).strip().lower()
        try:
            role = instance.account_profile.role
        except AttributeError:
            role = AccountProfile.PROVIDER if instance.is_superuser else 'account'
        instance.email = email
        instance.username = username_for_role(email, role, exclude_user_id=instance.pk)
        instance.first_name = validated_data.get('first_name', instance.first_name)
        instance.last_name = validated_data.get('last_name', instance.last_name)
        instance.save()
        if 'specialty' in profile_data:
            profile = instance.account_profile
            profile.specialty = profile_data['specialty']
            profile.save(update_fields=['specialty'])
        return instance


class ProviderDocumentSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True)
    attestation = serializers.BooleanField(write_only=True, required=True)

    class Meta:
        model = ProviderDocument
        fields = [
            'id', 'document_type', 'specialty', 'file', 'original_filename',
            'status', 'review_notes', 'uploaded_at', 'reviewed_at', 'attested_at', 'attestation',
        ]
        read_only_fields = [
            'id', 'original_filename', 'status', 'review_notes', 'uploaded_at', 'reviewed_at', 'attested_at',
        ]

    def validate_attestation(self, value):
        if value is not True:
            raise serializers.ValidationError('Confirm the document declaration before submitting.')
        return value

    def create(self, validated_data):
        validated_data.pop('attestation', None)
        validated_data['attested_at'] = timezone.now()
        return super().create(validated_data)

    def validate_file(self, value):
        from .models import validate_provider_document_file
        from django.core.exceptions import ValidationError as DjangoValidationError
        try:
            validate_provider_document_file(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages)
        return value

    def validate_specialty(self, value):
        return value.strip()
