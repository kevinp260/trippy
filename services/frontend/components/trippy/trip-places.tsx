"use client";

import { Pencil, Plus, Save, ScanSearch, Trash2 } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useCallback, useMemo, useState } from "react";

import type { DestinationCandidate, MapsUrlVerification, TripDestination, TripMapDataResponse, TripPlace, TripPlaceCategory } from "../../types";
import { PlaceDialog } from "../forms/place-dialog";
import { placeCategories as categories } from "../../lib/place-categories";
import { useAuth } from "../layout/auth-provider";
import { normalizeCoordinate, normalizeCoordinatePair } from "../../lib/coordinates";
import { GooglePlaceAutocomplete, type GooglePlaceSelection } from "./maps/google-place-autocomplete";
import { formatRequestError } from "./common";
import {
  Button, ConfirmDialog, Disclosure, Field, FieldGrid, FormMessage, IconButton, Line, Lines, Menu, Note, PlaceTile, SearchInput, Section, Segmented,
  SelectInput, Sheet, TextareaInput, TextInput, type SelectOption,
} from "../kit";

const compactListLimit = 5;

type DestinationEntryMode = "saved" | "google" | "url" | "manual";

const categoryOptions: SelectOption[] = categories.map((category) => ({
  value: category,
  label: category,
}));

