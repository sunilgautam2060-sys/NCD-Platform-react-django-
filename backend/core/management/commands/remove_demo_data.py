from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q

from core.models import AccountProfile, Appointment, Notification, Patient, Screening


User = get_user_model()
DEMO_EMAILS = (
    'provider@demo.local',
    'patient1@demo.local',
    'patient2@demo.local',
    'patient3@demo.local',
)


class Command(BaseCommand):
    help = 'Preview or remove only the reserved @demo.local accounts and their linked data.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--delete',
            action='store_true',
            help='Delete the reserved demo accounts and records shown by the preview.',
        )

    @transaction.atomic
    def handle(self, *args, **options):
        users = User.objects.filter(email__in=DEMO_EMAILS)
        user_ids = list(users.values_list('pk', flat=True))
        patient_ids = list(AccountProfile.objects.filter(
            user_id__in=user_ids,
            role=AccountProfile.PATIENT,
            patient_id__isnull=False,
        ).values_list('patient_id', flat=True))
        notification_filter = Q(user_id__in=user_ids)
        if patient_ids:
            notification_filter |= Q(related_appointment__patient_id__in=patient_ids)
            notification_filter |= Q(related_screening__patient_id__in=patient_ids)

        counts = {
            'reserved_demo_accounts': len(user_ids),
            'linked_demo_patients': len(set(patient_ids)),
            'linked_screenings': Screening.objects.filter(patient_id__in=patient_ids).count(),
            'linked_appointments': Appointment.objects.filter(patient_id__in=patient_ids).count(),
            'related_notifications': Notification.objects.filter(notification_filter).distinct().count(),
        }
        self.stdout.write(str(counts))

        if not options['delete']:
            self.stdout.write('Preview only. Pass --delete to remove these reserved demo records.')
            return

        Notification.objects.filter(notification_filter).delete()
        Patient.objects.filter(pk__in=patient_ids).delete()
        users.delete()
        self.stdout.write(self.style.SUCCESS('Reserved demo accounts and linked data removed.'))
