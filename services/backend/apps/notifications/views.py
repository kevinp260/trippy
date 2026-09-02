from django.conf import settings
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.sharing.services import accessible_trips_queryset
from apps.timeline.models import TimelineItem

from .models import ItemReminder, NotificationSetting, PushSubscription
from .serializers import (
    ItemReminderSerializer,
    NotificationSettingSerializer,
    PushSubscriptionSerializer,
)


class VapidKeyView(APIView):
    """The public half of the signing key, and only ever that half.

    Served rather than baked into the frontend bundle so rotating the pair does
    not need a rebuild — and so a browser cannot be handed a stale key that the
    server no longer signs with.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "public_key": settings.VAPID_PUBLIC_KEY,
                "configured": bool(
                    settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY
                ),
            }
        )


class NotificationSettingView(generics.RetrieveUpdateAPIView):
    serializer_class = NotificationSettingSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        # Created on first read rather than at signup, so existing accounts do
        # not need a backfill and a missing row still means "on".
        setting, _ = NotificationSetting.objects.get_or_create(user=self.request.user)
        return setting


class PushSubscriptionCreateView(generics.CreateAPIView):
    serializer_class = PushSubscriptionSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # The endpoint is the device's identity. Re-subscribing in the same
        # browser returns the same endpoint, so this updates instead of
        # collecting a new row every visit — and it re-points the row at the
        # current user if a different person signed in on a shared machine.
        subscription, created = PushSubscription.objects.update_or_create(
            endpoint=serializer.validated_data["endpoint"],
            defaults={
                "user": request.user,
                "p256dh": serializer.validated_data["p256dh"],
                "auth": serializer.validated_data["auth"],
                "user_agent": serializer.validated_data.get("user_agent", ""),
                "last_failed_at": None,
            },
        )
        return Response(
            self.get_serializer(subscription).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class PushSubscriptionDeleteView(generics.DestroyAPIView):
    permission_classes = [IsAuthenticated]
    lookup_url_kwarg = "subscription_id"

    def get_queryset(self):
        return PushSubscription.objects.filter(user=self.request.user)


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