function googleMapsPlaceHref(place: TripPlace) {
  const latitude = place.place.effective_latitude;
  const longitude = place.place.effective_longitude;
  const query = latitude && longitude
    ? `${latitude},${longitude}`
    : place.place.effective_address || place.label || place.place.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * The cities a trip shows on the globe and the places saved for it, with
 * everything that adds, edits and removes them.
 */
export function TripPlaces({ tripId, canEdit, mapData, setMapData, destinationCandidates, setDestinationCandidates, reload }: {
  tripId: string;
  canEdit: boolean;
  mapData: TripMapDataResponse;
  setMapData: Dispatch<SetStateAction<TripMapDataResponse | null>>;
  destinationCandidates: DestinationCandidate[];
  setDestinationCandidates: Dispatch<SetStateAction<DestinationCandidate[]>>;
  reload: () => Promise<void>;
}) {
  const { authorizedRequest } = useAuth();
  const [editingPlace, setEditingPlace] = useState<TripPlace | null>(null);
  const [editPlaceName, setEditPlaceName] = useState("");
  const [editPlaceAddress, setEditPlaceAddress] = useState("");
  const [editPlaceLocality, setEditPlaceLocality] = useState("");
  const [editPlaceCountryCode, setEditPlaceCountryCode] = useState("");
  const [editPlaceLatitude, setEditPlaceLatitude] = useState("");
  const [editPlaceLongitude, setEditPlaceLongitude] = useState("");
  const [editPlaceLabel, setEditPlaceLabel] = useState("");
  const [editPlaceNotes, setEditPlaceNotes] = useState("");
  const [editPlaceCategory, setEditPlaceCategory] = useState<TripPlaceCategory>("other");
  const [savingPlaceEdit, setSavingPlaceEdit] = useState(false);
  const [pendingPlaceDelete, setPendingPlaceDelete] = useState<TripPlace | null>(null);
  const [deletingPlace, setDeletingPlace] = useState(false);
  const [placeManagementError, setPlaceManagementError] = useState<string | null>(null);
  const [savingDestination, setSavingDestination] = useState(false);
  const [destinationError, setDestinationError] = useState<string | null>(null);
  const [destinationPlaceId, setDestinationPlaceId] = useState("");
  const [destinationLabel, setDestinationLabel] = useState("");
  const [destinationCountryCode, setDestinationCountryCode] = useState("");
  const [destinationMapsUrl, setDestinationMapsUrl] = useState("");
  const [destinationLatitude, setDestinationLatitude] = useState("");
  const [destinationLongitude, setDestinationLongitude] = useState("");
  const [destinationVerification, setDestinationVerification] = useState<MapsUrlVerification | null>(null);
  const [verifyingDestination, setVerifyingDestination] = useState(false);
  const [deletingDestinationId, setDeletingDestinationId] = useState<string | null>(null);
  const [pendingDestinationDelete, setPendingDestinationDelete] = useState<TripDestination | null>(null);
  const [destinationDialogOpen, setDestinationDialogOpen] = useState(false);
  const [destinationEntryMode, setDestinationEntryMode] = useState<DestinationEntryMode>("manual");
  const [destinationListExpanded, setDestinationListExpanded] = useState(false);
  const [destinationSearch, setDestinationSearch] = useState("");
  const [placeDialogOpen, setPlaceDialogOpen] = useState(false);
  const [placeListExpanded, setPlaceListExpanded] = useState(false);
  const [placeSearch, setPlaceSearch] = useState("");
  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const locatedTripPlaces = useMemo(
    () => mapData?.places.filter((tripPlace) =>
      tripPlace.place.effective_latitude !== null && tripPlace.place.effective_longitude !== null,
    ) ?? [],
    [mapData],
  );
  const availableDestinationPlaces = useMemo(() => {
    const destinationPlaceIds = new Set(
      mapData?.destinations.map((destination) => destination.place?.id).filter(Boolean),
    );
    return locatedTripPlaces.filter((tripPlace) => !destinationPlaceIds.has(tripPlace.place.id));
  }, [locatedTripPlaces, mapData]);
  const otherAvailableDestinationPlaces = useMemo(() => {
    const suggestedIds = new Set(destinationCandidates.map((candidate) => candidate.place_id));
    return availableDestinationPlaces.filter((tripPlace) => !suggestedIds.has(tripPlace.place.id));
  }, [availableDestinationPlaces, destinationCandidates]);
  const savedDestinationOptions = useMemo<SelectOption[]>(
    () => otherAvailableDestinationPlaces.map((tripPlace) => ({
      value: tripPlace.place.id,
      label: tripPlace.place.effective_locality_name || tripPlace.label || tripPlace.place.name,
    })),
    [otherAvailableDestinationPlaces],
  );
  const visibleDestinations = useMemo(() => {
    const destinations = mapData?.destinations ?? [];
    if (!destinationListExpanded) return destinations.slice(0, compactListLimit);
    const query = destinationSearch.trim().toLocaleLowerCase();
    if (!query) return destinations;
    return destinations.filter((destination) => [
      destination.label,
      destination.country_code,
      destination.place?.effective_locality_name,
    ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
  }, [destinationListExpanded, destinationSearch, mapData]);
  const visiblePlaces = useMemo(() => {
    const places = mapData?.places ?? [];
    if (!placeListExpanded) return places.slice(0, compactListLimit);
    const query = placeSearch.trim().toLocaleLowerCase();
    if (!query) return places;
    return places.filter((tripPlace) => [
      tripPlace.label,
      tripPlace.place.name,
      tripPlace.place.effective_address,
      tripPlace.place.effective_locality_name,
      tripPlace.category,
    ].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
  }, [mapData, placeListExpanded, placeSearch]);
  function resetDestinationDraft() {
    setDestinationPlaceId("");
    setDestinationLabel("");
    setDestinationCountryCode("");
    setDestinationMapsUrl("");
    setDestinationLatitude("");
    setDestinationLongitude("");
    setDestinationVerification(null);
    setDestinationError(null);
  }

  function changeDestinationMode(mode: DestinationEntryMode) {
    resetDestinationDraft();
    setDestinationEntryMode(mode);
  }

  function openDestinationDialog() {
    resetDestinationDraft();
    setDestinationEntryMode(
      availableDestinationPlaces.length ? "saved" : googleMapsApiKey ? "google" : "url",
    );
    setDestinationDialogOpen(true);
  }

  function closeDestinationDialog() {
    if (savingDestination) return;
    setDestinationDialogOpen(false);
  }

  function openPlaceDialog() {
    setPlaceDialogOpen(true);
  }

  function openPlaceEdit(tripPlace: TripPlace) {
    setEditingPlace(tripPlace);
    setEditPlaceName(tripPlace.place.name);
    setEditPlaceAddress(tripPlace.place.effective_address ?? "");
    setEditPlaceLocality(tripPlace.place.effective_locality_name ?? "");
    setEditPlaceCountryCode(tripPlace.place.effective_country_code);
    setEditPlaceLatitude(tripPlace.place.effective_latitude ?? "");
    setEditPlaceLongitude(tripPlace.place.effective_longitude ?? "");
    setEditPlaceLabel(tripPlace.label);
    setEditPlaceNotes(tripPlace.notes ?? "");
    setEditPlaceCategory(tripPlace.category);
    setPlaceManagementError(null);
  }

  async function savePlaceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPlace) return;
    setSavingPlaceEdit(true);
    setPlaceManagementError(null);
    try {
      const coordinates = normalizeCoordinatePair(editPlaceLatitude, editPlaceLongitude);
      const updated = await authorizedRequest<TripPlace>(`/trips/${tripId}/places/${editingPlace.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          label: editPlaceLabel.trim(),
          notes: editPlaceNotes.trim() || null,
          category: editPlaceCategory,
          place_updates: {
            name: editPlaceName.trim(),
            address: editPlaceAddress.trim() || null,
            locality_name: editPlaceLocality.trim() || null,
            country_code: editPlaceCountryCode.trim().toUpperCase(),
            latitude: coordinates?.latitude ?? null,
            longitude: coordinates?.longitude ?? null,
          },
        }),
      });
      setMapData((current) => current ? {
        ...current,
        places: current.places.map((tripPlace) => tripPlace.id === updated.id ? updated : tripPlace),
      } : current);
      setEditingPlace(null);
    } catch (saveError) {
      setPlaceManagementError(formatRequestError(saveError, "Unable to update this saved place."));
    } finally {
      setSavingPlaceEdit(false);
    }
  }

  async function deleteSavedPlace() {
    if (!pendingPlaceDelete) return;
    setDeletingPlace(true);
    setPlaceManagementError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/places/${pendingPlaceDelete.id}/`, { method: "DELETE" });
      setMapData((current) => current ? {
        ...current,
        places: current.places.filter((tripPlace) => tripPlace.id !== pendingPlaceDelete.id),
      } : current);
      setDestinationCandidates((current) => current.filter((candidate) => candidate.place_id !== pendingPlaceDelete.place.id));
      if (destinationPlaceId === pendingPlaceDelete.place.id) setDestinationPlaceId("");
      setPendingPlaceDelete(null);
    } catch (deleteError) {
      setPlaceManagementError(formatRequestError(deleteError, "Unable to delete this saved place."));
    } finally {
      setDeletingPlace(false);
    }
  }


  const selectGoogleDestination = useCallback((selection: GooglePlaceSelection) => {
    setDestinationPlaceId("");
    setDestinationLabel(selection.locality || selection.name);
    setDestinationCountryCode(selection.countryCode.toUpperCase());
    setDestinationLatitude(normalizeCoordinate(selection.latitude, "latitude"));
    setDestinationLongitude(normalizeCoordinate(selection.longitude, "longitude"));
    setDestinationVerification(null);
    setDestinationError(null);
  }, []);

  async function confirmDestination(candidate: DestinationCandidate) {
    setSavingDestination(true);
    setDestinationError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/destinations/`, {
        method: "POST",
        body: JSON.stringify({
          place_id: candidate.place_id,
          label: candidate.label,
          country_code: candidate.country_code,
          sequence: mapData?.destinations.length ?? 0,
          source: "place",
        }),
      });
      await reload();
      resetDestinationDraft();
      setDestinationDialogOpen(false);
      } catch (saveError) {
      setDestinationError(formatRequestError(saveError, "Unable to add this globe destination."));
    } finally {
      setSavingDestination(false);
    }
  }

  function selectDestinationPlace(placeId: string) {
    setDestinationPlaceId(placeId);
    setDestinationVerification(null);
    setDestinationMapsUrl("");
    if (!placeId) return;
    const tripPlace = locatedTripPlaces.find((entry) => entry.place.id === placeId);
    if (!tripPlace) return;
    setDestinationLabel(tripPlace.place.effective_locality_name || tripPlace.label || tripPlace.place.name);
    setDestinationCountryCode(tripPlace.place.effective_country_code || "");
    setDestinationLatitude("");
    setDestinationLongitude("");
  }

  async function verifyDestinationMapsUrl() {
    setVerifyingDestination(true);
    setDestinationError(null);
    try {
      const result = await authorizedRequest<MapsUrlVerification>(`/trips/${tripId}/places/verify-url/`, {
        method: "POST",
        body: JSON.stringify({ maps_url: destinationMapsUrl }),
      });
      setDestinationVerification(result);
      if (result.name && !destinationLabel) setDestinationLabel(result.name);
      if (result.latitude) setDestinationLatitude(result.latitude);
      if (result.longitude) setDestinationLongitude(result.longitude);
      setDestinationPlaceId("");
    } catch (verifyError) {
      setDestinationVerification(null);
      setDestinationError(formatRequestError(verifyError, "Unable to verify this Maps URL."));
    } finally {
      setVerifyingDestination(false);
    }
  }

  async function addDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDestination(true);
    setDestinationError(null);
    try {
      const body: Record<string, string | number> = {
        label: destinationLabel.trim(),
        country_code: destinationCountryCode.trim().toUpperCase(),
        sequence: mapData?.destinations.length ?? 0,
      };
      if (destinationPlaceId) {
        body.place_id = destinationPlaceId;
        body.source = "place";
      } else {
        const coordinates = normalizeCoordinatePair(destinationLatitude, destinationLongitude);
        if (!coordinates) throw new Error("Enter both latitude and longitude.");
        body.latitude = coordinates.latitude;
        body.longitude = coordinates.longitude;
        body.source = "manual";
      }
      await authorizedRequest<TripDestination>(`/trips/${tripId}/destinations/`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      await reload();
      resetDestinationDraft();
      setDestinationDialogOpen(false);
      } catch (saveError) {
      setDestinationError(formatRequestError(saveError, "Unable to add this globe destination."));
    } finally {
      setSavingDestination(false);
    }
  }

  async function deleteDestination() {
    if (!pendingDestinationDelete) return;
    setDeletingDestinationId(pendingDestinationDelete.id);
    setDestinationError(null);
    try {
      await authorizedRequest(`/trips/${tripId}/destinations/${pendingDestinationDelete.id}/`, {
        method: "DELETE",
      });
      await reload();
      setPendingDestinationDelete(null);
    } catch (deleteError) {
      setDestinationError(formatRequestError(deleteError, "Unable to remove this globe destination."));
    } finally {
      setDeletingDestinationId(null);
    }
  }

  return (
    <>
      <Section
        actions={canEdit ? <Button compact icon={Plus} onClick={openDestinationDialog} variant="quiet">Add</Button> : null}
        note={mapData.destinations.length || undefined}
        title="Destinations"
      >
        {destinationListExpanded ? (
          <SearchInput aria-label="Search destinations" onChange={(event) => setDestinationSearch(event.target.value)} placeholder="Search destinations" type="search" value={destinationSearch} />
        ) : null}
        <Lines>
          {visibleDestinations.map((destination) => (
            <Line
              key={destination.id}
              leading={<PlaceTile category="city" />}
              meta={destination.country_code || destination.place?.effective_locality_name || undefined}
              title={destination.label}
              trailing={canEdit ? <IconButton icon={Trash2} label={`Remove ${destination.label}`} onClick={() => setPendingDestinationDelete(destination)} /> : null}
            />
          ))}
        </Lines>
        {!mapData.destinations.length ? <Note>The cities this trip shows on the globe. Add the main one to start.</Note> : null}
        {mapData.destinations.length && !visibleDestinations.length ? <Note>No destinations match your search.</Note> : null}
        {mapData.destinations.length > compactListLimit ? (
          <Button
            onClick={() => {
              setDestinationListExpanded((current) => !current);
              setDestinationSearch("");
            }}
            variant="secondary"
          >
            {destinationListExpanded ? "Show fewer" : `Show all ${mapData.destinations.length}`}
          </Button>
        ) : null}
      </Section>

      <Section
        actions={canEdit ? <Button compact icon={Plus} onClick={openPlaceDialog} variant="quiet">Add</Button> : null}
        note={mapData.places.length || undefined}
        title="Saved places"
      >
        {placeListExpanded ? (
          <SearchInput aria-label="Search saved places" onChange={(event) => setPlaceSearch(event.target.value)} placeholder="Search saved places" type="search" value={placeSearch} />
        ) : null}
        <Lines>
          {visiblePlaces.map((tripPlace) => {
            const label = tripPlace.label || tripPlace.place.name;
            return (
              <Line
                href={googleMapsPlaceHref(tripPlace)}
                key={tripPlace.id}
                leading={<PlaceTile category={tripPlace.category} />}
                meta={tripPlace.place.effective_address || tripPlace.place.effective_locality_name || "Address not set"}
                title={label}
                trailing={canEdit ? (
                  <Menu
                    actions={[
                      { id: "edit", label: "Edit place", icon: Pencil, onClick: () => openPlaceEdit(tripPlace) },
                      {
                        id: "delete",
                        label: "Delete place",
                        icon: Trash2,
                        danger: true,
                        onClick: () => {
                          setPendingPlaceDelete(tripPlace);
                          setPlaceManagementError(null);
                        },
                      },
                    ]}
                    label={`Actions for ${label}`}
                    tone="ghost"
                  />
                ) : null}
              />
            );
          })}
        </Lines>
        {!mapData.places.length ? <Note>Hotels, stations and restaurants you save here can be picked when you add to the plan.</Note> : null}
        {mapData.places.length && !visiblePlaces.length ? <Note>No saved places match your search.</Note> : null}
        {mapData.places.length > compactListLimit ? (
          <Button
            onClick={() => {
              setPlaceListExpanded((current) => !current);
              setPlaceSearch("");
            }}
            variant="secondary"
          >
            {placeListExpanded ? "Show fewer" : `Show all ${mapData.places.length}`}
          </Button>
        ) : null}
      </Section>

      {destinationDialogOpen ? (
        <Sheet
          footer={(
            <Button
              disabled={savingDestination || !destinationLabel.trim() || (
                destinationEntryMode === "saved" ? !destinationPlaceId :
                destinationEntryMode === "google" ? !destinationLatitude || !destinationLongitude :
                destinationEntryMode === "url" ? destinationVerification?.status !== "coordinates" :
                !destinationLatitude || !destinationLongitude
              )}
              icon={savingDestination ? Save : Plus}
              type="submit"
              wide
            >
              {savingDestination ? "Saving" : "Add destination"}
            </Button>
          )}
          onClose={closeDestinationDialog}
          onSubmit={addDestination}
          title="Add a destination"
        >
          <p>A city or region this trip goes to. It shows on the globe.</p>
          <Segmented
            label="Where the destination comes from"
            onChange={changeDestinationMode}
            options={[
              { value: "saved" as const, label: "Saved" },
              ...(googleMapsApiKey ? [{ value: "google" as const, label: "Google" }] : []),
              { value: "url" as const, label: "Maps link" },
              { value: "manual" as const, label: "By hand" },
            ]}
            value={destinationEntryMode}
          />

          {destinationEntryMode === "saved" ? (
            <>
              {destinationCandidates.length ? (
                <Section title="From your plan">
                  <Lines>
                    {destinationCandidates.map((candidate) => (
                      <Line
                        key={`${candidate.label}-${candidate.country_code}`}
                        leading={<PlaceTile category="city" />}
                        meta={candidate.source_place_name}
                        title={candidate.label}
                        trailing={<Button disabled={savingDestination} onClick={() => void confirmDestination(candidate)} variant="secondary">Add</Button>}
                      />
                    ))}
                  </Lines>
                </Section>
              ) : null}
              {otherAvailableDestinationPlaces.length ? (
                <Field label={destinationCandidates.length ? "Other saved places" : "Saved place"}>
                  <SelectInput
                    options={savedDestinationOptions}
                    placeholder="Choose a place"
                    value={destinationPlaceId}
                    onValueChange={selectDestinationPlace}
                  />
                </Field>
              ) : null}
              {!otherAvailableDestinationPlaces.length && !destinationCandidates.length ? <Note>No saved place has a location yet. Choose another way above.</Note> : null}
            </>
          ) : null}

          {destinationEntryMode === "google" && googleMapsApiKey ? (
            <Field group label="Search Google">
              <GooglePlaceAutocomplete apiKey={googleMapsApiKey} onSelect={selectGoogleDestination} />
            </Field>
          ) : null}

          {destinationEntryMode === "url" ? (
            <>
              <Field label="Maps link">
                <TextInput
                  onChange={(event) => {
                    setDestinationMapsUrl(event.target.value);
                    setDestinationVerification(null);
                    setDestinationLabel("");
                    setDestinationCountryCode("");
                    setDestinationLatitude("");
                    setDestinationLongitude("");
                  }}
                  placeholder="https://maps.google.com/..."
                  type="url"
                  value={destinationMapsUrl}
                />
              </Field>
              <Button disabled={!destinationMapsUrl || verifyingDestination} icon={ScanSearch} onClick={verifyDestinationMapsUrl} variant="secondary">
                {verifyingDestination ? "Checking" : "Check the link"}
              </Button>
            </>
          ) : null}

          {destinationVerification ? (
            <FormMessage tone={destinationVerification.status === "coordinates" ? "success" : "error"}>{destinationVerification.message}</FormMessage>
          ) : null}

          {(destinationEntryMode === "manual" || destinationPlaceId || destinationLatitude || destinationLongitude) ? (
            <>
              <Field label="Name">
                <TextInput onChange={(event) => setDestinationLabel(event.target.value)} required value={destinationLabel} />
              </Field>
              <Field label="Country code">
                <TextInput maxLength={2} onChange={(event) => setDestinationCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={destinationCountryCode} />
              </Field>
              {destinationEntryMode === "saved" ? null : (
                <FieldGrid>
                  <Field label="Latitude">
                    <TextInput inputMode="decimal" onChange={(event) => setDestinationLatitude(event.target.value)} required value={destinationLatitude} />
                  </Field>
                  <Field label="Longitude">
                    <TextInput inputMode="decimal" onChange={(event) => setDestinationLongitude(event.target.value)} required value={destinationLongitude} />
                  </Field>
                </FieldGrid>
              )}
            </>
          ) : null}
          {destinationError ? <FormMessage>{destinationError}</FormMessage> : null}
        </Sheet>
      ) : null}

      <PlaceDialog
        open={placeDialogOpen}
        sequence={mapData?.places.length ?? 0}
        tripId={tripId}
        onClose={() => setPlaceDialogOpen(false)}
        onCreated={async () => {
          // Refetch rather than splice: the map data carries ordering and
          // derived fields this page renders from, not just the place.
          try {
            const refreshed = await authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`);
            setMapData(refreshed);
          } catch (refreshError) {
            setPlaceManagementError(formatRequestError(refreshError, "Place saved, but the map did not refresh."));
          }
        }}
      />

      {editingPlace ? (
        <Sheet
          footer={<Button disabled={savingPlaceEdit} icon={Save} type="submit" wide>{savingPlaceEdit ? "Saving" : "Save place"}</Button>}
          onClose={() => setEditingPlace(null)}
          onSubmit={savePlaceEdit}
          title="Edit place"
        >
          <p>The name and location change everywhere this place is used. The rest is for this trip only.</p>
          <Field label="Place name">
            <TextInput maxLength={255} onChange={(event) => setEditPlaceName(event.target.value)} required value={editPlaceName} />
          </Field>
          <Field label="Name on this trip">
            <TextInput onChange={(event) => setEditPlaceLabel(event.target.value)} placeholder={editingPlace.place.name} value={editPlaceLabel} />
          </Field>
          <Field label="Category">
            <SelectInput
              options={categoryOptions}
              value={editPlaceCategory}
              onValueChange={(value) => setEditPlaceCategory(value as TripPlaceCategory)}
            />
          </Field>
          <Field label="Notes">
            <TextareaInput onChange={(event) => setEditPlaceNotes(event.target.value)} rows={4} value={editPlaceNotes} />
          </Field>
          <Disclosure summary="Clearing a field brings Google's value back" title="Location">
            <Field label="Address">
              <TextInput onChange={(event) => setEditPlaceAddress(event.target.value)} value={editPlaceAddress} />
            </Field>
            <FieldGrid>
              <Field label="City or region">
                <TextInput maxLength={255} onChange={(event) => setEditPlaceLocality(event.target.value)} value={editPlaceLocality} />
              </Field>
              <Field label="Country code">
                <TextInput maxLength={2} onChange={(event) => setEditPlaceCountryCode(event.target.value.toUpperCase())} placeholder="ES" value={editPlaceCountryCode} />
              </Field>
              <Field label="Latitude">
                <TextInput inputMode="decimal" onChange={(event) => setEditPlaceLatitude(event.target.value)} value={editPlaceLatitude} />
              </Field>
              <Field label="Longitude">
                <TextInput inputMode="decimal" onChange={(event) => setEditPlaceLongitude(event.target.value)} value={editPlaceLongitude} />
              </Field>
            </FieldGrid>
          </Disclosure>
          {placeManagementError ? <FormMessage>{placeManagementError}</FormMessage> : null}
        </Sheet>
      ) : null}

      {pendingDestinationDelete ? (
        <ConfirmDialog
          body={`${pendingDestinationDelete.label} will no longer appear in this trip's globe route. Saved places and timeline items are not removed.`}
          busy={Boolean(deletingDestinationId)}
          busyLabel="Removing"
          confirmIcon={Trash2}
          confirmLabel="Remove destination"
          error={destinationError}
          onCancel={() => setPendingDestinationDelete(null)}
          onConfirm={() => void deleteDestination()}
          title="Remove this destination?"
        />
      ) : null}

      {pendingPlaceDelete ? (
        <ConfirmDialog
          body={`This removes ${pendingPlaceDelete.label || pendingPlaceDelete.place.name} from this trip's place library. Existing timeline items, destinations and media using the location are unchanged.`}
          busy={deletingPlace}
          busyLabel="Deleting"
          confirmIcon={Trash2}
          confirmLabel="Delete place"
          error={placeManagementError}
          onCancel={() => setPendingPlaceDelete(null)}
          onConfirm={() => void deleteSavedPlace()}
          title="Delete this saved place?"
        />
      ) : null}
    </>
  );
}
