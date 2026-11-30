from zoneinfo import ZoneInfo
from django.conf import settings
from django.http import JsonResponse
from django.http import FileResponse, Http404
from django.core.files.storage import default_storage
from django.core.exceptions import PermissionDenied
from django.utils.text import get_valid_filename
from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.db.utils import OperationalError
from django.db.models import Q
from rest_framework import viewsets, status, serializers, generics
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from rest_framework.decorators import action
from django.db import IntegrityError
from django.utils import timezone
from .models import AccountProfile, Patient, Screening, Appointment, Notification, ProviderDocument, refresh_provider_verification_status
from .permissions import IsClinicAccount, IsProvider, IsProviderEnrollmentUser, account_role, linked_patient_id
from .serializers import (
    PatientRegistrationSerializer,
    PatientSerializer,
    ProviderRegistrationSerializer,
    ScreeningSerializer,
    SignInSerializer,
    AppointmentSerializer,
    NotificationSerializer,
    ChangePasswordSerializer,
    ProfileUpdateSerializer,
    ProviderDocumentSerializer,
)

CLINIC_TIME_ZONE = ZoneInfo(settings.CLINIC_TIME_ZONE)

def health_check(request):
    db_status = 'connected'
    db_error = None
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
    except OperationalError as e:
        db_status = 'failed'
        db_error = str(e)

    return JsonResponse({
        'status': 'healthy' if db_status == 'connected' else 'unhealthy',
        'service': 'digital-ncd-platform-backend',
        'database': db_status,
        'database_error': db_error
    }, status=200 if db_status == 'connected' else 503)


class PatientPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


def account_response_data(user):
    role = account_role(user)
    profile = getattr(user, 'account_profile', None)
    patient_id = profile.patient_id if profile and role == AccountProfile.PATIENT else None
    return {
        'id': user.pk,
        'email': user.email,
        'name': user.get_full_name().strip() or user.email,
        'role': role,
        'is_admin': user.is_superuser,
        'patient_id': patient_id,
        'specialty': profile.specialty if profile and role == AccountProfile.PROVIDER else None,
        'verification_status': profile.verification_status if profile and role == AccountProfile.PROVIDER else (
            AccountProfile.VERIFICATION_APPROVED if user.is_superuser else None
        ),
    }


class ProviderListView(APIView):
    permission_classes = [IsClinicAccount]

    def get(self, request):
        profiles = AccountProfile.objects.select_related('user').filter(
            role=AccountProfile.PROVIDER,
            is_approved=True,
            verification_status=AccountProfile.VERIFICATION_APPROVED,
            user__is_active=True,
        ).order_by('user__first_name', 'user__last_name', 'user__email')
        return Response([
            {
                'id': profile.user_id,
                'name': profile.user.get_full_name().strip() or profile.user.email,
                'specialty': profile.specialty,
            }
            for profile in profiles
        ])


class PatientRegistrationView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PatientRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key, 'account': account_response_data(user)}, status=status.HTTP_201_CREATED)


class ProviderRegistrationView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ProviderRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            serializer.save()
            admins = get_user_model().objects.filter(is_superuser=True, is_active=True)
            Notification.objects.bulk_create([
                Notification(
                    user=admin,
                    type=Notification.TYPE_PROVIDER_ENROLLMENT,
                    title='Provider Enrollment Request',
                    message='A provider account is waiting for review. Open Django admin and approve the pending Account Profile to enable sign-in.',
                )
                for admin in admins
            ])
        return Response(
            {'detail': 'Provider request submitted. A clinic administrator must approve it before sign-in.'},
            status=status.HTTP_202_ACCEPTED,
        )


