from kvn_notify import list_devices
from kvn_notify.models import PushSubscription
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.sharing.services import accessible_trips_queryset
from apps.timeline.models import TimelineItem

from .models import ItemReminder
from .serializers import (
    DeviceSerializer,
    ItemReminderSerializer,
    NotificationSettingSerializer,
)
from .services.reminders import push_configured, reminders_enabled_for, set_reminders_enabled


class NotificationSettingView(APIView):
    """The reminders switch and the devices reminders go to.

    Subscribing a browser, the push key and test pushes are kvn-notify's own
    endpoints under /notify/; this view adds what is particular to Trippy.
    """

    permission_classes = [IsAuthenticated]

    def payload(self, user):
        return {
            "reminders_enabled": reminders_enabled_for(user),
            # False when the server has no push keys: the UI says nothing will arrive.
            "push_configured": push_configured(),
            "devices": DeviceSerializer(list_devices(user), many=True).data,
        }

    def get(self, request):
        return Response(self.payload(request.user))

    def patch(self, request):
        serializer = NotificationSettingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        set_reminders_enabled(request.user, serializer.validated_data["reminders_enabled"])
        return Response(self.payload(request.user))

    put = patch


class DeviceDeleteView(APIView):
    """Stop one of your devices receiving reminders, e.g. a lost phone. The
    browser you are in removes itself through kvn-notify's unsubscribe."""

    permission_classes = [IsAuthenticated]

    def delete(self, request, device_id):
        deleted, _ = PushSubscription.objects.filter(user=request.user, id=device_id).delete()
        if not deleted:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ItemReminderView(APIView):
    """The caller's own reminder for one item.

    Access is by visibility, not editability: being able to see an item is
    enough to remind yourself about it, so a reader on a shared trip qualifies.
    A reminder only ever reaches the devices of the person who set it, so this
    grants nobody the ability to notify anyone else.
    """

    permission_classes = [IsAuthenticated]

    def get_item(self, item_id):
        return generics.get_object_or_404(
            TimelineItem.objects.filter(
                trip__in=accessible_trips_queryset(self.request.user)
            ),
            id=item_id,
        )

    def get(self, request, item_id):
        item = self.get_item(item_id)
        reminder = ItemReminder.objects.filter(user=request.user, item=item).first()
        if reminder is None:
            return Response({"reminder": None})
        return Response({"reminder": ItemReminderSerializer(reminder).data})

    def put(self, request, item_id):
        item = self.get_item(item_id)
        existing = ItemReminder.objects.filter(user=request.user, item=item).first()
        serializer = ItemReminderSerializer(existing, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)

        reminder, created = ItemReminder.objects.update_or_create(
            user=request.user,
            item=item,
            defaults={
                "send_at": serializer.validated_data["send_at"],
                # Moving a reminder puts it back in the queue: a time that has
                # already been sent or failed should fire again at its new one.
                "status": ItemReminder.Status.PENDING,
                "sent_at": None,
                "error": "",
            },
        )
        return Response(
            {"reminder": ItemReminderSerializer(reminder).data},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, item_id):
        item = self.get_item(item_id)
        ItemReminder.objects.filter(user=request.user, item=item).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
