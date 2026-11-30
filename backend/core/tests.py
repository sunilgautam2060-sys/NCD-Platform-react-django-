from datetime import date, timedelta
import secrets

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AccountProfile, Appointment, Notification, Patient, ProviderDocument, Screening

User = get_user_model()
TEST_PASSWORD = secrets.token_urlsafe(32)


class ClinicWorkflowRegressionTests(APITestCase):
    def setUp(self):
        self.patient_user, self.patient = self.create_patient_account('patient@example.test')
        self.other_patient_user, self.other_patient = self.create_patient_account('other@example.test')
        self.provider_user = User.objects.create_user(
            username='provider@example.test',
            email='provider@example.test',
            password=TEST_PASSWORD,
            first_name='Alex',
        )
        AccountProfile.objects.create(
            user=self.provider_user,
            role=AccountProfile.PROVIDER,
            is_approved=True,
            verification_status=AccountProfile.VERIFICATION_APPROVED,
        )

    def create_patient_account(self, email):
        user = User.objects.create_user(
            username=email,
            email=email,
            password=TEST_PASSWORD,
        )
        patient = Patient.objects.create(
            name='Fictional Demo Patient',
            date_of_birth=date(1980, 1, 1),
            sex='Other',
        )
        AccountProfile.objects.create(user=user, role=AccountProfile.PATIENT, patient=patient)
        return user, patient

    def accept_patient_for(self, patient, provider):
        return Appointment.objects.create(
            patient=patient,
            appointment_date=timezone.now() + timedelta(days=10),
            status=Appointment.CONFIRMED,
            provider=provider,
        )

    def test_django_admin_shows_account_email_instead_of_internal_username(self):
        admin_user = User.objects.create_superuser(
            username='clinic-admin@example.test',
            email='clinic-admin@example.test',
            password=TEST_PASSWORD,
        )
        provider_user = User.objects.create_user(
            username='provider-internal-unique-value',
            email='provider@example.test',
            password=TEST_PASSWORD,
            first_name='Riley',
        )
        AccountProfile.objects.create(
            user=provider_user,
            role=AccountProfile.PROVIDER,
            is_approved=True,
        )
        self.assertTrue(self.client.login(
            username=admin_user.username,
            password=TEST_PASSWORD,
        ))

        users_response = self.client.get('/admin/auth/user/')
        self.assertEqual(users_response.status_code, status.HTTP_200_OK)
        self.assertContains(users_response, provider_user.email)
        self.assertNotContains(users_response, provider_user.username)

        profile_response = self.client.get('/admin/core/accountprofile/')
        self.assertEqual(profile_response.status_code, status.HTTP_200_OK)
        self.assertContains(profile_response, provider_user.email)
        self.assertNotContains(profile_response, provider_user.username)

        change_response = self.client.get(f'/admin/auth/user/{provider_user.pk}/change/')
        self.assertEqual(change_response.status_code, status.HTTP_200_OK)
        self.assertContains(change_response, provider_user.email)
        self.assertNotContains(change_response, provider_user.username)

    def test_notification_read_is_persisted_and_scoped_to_owner(self):
        notification = Notification.objects.create(
            user=self.patient_user,
            type=Notification.TYPE_FOLLOW_UP,
            title='Follow-up Scheduled',
            message='A fictional follow-up is scheduled.',
        )

        self.client.force_authenticate(user=self.patient_user)
        response = self.client.patch(f'/api/notifications/{notification.pk}/read/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertTrue(notification.is_read)

        self.client.force_authenticate(user=self.other_patient_user)
        response = self.client.patch(f'/api/notifications/{notification.pk}/read/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_provider_document_upload_requires_provider_authentication_and_attestation(self):
        endpoint = '/api/provider-documents/'
        anonymous_response = self.client.post(endpoint, {
            'document_type': 'license',
            'file': SimpleUploadedFile('fictional-license.pdf', b'%PDF-1.4 fictional demo credential %%EOF', content_type='application/pdf'),
            'attestation': 'true',
        }, format='multipart')
        self.assertEqual(anonymous_response.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.patient_user)
        patient_response = self.client.post(endpoint, {
            'document_type': 'license',
            'file': SimpleUploadedFile('fictional-license.pdf', b'%PDF-1.4 fictional demo credential %%EOF', content_type='application/pdf'),
            'attestation': 'true',
        }, format='multipart')
        self.assertEqual(patient_response.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.provider_user)
        missing_attestation_response = self.client.post(endpoint, {
            'document_type': 'license',
            'file': SimpleUploadedFile('fictional-license.pdf', b'%PDF-1.4 fictional demo credential %%EOF', content_type='application/pdf'),
        }, format='multipart')
        self.assertEqual(missing_attestation_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(ProviderDocument.objects.exists())

        accepted_response = self.client.post(endpoint, {
            'document_type': 'license',
            'file': SimpleUploadedFile('fictional-license.pdf', b'%PDF-1.4 fictional demo credential %%EOF', content_type='application/pdf'),
            'attestation': 'true',
        }, format='multipart')
        self.assertEqual(accepted_response.status_code, status.HTTP_201_CREATED)
        document = ProviderDocument.objects.get(provider=self.provider_user)
        self.assertIsNotNone(document.attested_at)
        self.assertEqual(document.status, ProviderDocument.PENDING)

    def test_scheduling_follow_up_creates_patient_notification(self):
        self.accept_patient_for(self.patient, self.provider_user)
        screening = Screening.objects.create(
            patient=self.patient,
            screening_date=date.today(),
            screening_type='other',
        )
        self.client.force_authenticate(user=self.provider_user)
        response = self.client.patch(
            f'/api/patients/{self.patient.pk}/screenings/{screening.pk}/',
            {
                'follow_up_required': True,
                'follow_up_date': (timezone.localdate() + timedelta(days=3)).isoformat(),
                'follow_up_note': 'Fictional follow-up note',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(Notification.objects.filter(
            user=self.patient_user,
            type=Notification.TYPE_FOLLOW_UP,
            related_screening=screening,
        ).exists())

    def test_creating_screening_with_follow_up_creates_patient_notification(self):
        self.accept_patient_for(self.patient, self.provider_user)
        self.client.force_authenticate(user=self.provider_user)
        response = self.client.post(
            f'/api/patients/{self.patient.pk}/screenings/',
            {
                'screening_date': timezone.localdate().isoformat(),
                'screening_type': 'other',
                'follow_up_required': True,
                'follow_up_date': (timezone.localdate() + timedelta(days=2)).isoformat(),
                'follow_up_note': 'Fictional new screening follow-up',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Notification.objects.filter(
            user=self.patient_user,
            type=Notification.TYPE_FOLLOW_UP,
            related_screening_id=response.data['id'],
        ).exists())

    def test_profile_email_change_updates_login_identifier(self):
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.patch(
            '/api/auth/profile/',
            {'email': 'new-patient@example.test'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.patient_user.refresh_from_db()
        self.assertEqual(self.patient_user.email, 'new-patient@example.test')
        self.assertEqual(self.patient_user.username, 'new-patient@example.test')

        response = self.client.post(
            '/api/auth/sign-in/',
            {'email': 'new-patient@example.test', 'password': TEST_PASSWORD},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('token', response.data)

    def test_weak_registration_password_returns_field_validation_error(self):
        response = self.client.post(
            '/api/auth/register/patient/',
            {
                'email': 'new-patient@example.test',
                'password': 'password',
                'name': 'Fictional New Patient',
                'date_of_birth': '1990-01-01',
                'sex': 'Other',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('password', response.data)

    def test_provider_enrollment_request_notifies_active_superusers(self):
        admin = User.objects.create_superuser(
            username='admin@example.test',
            email='admin@example.test',
            password=TEST_PASSWORD,
        )
        response = self.client.post('/api/auth/register/provider/', {
            'email': 'new-provider@example.test',
            'password': f'{TEST_PASSWORD}Provider!8',
            'first_name': 'Fictional',
            'specialty': 'Fictional specialty',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_202_ACCEPTED)
        notification = Notification.objects.get(
            user=admin,
            type=Notification.TYPE_PROVIDER_ENROLLMENT,
        )
        self.assertIn('Django admin', notification.message)

    def test_remove_demo_data_preserves_user_created_patient_records(self):
        demo_user = User.objects.create_user(
            username='patient1@demo.local',
            email='patient1@demo.local',
            password=TEST_PASSWORD,
        )
        demo_patient = Patient.objects.create(
            name='Fictional Reserved Demo Patient',
            date_of_birth=date(1980, 1, 1),
            sex='Other',
        )
        AccountProfile.objects.create(
            user=demo_user,
            role=AccountProfile.PATIENT,
            patient=demo_patient,
        )
        Screening.objects.create(patient=demo_patient, screening_type='other', screening_date=date.today())
        Appointment.objects.create(patient=demo_patient, appointment_date=timezone.now() + timedelta(days=1))
        Notification.objects.create(user=demo_user, type=Notification.TYPE_FOLLOW_UP, title='Demo', message='Demo')

        call_command('remove_demo_data', delete=True)

        self.assertFalse(User.objects.filter(pk=demo_user.pk).exists())
        self.assertFalse(Patient.objects.filter(pk=demo_patient.pk).exists())
        self.assertTrue(Patient.objects.filter(pk=self.patient.pk).exists())

    def test_patient_search_matches_record_identifier(self):
        self.accept_patient_for(self.patient, self.provider_user)
        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get('/api/patients/', {'search': str(self.patient.pk)})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data['results']], [self.patient.pk])

    def test_appointment_search_respects_patient_ownership(self):
        own_appointment = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            purpose='Fictional cardiology follow-up',
            provider=self.provider_user,
        )
        Appointment.objects.create(
            patient=self.other_patient,
            appointment_date=timezone.now() + timedelta(days=3),
            purpose='Fictional cardiology follow-up',
            provider=self.provider_user,
        )

        self.client.force_authenticate(user=self.patient_user)
        response = self.client.get('/api/appointments/', {'search': 'cardiology'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data['results']], [own_appointment.pk])

        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get('/api/appointments/', {'search': 'cardiology'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['count'], 2)

    def test_provider_appointment_access_is_scoped_to_assignment(self):
        other_provider = User.objects.create_user(
            username='other-provider@example.test',
            email='other-provider@example.test',
            password=TEST_PASSWORD,
            first_name='Morgan',
        )
        AccountProfile.objects.create(
            user=other_provider,
            role=AccountProfile.PROVIDER,
            is_approved=True,
        )
        assigned_to_me = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            status=Appointment.REQUESTED,
            provider=self.provider_user,
        )
        assigned_to_other = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=3),
            status=Appointment.REQUESTED,
            provider=other_provider,
        )
        unassigned_request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=4),
            status=Appointment.REQUESTED,
            provider=None,
        )

        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get('/api/appointments/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {row['id'] for row in response.data['results']},
            {assigned_to_me.pk, unassigned_request.pk},
        )
        hidden_detail = self.client.get(f'/api/appointments/{assigned_to_other.pk}/')
        self.assertEqual(hidden_detail.status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(user=other_provider)
        other_response = self.client.get('/api/appointments/')
        self.assertEqual(other_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {row['id'] for row in other_response.data['results']},
            {assigned_to_other.pk, unassigned_request.pk},
        )

    def test_provider_patient_directory_and_admin_multi_provider_data_are_scoped(self):
        other_provider = User.objects.create_user(
            username='other-provider@example.test',
            email='other-provider@example.test',
            password=TEST_PASSWORD,
            first_name='Morgan',
        )
        AccountProfile.objects.create(user=other_provider, role=AccountProfile.PROVIDER, is_approved=True)
        self.accept_patient_for(self.patient, self.provider_user)
        self.accept_patient_for(self.patient, other_provider)
        self.accept_patient_for(self.other_patient, other_provider)

        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get('/api/patients/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data['results']], [self.patient.pk])
        self.assertEqual(response.data['results'][0]['providers'], [
            {'id': self.provider_user.pk, 'name': 'Alex', 'specialty': ''},
            {'id': other_provider.pk, 'name': 'Morgan', 'specialty': ''},
        ])
        self.assertEqual(self.client.get(f'/api/patients/{self.other_patient.pk}/').status_code, status.HTTP_404_NOT_FOUND)

        admin = User.objects.create_superuser(
            username='clinic-admin@example.test',
            email='clinic-admin@example.test',
            password=TEST_PASSWORD,
        )
        self.client.force_authenticate(user=admin)
        admin_response = self.client.get('/api/patients/')
        self.assertEqual(admin_response.status_code, status.HTTP_200_OK)
        self.assertEqual({row['id'] for row in admin_response.data['results']}, {self.patient.pk, self.other_patient.pk})
        self.assertEqual(
            {row['id']: [provider['name'] for provider in row['providers']] for row in admin_response.data['results']},
            {self.patient.pk: ['Alex', 'Morgan'], self.other_patient.pk: ['Morgan']},
        )

    def test_appointment_acceptance_allows_patient_to_belong_to_multiple_providers(self):
        other_provider = User.objects.create_user(
            username='other-provider@example.test',
            email='other-provider@example.test',
            password=TEST_PASSWORD,
            first_name='Morgan',
        )
        AccountProfile.objects.create(user=other_provider, role=AccountProfile.PROVIDER, is_approved=True)
        first_request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            status=Appointment.REQUESTED,
            provider=self.provider_user,
        )

        self.client.force_authenticate(user=self.provider_user)
        response = self.client.patch(
            f'/api/appointments/{first_request.pk}/',
            {'status': Appointment.CONFIRMED},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        patient_response = self.client.get(f'/api/patients/{self.patient.pk}/')
        self.assertEqual(patient_response.status_code, status.HTTP_200_OK)
        self.assertEqual([provider['id'] for provider in patient_response.data['providers']], [self.provider_user.pk])

        second_request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=5),
            status=Appointment.REQUESTED,
            provider=other_provider,
        )
        self.client.force_authenticate(user=other_provider)
        response = self.client.patch(
            f'/api/appointments/{second_request.pk}/',
            {'status': Appointment.CONFIRMED},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        patient_response = self.client.get(f'/api/patients/{self.patient.pk}/')
        self.assertEqual(patient_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {provider['id'] for provider in patient_response.data['providers']},
            {self.provider_user.pk, other_provider.pk},
        )

        self.client.force_authenticate(user=self.provider_user)
        self.assertEqual(self.client.get(f'/api/patients/{self.patient.pk}/').status_code, status.HTTP_200_OK)
        self.assertEqual(
            {row['id'] for row in self.client.get('/api/patients/').data['results']},
            {self.patient.pk},
        )

    def test_targeted_request_exposes_screening_history_without_values(self):
        other_provider = User.objects.create_user(
            username='other-provider@example.test',
            email='other-provider@example.test',
            password=TEST_PASSWORD,
            first_name='Morgan',
        )
        AccountProfile.objects.create(user=other_provider, role=AccountProfile.PROVIDER, is_approved=True)
        screening = Screening.objects.create(
            patient=self.patient,
            screening_date=date(2026, 1, 15),
            screening_type='hypertension',
            values={'fictional observation': 'private value'},
        )
        request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            status=Appointment.REQUESTED,
            provider=self.provider_user,
        )

        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get(f'/api/appointments/{request.pk}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['patient_screening_history'], [
            {'screening_date': date(2026, 1, 15), 'screening_type': 'hypertension'},
        ])
        self.assertNotIn('values', response.data['patient_screening_history'][0])
        self.assertEqual(self.client.get(f'/api/patients/{self.patient.pk}/').status_code, status.HTTP_200_OK)
        history_response = self.client.get(f'/api/patients/{self.patient.pk}/screenings/')
        self.assertEqual(history_response.status_code, status.HTTP_200_OK)
        self.assertEqual(history_response.data[0]['screening_type'], screening.screening_type)
        self.assertNotIn('values', history_response.data[0])
        denied_write = self.client.post(
            f'/api/patients/{self.patient.pk}/screenings/',
            {'screening_date': date.today().isoformat(), 'screening_type': 'other'},
            format='json',
        )
        self.assertEqual(denied_write.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=other_provider)
        self.assertEqual(self.client.get(f'/api/appointments/{request.pk}/').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.get(f'/api/patients/{self.patient.pk}/').status_code, status.HTTP_404_NOT_FOUND)

    def test_patient_can_cancel_future_confirmed_appointment_only(self):
        appointment = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            status=Appointment.CONFIRMED,
            provider=self.provider_user,
        )
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.patch(
            f'/api/appointments/{appointment.pk}/',
            {'status': Appointment.CANCELLED},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        appointment.refresh_from_db()
        self.assertEqual(appointment.status, Appointment.CANCELLED)

        past_appointment = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() - timedelta(days=1),
            status=Appointment.CONFIRMED,
            provider=self.provider_user,
        )
        response = self.client.patch(
            f'/api/appointments/{past_appointment.pk}/',
            {'status': Appointment.CANCELLED},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_provider_confirmation_and_decline_notify_patient(self):
        confirm_request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=2),
            purpose='Fictional appointment to accept',
            provider=self.provider_user,
        )
        decline_request = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=3),
            purpose='Fictional appointment to decline',
            provider=self.provider_user,
        )

        self.client.force_authenticate(user=self.provider_user)
        confirm_response = self.client.patch(
            f'/api/appointments/{confirm_request.pk}/',
            {'status': Appointment.CONFIRMED},
            format='json',
        )
        self.assertEqual(confirm_response.status_code, status.HTTP_200_OK)
        confirm_request.refresh_from_db()
        self.assertEqual(confirm_request.status, Appointment.CONFIRMED)
        confirmed_notification = Notification.objects.get(
            user=self.patient_user,
            type=Notification.TYPE_APPOINTMENT_STATUS,
            related_appointment=confirm_request,
        )
        self.assertIn('confirmed', confirmed_notification.message)

        decline_response = self.client.patch(
            f'/api/appointments/{decline_request.pk}/',
            {'status': Appointment.CANCELLED},
            format='json',
        )
        self.assertEqual(decline_response.status_code, status.HTTP_200_OK)
        decline_request.refresh_from_db()
        self.assertEqual(decline_request.status, Appointment.CANCELLED)
        declined_notification = Notification.objects.get(
            user=self.patient_user,
            type=Notification.TYPE_APPOINTMENT_STATUS,
            related_appointment=decline_request,
        )
        self.assertIn('cancelled', declined_notification.message)

    def test_provider_can_suggest_time_and_patient_can_accept_or_decline(self):
        suggested_date = timezone.now() + timedelta(days=8)
        appointment = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=7),
            provider=self.provider_user,
        )
        self.client.force_authenticate(user=self.provider_user)
        response = self.client.patch(
            f'/api/appointments/{appointment.pk}/',
            {'proposed_appointment_date': suggested_date.isoformat()},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        appointment.refresh_from_db()
        self.assertEqual(appointment.status, Appointment.REQUESTED)
        self.assertEqual(appointment.proposed_appointment_date, suggested_date)
        self.assertTrue(Notification.objects.filter(
            user=self.patient_user,
            related_appointment=appointment,
            message__contains='suggested',
        ).exists())

        self.client.force_authenticate(user=self.patient_user)
        response = self.client.post(
            f'/api/appointments/{appointment.pk}/respond-to-proposal/',
            {'accept': True},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        appointment.refresh_from_db()
        self.assertEqual(appointment.status, Appointment.CONFIRMED)
        self.assertEqual(appointment.appointment_date, suggested_date)
        self.assertIsNone(appointment.proposed_appointment_date)

        declined_appointment = Appointment.objects.create(
            patient=self.patient,
            appointment_date=timezone.now() + timedelta(days=10),
            proposed_appointment_date=timezone.now() + timedelta(days=11),
            provider=self.provider_user,
        )
        response = self.client.post(
            f'/api/appointments/{declined_appointment.pk}/respond-to-proposal/',
            {'accept': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        declined_appointment.refresh_from_db()
        self.assertEqual(declined_appointment.status, Appointment.REQUESTED)
        self.assertIsNone(declined_appointment.proposed_appointment_date)

    def test_patient_can_create_appointment_request(self):
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.post(
            '/api/appointments/',
            {
                'appointment_date': (timezone.now() + timedelta(days=5)).isoformat(),
                'purpose': 'Fictional routine follow-up',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        appointment = Appointment.objects.get(pk=response.data['id'])
        self.assertEqual(appointment.patient, self.patient)
        self.assertEqual(appointment.status, Appointment.REQUESTED)
        self.assertEqual(appointment.purpose, 'Fictional routine follow-up')

    def test_patient_appointment_request_can_select_a_provider(self):
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.post(
            '/api/appointments/',
            {
                'appointment_date': (timezone.now() + timedelta(days=5)).isoformat(),
                'purpose': 'Fictional routine follow-up',
                'provider': self.provider_user.pk,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        appointment = Appointment.objects.get(pk=response.data['id'])
        self.assertEqual(appointment.provider, self.provider_user)

    def test_appointment_request_notification_targets_selected_provider(self):
        other_provider = User.objects.create_user(
            username='other-provider@example.test',
            email='other-provider@example.test',
            password=TEST_PASSWORD,
        )
        AccountProfile.objects.create(
            user=other_provider,
            role=AccountProfile.PROVIDER,
            is_approved=True,
        )
        pending_provider = User.objects.create_user(
            username='pending-provider@example.test',
            email='pending-provider@example.test',
            password=TEST_PASSWORD,
        )
        AccountProfile.objects.create(
            user=pending_provider,
            role=AccountProfile.PROVIDER,
            is_approved=False,
        )

        self.client.force_authenticate(user=self.patient_user)
        selected_response = self.client.post('/api/appointments/', {
            'appointment_date': (timezone.now() + timedelta(days=5)).isoformat(),
            'provider': self.provider_user.pk,
            'purpose': 'Fictional selected-provider request',
        }, format='json')
        self.assertEqual(selected_response.status_code, status.HTTP_201_CREATED)
        selected_notification_users = set(Notification.objects.filter(
            type=Notification.TYPE_APPOINTMENT_REQUEST,
            related_appointment_id=selected_response.data['id'],
        ).values_list('user_id', flat=True))
        self.assertEqual(selected_notification_users, {self.provider_user.pk})

        unassigned_response = self.client.post('/api/appointments/', {
            'appointment_date': (timezone.now() + timedelta(days=6)).isoformat(),
            'purpose': 'Fictional unassigned-provider request',
        }, format='json')
        self.assertEqual(unassigned_response.status_code, status.HTTP_201_CREATED)
        unassigned_notification_users = set(Notification.objects.filter(
            type=Notification.TYPE_APPOINTMENT_REQUEST,
            related_appointment_id=unassigned_response.data['id'],
        ).values_list('user_id', flat=True))
        self.assertEqual(unassigned_notification_users, {self.provider_user.pk, other_provider.pk})

    def test_provider_sign_in_rejects_patient_account_context(self):
        response = self.client.post(
            '/api/auth/sign-in/',
            {
                'email': self.patient_user.email,
                'password': TEST_PASSWORD,
                'expected_role': AccountProfile.PROVIDER,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn('token', response.data)

    def test_provider_list_is_authenticated_and_includes_specialty(self):
        self.provider_user.account_profile.specialty = 'Fictional demo specialty'
        self.provider_user.account_profile.save(update_fields=['specialty'])
        inactive_provider = User.objects.create_user(
            username='inactive-provider@example.test',
            email='inactive-provider@example.test',
            password=TEST_PASSWORD,
            is_active=False,
        )
        AccountProfile.objects.create(
            user=inactive_provider,
            role=AccountProfile.PROVIDER,
            is_approved=True,
        )
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.get('/api/providers/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [{
            'id': self.provider_user.pk,
            'name': 'Alex',
            'specialty': 'Fictional demo specialty',
        }])

        self.client.force_authenticate(user=None)
        response = self.client.get('/api/providers/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_patient_cannot_assign_appointment_to_inactive_provider(self):
        inactive_provider = User.objects.create_user(
            username='inactive-provider@example.test',
            email='inactive-provider@example.test',
            password=TEST_PASSWORD,
            is_active=False,
        )
        AccountProfile.objects.create(
            user=inactive_provider,
            role=AccountProfile.PROVIDER,
            is_approved=True,
        )
        self.client.force_authenticate(user=self.patient_user)
        response = self.client.post('/api/appointments/', {
            'appointment_date': (timezone.now() + timedelta(days=5)).isoformat(),
            'purpose': 'Fictional request for inactive provider',
            'provider': inactive_provider.pk,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Appointment.objects.exists())

    def test_superuser_uses_provider_access_but_is_identified_as_admin(self):
        admin = User.objects.create_superuser(
            username='admin@example.test',
            email='admin@example.test',
            password=TEST_PASSWORD,
        )
        response = self.client.post('/api/auth/sign-in/', {
            'email': admin.email,
            'password': TEST_PASSWORD,
            'expected_role': AccountProfile.PROVIDER,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['account']['role'], AccountProfile.PROVIDER)
        self.assertTrue(response.data['account']['is_admin'])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {response.data['token']}")
        current_account = self.client.get('/api/auth/me/')
        self.assertEqual(current_account.status_code, status.HTTP_200_OK)
        self.assertTrue(current_account.data['is_admin'])

        patient_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': admin.email,
            'password': TEST_PASSWORD,
            'expected_role': AccountProfile.PATIENT,
        }, format='json')
        self.assertEqual(patient_sign_in.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn('token', patient_sign_in.data)

    def test_provider_can_read_and_update_listed_specialty(self):
        self.client.force_authenticate(user=self.provider_user)
        response = self.client.get('/api/auth/profile/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['specialty'], '')

        response = self.client.patch('/api/auth/profile/', {'specialty': 'Fictional clinic service'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.provider_user.account_profile.refresh_from_db()
        self.assertEqual(self.provider_user.account_profile.specialty, 'Fictional clinic service')

        self.client.force_authenticate(user=self.patient_user)
        response = self.client.patch('/api/auth/profile/', {'specialty': 'Should not be allowed'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_provider_registration_waits_for_admin_approval_before_sign_in(self):
        payload = {
            'email': 'pending-provider@example.test',
            'password': TEST_PASSWORD,
            'first_name': 'Riley',
            'last_name': 'Demo',
            'specialty': 'Fictional clinic specialty',
        }
        response = self.client.post('/api/auth/register/provider/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_202_ACCEPTED)
        self.assertNotIn('token', response.data)
        self.assertIn('administrator must approve', response.data['detail'])

        user = User.objects.get(username=payload['email'])
        self.assertFalse(user.account_profile.is_approved)
        response = self.client.post('/api/auth/sign-in/', {
            'email': payload['email'],
            'password': payload['password'],
            'expected_role': AccountProfile.PROVIDER,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn('token', response.data)

        self.client.force_authenticate(user=user)
        response = self.client.get('/api/providers/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=None)

        user.account_profile.is_approved = True
        user.account_profile.save(update_fields=['is_approved'])
        response = self.client.post('/api/auth/sign-in/', {
            'email': payload['email'],
            'password': payload['password'],
            'expected_role': AccountProfile.PROVIDER,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['account']['role'], AccountProfile.PROVIDER)

    def test_same_email_can_have_patient_and_provider_accounts(self):
        email = self.patient_user.email
        provider_password = f'{TEST_PASSWORD}Provider!'
        response = self.client.post('/api/auth/register/provider/', {
            'email': email,
            'password': provider_password,
            'first_name': 'Alex',
            'specialty': 'Fictional clinic specialty',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_202_ACCEPTED)

        provider_user = User.objects.get(email=email, account_profile__role=AccountProfile.PROVIDER)
        self.assertNotEqual(provider_user.username, email)
        self.assertEqual(User.objects.filter(email=email).count(), 2)

        patient_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': email,
            'password': TEST_PASSWORD,
            'expected_role': AccountProfile.PATIENT,
        }, format='json')
        self.assertEqual(patient_sign_in.status_code, status.HTTP_200_OK)
        self.assertEqual(patient_sign_in.data['account']['role'], AccountProfile.PATIENT)

        generic_patient_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': email,
            'password': TEST_PASSWORD,
        }, format='json')
        self.assertEqual(generic_patient_sign_in.status_code, status.HTTP_200_OK)
        self.assertEqual(generic_patient_sign_in.data['account']['role'], AccountProfile.PATIENT)

        provider_user.account_profile.is_approved = True
        provider_user.account_profile.save(update_fields=['is_approved'])
        generic_provider_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': email,
            'password': provider_password,
        }, format='json')
        self.assertEqual(generic_provider_sign_in.status_code, status.HTTP_200_OK)
        self.assertEqual(generic_provider_sign_in.data['account']['role'], AccountProfile.PROVIDER)

        provider_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': email,
            'password': provider_password,
            'expected_role': AccountProfile.PROVIDER,
        }, format='json')
        self.assertEqual(provider_sign_in.status_code, status.HTTP_200_OK)
        self.assertEqual(provider_sign_in.data['account']['role'], AccountProfile.PROVIDER)

        wrong_password_sign_in = self.client.post('/api/auth/sign-in/', {
            'email': email,
            'password': 'NotThePatientOrProviderPassword!9',
        }, format='json')
        self.assertEqual(wrong_password_sign_in.status_code, status.HTTP_400_BAD_REQUEST)