class ProviderDocumentListCreateView(generics.ListCreateAPIView):
    serializer_class = ProviderDocumentSerializer
    permission_classes = [IsAuthenticated, IsProviderEnrollmentUser]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return ProviderDocument.objects.filter(provider=self.request.user)

    def perform_create(self, serializer):
        if self.request.user.is_superuser:
            raise PermissionDenied('Administrator accounts do not submit provider verification documents.')
        upload = self.request.FILES.get('file')
        if not upload:
            raise serializers.ValidationError({'file': 'Choose a document file to upload.'})
        document = serializer.save(
            provider=self.request.user,
            original_filename=get_valid_filename(upload.name.replace('\\', '/').split('/')[-1])[:255] or 'provider-document',
            status=ProviderDocument.PENDING,
        )
        profile = self.request.user.account_profile
        profile.verification_status = AccountProfile.VERIFICATION_PENDING
        profile.save(update_fields=['verification_status'])
        refresh_provider_verification_status(self.request.user.pk)


class ProviderDocumentFileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, document_id):
        document = ProviderDocument.objects.filter(pk=document_id).first()
        if not document:
            raise Http404
        if not request.user.is_superuser and document.provider_id != request.user.pk:
            raise Http404
        try:
            file_handle = document.file.open('rb')
        except (FileNotFoundError, OSError):
            raise Http404
        content_types = {
            '.pdf': 'application/pdf',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
        }
        from pathlib import Path
        response = FileResponse(
            file_handle,
            as_attachment=True,
            filename=document.original_filename,
            content_type=content_types.get(Path(document.file.name).suffix.lower(), 'application/octet-stream'),
        )
        response['X-Content-Type-Options'] = 'nosniff'
        return response


class SignInView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SignInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key, 'account': account_response_data(user)})


class CurrentAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if account_role(request.user) not in {'patient', 'provider'}:
            return Response({'detail': 'This account does not have a clinic role assigned.'}, status=status.HTTP_403_FORBIDDEN)
        return Response(account_response_data(request.user))


class SignOutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if isinstance(request.auth, Token):
            request.auth.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PatientViewSet(viewsets.ModelViewSet):
    queryset = Patient.objects.all()
    serializer_class = PatientSerializer
    pagination_class = PatientPagination

    def get_permissions(self):
        if self.action in ('create', 'destroy'):
            return [IsProvider()]
        return [IsClinicAccount()]

    def get_queryset(self):
        role = account_role(self.request.user)
        if role == AccountProfile.PATIENT:
            queryset = Patient.objects.filter(pk=linked_patient_id(self.request.user))
        elif role == AccountProfile.PROVIDER:
            if self.request.user.is_superuser:
                queryset = Patient.objects.all()
            else:
                accepted_patient_ids = Appointment.objects.filter(
                    provider=self.request.user,
                    status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
                ).values('patient_id')
                if self.action == 'list':
                    queryset = Patient.objects.filter(pk__in=accepted_patient_ids)
                else:
                    pending_patient_ids = Appointment.objects.filter(
                        status=Appointment.REQUESTED,
                    ).filter(
                        Q(provider=self.request.user) | Q(provider__isnull=True)
                    ).values('patient_id')
                    queryset = Patient.objects.filter(
                        Q(pk__in=accepted_patient_ids) | Q(pk__in=pending_patient_ids)
                    ).distinct()
        else:
            return Patient.objects.none()
        search = self.request.query_params.get('search', None)
        patient_id = self.request.query_params.get('id', None)

        if patient_id:
            queryset = queryset.filter(id=patient_id)
        elif search:
            matches = Q(name__icontains=search) | Q(contact__icontains=search)
            if search.isdigit():
                matches |= Q(id=int(search))
            queryset = queryset.filter(matches)

        return queryset

    def perform_create(self, serializer):
        serializer.save()

    def perform_update(self, serializer):
        patient = serializer.instance
        if (
            account_role(self.request.user) == AccountProfile.PROVIDER
            and not self.request.user.is_superuser
            and not Appointment.objects.filter(
                patient=patient,
                provider=self.request.user,
                status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
            ).exists()
        ):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only the assigned provider may update this patient record.')
        serializer.save()

    def perform_destroy(self, instance):
        if (
            account_role(self.request.user) == AccountProfile.PROVIDER
            and not self.request.user.is_superuser
            and not Appointment.objects.filter(
                patient=instance,
                provider=self.request.user,
                status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
            ).exists()
        ):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only the assigned provider may delete this patient record.')
        instance.delete()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            self.perform_create(serializer)
        except IntegrityError as e:
            return Response(
                {'detail': 'A patient with this identifier already exists.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            self.perform_update(serializer)
        except IntegrityError as e:
            return Response(
                {'detail': 'A patient with this identifier already exists.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        return Response(serializer.data)


class ScreeningViewSet(viewsets.ModelViewSet):
    serializer_class = ScreeningSerializer

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [IsProvider()]
        return [IsClinicAccount()]

    def get_queryset(self):
        patient_id = self.kwargs.get('patient_pk')
        queryset = Screening.objects.filter(patient_id=patient_id)
        role = account_role(self.request.user)
        if role == AccountProfile.PATIENT:
            queryset = queryset.filter(patient_id=linked_patient_id(self.request.user))
        elif role == AccountProfile.PROVIDER:
            if self.request.user.is_superuser:
                return queryset
            if self.action in ('create', 'update', 'partial_update', 'destroy'):
                queryset = queryset.filter(
                    patient__appointments__provider=self.request.user,
                    patient__appointments__status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
                )
            else:
                pending_patient_ids = Appointment.objects.filter(
                    status=Appointment.REQUESTED,
                ).filter(
                    Q(provider=self.request.user) | Q(provider__isnull=True)
                ).values('patient_id')
                queryset = queryset.filter(
                    Q(
                        patient__appointments__provider=self.request.user,
                        patient__appointments__status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
                    )
                    | Q(patient_id__in=pending_patient_ids)
                ).distinct()
        else:
            queryset = Screening.objects.none()
        return queryset

    def perform_create(self, serializer):
        patient_id = self.kwargs.get('patient_pk')
        patient = Patient.objects.get(pk=patient_id)
        if (
            not self.request.user.is_superuser
            and not Appointment.objects.filter(
                patient=patient,
                provider=self.request.user,
                status__in=(Appointment.CONFIRMED, Appointment.COMPLETED),
            ).exists()
        ):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only the assigned provider may add screening records.')
        screening = serializer.save(patient=patient)
        if screening.follow_up_required and screening.follow_up_date:
            self._notify_patient_follow_up(screening)

    def _notify_patient_follow_up(self, screening):
        profile = AccountProfile.objects.select_related('user').filter(
            patient_id=screening.patient_id,
            role=AccountProfile.PATIENT,
        ).first()
        if profile:
            Notification.objects.create(
                user=profile.user,
                type=Notification.TYPE_FOLLOW_UP,
                title='Follow-up Scheduled',
                message=(
                    f'A follow-up has been scheduled for your '
                    f'{screening.get_screening_type_display().lower()} screening on '
                    f'{screening.follow_up_date.strftime("%B %d, %Y")}.'
                ),
                related_screening=screening,
            )

    def perform_update(self, serializer):
        screening = serializer.instance
        old_follow_up_required = screening.follow_up_required
        old_follow_up_date = screening.follow_up_date
        
        screening = serializer.save()
        
        if (
            screening.follow_up_required
            and screening.follow_up_date
            and (not old_follow_up_required or old_follow_up_date != screening.follow_up_date)
        ):
            self._notify_patient_follow_up(screening)


class AppointmentPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class AppointmentViewSet(viewsets.ModelViewSet):
    serializer_class = AppointmentSerializer
    pagination_class = AppointmentPagination

    @action(detail=True, methods=['post'], url_path='respond-to-proposal', permission_classes=[IsClinicAccount])
    def respond_to_proposal(self, request, pk=None):
        appointment = self.get_object()
        if account_role(request.user) != AccountProfile.PATIENT or appointment.patient_id != linked_patient_id(request.user):
            return Response({'detail': 'Only the requesting patient can respond to this proposed time.'}, status=status.HTTP_403_FORBIDDEN)
        if appointment.status != Appointment.REQUESTED or not appointment.proposed_appointment_date:
            return Response({'detail': 'There is no proposed time awaiting a response.'}, status=status.HTTP_400_BAD_REQUEST)
        accept = request.data.get('accept')
        if not isinstance(accept, bool):
            return Response({'accept': 'Provide true to accept or false to decline.'}, status=status.HTTP_400_BAD_REQUEST)
        proposed_date = appointment.proposed_appointment_date
        provider = appointment.provider
        if accept:
            appointment.appointment_date = proposed_date
            appointment.status = Appointment.CONFIRMED
        appointment.proposed_appointment_date = None
        appointment.save(update_fields=['appointment_date', 'status', 'proposed_appointment_date', 'updated_at'])
        if provider:
            decision = 'accepted' if accept else 'declined'
            self._create_notification(
                provider,
                Notification.TYPE_APPOINTMENT_STATUS,
                'Proposed Time Response',
                f'{appointment.patient.name} {decision} the proposed appointment time.',
                appointment=appointment,
            )
        return Response(self.get_serializer(appointment).data)

    def get_permissions(self):
        if self.action in ('create',):
            return [IsClinicAccount()]
        if self.action == 'partial_update' and account_role(self.request.user) == AccountProfile.PATIENT:
            return [IsClinicAccount()]
        if self.action in ('update', 'partial_update', 'destroy'):
            return [IsProvider()]
        return [IsClinicAccount()]

    def get_queryset(self):
        role = account_role(self.request.user)
        if role == AccountProfile.PATIENT:
            patient_id = linked_patient_id(self.request.user)
            queryset = Appointment.objects.filter(patient_id=patient_id)
        elif role == AccountProfile.PROVIDER:
            # Each provider sees their own appointments and clinic-wide
            # unassigned requests. A patient can have accepted appointments
            # with multiple providers at once.
            if self.request.user.is_superuser:
                queryset = Appointment.objects.all()
            else:
                queryset = Appointment.objects.filter(
                    Q(provider_id=self.request.user.pk)
                    | Q(status=Appointment.REQUESTED, provider__isnull=True)
                )
        else:
            return Appointment.objects.none()

        status = self.request.query_params.get('status', None)
        patient_id = self.request.query_params.get('patient', None)
        date_from = self.request.query_params.get('date_from', None)
        date_to = self.request.query_params.get('date_to', None)
        search = self.request.query_params.get('search', '').strip()

        if patient_id:
            queryset = queryset.filter(patient_id=patient_id)
        if status:
            queryset = queryset.filter(status=status)
        if date_from:
            queryset = queryset.filter(appointment_date__date__gte=date_from)
        if date_to:
            queryset = queryset.filter(appointment_date__date__lte=date_to)
        if search:
            matches = (
                Q(patient__name__icontains=search)
                | Q(purpose__icontains=search)
                | Q(status__icontains=search)
                | Q(provider__first_name__icontains=search)
                | Q(provider__last_name__icontains=search)
            )
            if search.isdigit():
                matches |= Q(id=int(search))
            queryset = queryset.filter(matches)

        return queryset.select_related('patient', 'provider').prefetch_related('patient__screenings')

    def _create_notification(self, user, notification_type, title, message, appointment=None, screening=None):
        Notification.objects.create(
            user=user,
            type=notification_type,
            title=title,
            message=message,
            related_appointment=appointment,
            related_screening=screening,
        )

    def perform_create(self, serializer):
        role = account_role(self.request.user)
        if role == AccountProfile.PATIENT:
            patient_id = linked_patient_id(self.request.user)
            patient = Patient.objects.get(pk=patient_id)
            appointment = serializer.save(patient=patient, status=Appointment.REQUESTED)
            # Route a selected request to its assigned provider. Unassigned
            # requests go only to active, approved providers.
            providers = get_user_model().objects.filter(
                is_active=True,
                account_profile__role=AccountProfile.PROVIDER,
                account_profile__is_approved=True,
                account_profile__verification_status=AccountProfile.VERIFICATION_APPROVED,
            )
            if appointment.provider_id:
                providers = providers.filter(pk=appointment.provider_id)
            for provider in providers:
                self._create_notification(
                    provider,
                    Notification.TYPE_APPOINTMENT_REQUEST,
                    'New Appointment Request',
                    f'{patient.name} requested an appointment for {timezone.localtime(appointment.appointment_date, CLINIC_TIME_ZONE).strftime("%B %d, %Y at %I:%M %p")}.',
                    appointment=appointment,
                )
        elif role == AccountProfile.PROVIDER:
            appointment = serializer.save(status=Appointment.REQUESTED)
        else:
            raise serializers.ValidationError({'detail': 'Unable to create appointment.'})

    def perform_update(self, serializer):
        role = account_role(self.request.user)
        appointment = serializer.instance
        old_status = appointment.status
        old_proposed_date = appointment.proposed_appointment_date
        
        if role == AccountProfile.PATIENT:
            if (
                appointment.status not in {Appointment.REQUESTED, Appointment.CONFIRMED}
                or serializer.validated_data.get('status') != Appointment.CANCELLED
                or appointment.appointment_date <= timezone.now()
            ):
                raise serializers.ValidationError({
                    'status': 'Patients may only cancel their own future requested or confirmed appointments.'
                })
        
        with transaction.atomic():
            if serializer.validated_data.get('status', old_status) != Appointment.REQUESTED:
                serializer.validated_data['proposed_appointment_date'] = None
            if (
                role == AccountProfile.PROVIDER
                and serializer.validated_data.get('proposed_appointment_date')
                and appointment.provider_id is None
                and not self.request.user.is_superuser
            ):
                serializer.validated_data['provider'] = self.request.user
            appointment = serializer.save()
            new_status = appointment.status

            # Notify patient of appointment status change.
            if appointment.proposed_appointment_date and appointment.proposed_appointment_date != old_proposed_date:
                try:
                    patient_user = appointment.patient.account_profile.user
                    self._create_notification(
                        patient_user,
                        Notification.TYPE_APPOINTMENT_STATUS,
                        'Alternative Appointment Time Suggested',
                        f'Your provider suggested {timezone.localtime(appointment.proposed_appointment_date, CLINIC_TIME_ZONE).strftime("%B %d, %Y at %I:%M %p")}. Review it in your appointments.',
                        appointment=appointment,
                    )
                except (AttributeError, AccountProfile.DoesNotExist):
                    pass
            if old_status != new_status and appointment.patient_id:
                try:
                    patient_user = appointment.patient.account_profile.user
                    if patient_user:
                        status_labels = {
                            Appointment.REQUESTED: 'requested',
                            Appointment.CONFIRMED: 'confirmed',
                            Appointment.CANCELLED: 'cancelled',
                            Appointment.COMPLETED: 'completed',
                        }
                        self._create_notification(
                            patient_user,
                            Notification.TYPE_APPOINTMENT_STATUS,
                            'Appointment Status Updated',
                            f'Your appointment for {timezone.localtime(appointment.appointment_date, CLINIC_TIME_ZONE).strftime("%B %d, %Y at %I:%M %p")} has been {status_labels.get(new_status, new_status)}.',
                            appointment=appointment,
                        )
                except (AttributeError, AccountProfile.DoesNotExist):
                    pass


class NotificationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    pagination_class = NotificationPagination
    permission_classes = [IsClinicAccount]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=True, methods=['patch'], url_path='read')
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=['is_read'])
        return Response(self.get_serializer(notification).data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data['current_password']):
            return Response({'current_password': 'Current password is incorrect.'}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(serializer.validated_data['new_password'])
        user.save()
        return Response({'detail': 'Password updated successfully.'})


class ProfileUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = ProfileUpdateSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response({
            'id': user.pk,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'verification_status': getattr(getattr(user, 'account_profile', None), 'verification_status', None),
        })
