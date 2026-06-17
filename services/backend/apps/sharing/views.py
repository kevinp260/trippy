from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.trips.models import Trip
from apps.trips.serializers import TripSerializer

from .models import TripMembership, TripShareLink
from .serializers import (
    ShareUserSerializer,
    TripCollaboratorsSerializer,
    TripMembershipSerializer,
    TripMembershipUpdateSerializer,
    TripShareJoinResponseSerializer,
    TripShareLinkCreateSerializer,
    TripShareLinkSerializer,
)
from .services import accessible_trips_queryset, sync_trip_visibility


class TripShareLinkListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get_trip(self):
        return get_object_or_404(Trip.objects.select_related("owner"), id=self.kwargs["trip_id"])

    def get(self, request, trip_id):
        trip = self.get_trip()
        if trip.owner_id != request.user.id:
            raise PermissionDenied("Only the trip owner can manage share links.")

        active_links = trip.share_links.filter(is_active=True, expires_at__gt=timezone.now())
        serializer = TripShareLinkSerializer(active_links, many=True)
        return Response(serializer.data)

    def post(self, request, trip_id):
        trip = self.get_trip()
        if trip.owner_id != request.user.id:
            raise PermissionDenied("Only the trip owner can manage share links.")

        serializer = TripShareLinkCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        role = serializer.validated_data["role"]
        share_link = (
            trip.share_links.filter(is_active=True, role=role, expires_at__gt=timezone.now())
            .order_by("-created_at")
            .first()
        )
        created = False
        if share_link is None:
            share_link = serializer.save(trip=trip, created_by=request.user)
            created = True
        sync_trip_visibility(trip)
        return Response(
            TripShareLinkSerializer(share_link, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class TripShareLinkDeleteView(generics.DestroyAPIView):
    permission_classes = [IsAuthenticated]
    lookup_url_kwarg = "share_link_id"

    def get_queryset(self):
        return TripShareLink.objects.filter(trip__owner=self.request.user)

    def perform_destroy(self, instance):
        trip = instance.trip
        instance.delete()
        sync_trip_visibility(trip)


class TripCollaboratorsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, trip_id):
        trip = get_object_or_404(Trip.objects.select_related("owner"), id=trip_id)
        if trip.owner_id != request.user.id:
            raise PermissionDenied("Only the trip owner can manage collaborators.")

        memberships = trip.memberships.select_related("user").all()
        serializer = TripCollaboratorsSerializer(
            {
                "owner": trip.owner,
                "memberships": memberships,
            }
        )
        return Response(serializer.data)


class TripMembershipDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_membership(self):
        membership = get_object_or_404(
            TripMembership.objects.select_related("trip", "user"),
            id=self.kwargs["membership_id"],
            trip_id=self.kwargs["trip_id"],
        )
        if membership.trip.owner_id != self.request.user.id:
            raise PermissionDenied("Only the trip owner can manage collaborators.")
        return membership

    def patch(self, request, trip_id, membership_id):
        membership = self.get_membership()
        serializer = TripMembershipUpdateSerializer(membership, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(TripMembershipSerializer(membership).data)

    def delete(self, request, trip_id, membership_id):
        membership = self.get_membership()
        trip = membership.trip
        membership.delete()
        sync_trip_visibility(trip)
        return Response(status=status.HTTP_204_NO_CONTENT)


class TripShareJoinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, token):
        share_link = get_object_or_404(
            TripShareLink.objects.select_related("trip", "trip__owner"),
            token=token,
            is_active=True,
        )
        if share_link.expires_at <= timezone.now():
            share_link.is_active = False
            share_link.save(update_fields=("is_active", "updated_at"))
            sync_trip_visibility(share_link.trip)
            return Response(
                {"detail": "This invite link has expired. Ask the trip owner to share a new one."},
                status=status.HTTP_410_GONE,
            )
        trip = share_link.trip

        if trip.owner_id == request.user.id:
            return Response(
                TripShareJoinResponseSerializer(
                    {
                        "detail": "You already own this trip.",
                        "trip": TripSerializer(trip, context={"request": request}).data,
                        "membership": None,
                    }
                ).data
            )

        membership, created = TripMembership.objects.update_or_create(
            trip=trip,
            user=request.user,
            defaults={
                "role": share_link.role,
                "invited_by": trip.owner,
            },
        )
        sync_trip_visibility(trip)
        detail = "Trip added to your workspace." if created else "Trip access updated."
        return Response(
            TripShareJoinResponseSerializer(
                {
                    "detail": detail,
                    "trip": TripSerializer(trip, context={"request": request}).data,
                    "membership": TripMembershipSerializer(membership).data,
                }
            ).data
        )
