"use client";

import { useEffect, useState } from "react";

import { formatDateTimeInput, parseDateTimeInput } from "../../lib/formatters";
import type { TimelineItem, TimelineItemType, TripPlace, TripPlaceCategory } from "../../types";
import {
  orderedTimelineTypes,
  timelinePaymentStatusIcons,
  timelinePaymentStatusLabels,
  timelineStatusIcons,
  timelineStatusLabels,
  timelineTypeIcons,
  timelineTypeLabels,
} from "../timeline/timeline-meta";
import { FormMessage } from "../ui/form-message";
import {
  DateTimeInput,
  Field,
  SelectInput,
  TextInput,
  TextareaInput,
} from "./field-controls";
import { TimezoneField } from "./timezone-field";
import { emptyEndpointDraft, endpointReference, PlaceEndpointField, type EndpointPlaceDraft } from "./place-endpoint-field";

const ROUTE_LIKE_TYPES: TimelineItemType[] = ["flight", "train", "bus", "transport"];


export function TimelineItemForm({
  item,
  tripTimezone,
  submitLabel,
  embedded = false,
  tripPlaces = [],
  onSubmit,
}: {
  item?: TimelineItem | null;
  tripTimezone?: string | null;
  knownPlaces?: unknown;
  tripPlaces?: TripPlace[];
  submitLabel: string;
  embedded?: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [values, setValues] = useState({
    type: item?.type ?? "flight",
    title: item?.title ?? "",
    description: item?.description ?? "",
    start_at: formatDateTimeInput(item?.start_at),
    end_at: formatDateTimeInput(item?.end_at),
    be_there_at: formatDateTimeInput(item?.be_there_at),
    timezone: item?.timezone ?? tripTimezone ?? "",
    location_name: item?.location_name ?? "",
    address: item?.address ?? "",
    maps_url: item?.maps_url ?? "",
    origin_name: item?.origin_name ?? "",
    destination_name: item?.destination_name ?? "",
    origin_item_id: item?.origin_item ?? "",
    destination_item_id: item?.destination_item ?? "",
    provider_name: item?.provider_name ?? "",
    reference_code: item?.reference_code ?? "",
    cost_amount: item?.cost_amount ?? "",
    cost_currency: item?.cost_currency ?? "",
    payment_status: item?.payment_status ?? "unknown",
    status: item?.status ?? "planned",
    manual_order: item ? String(item.manual_order) : "",
  });
  const [timezoneInherited, setTimezoneInherited] = useState(Boolean(!item?.timezone && tripTimezone));
  const [locationPlace, setLocationPlace] = useState<EndpointPlaceDraft>(() => emptyEndpointDraft({
    placeId: item?.place ?? "",
    saveAsPlace: Boolean(item?.place),
    name: item?.location_name ?? "",
    address: item?.address ?? "",
    mapsUrl: item?.maps_url ?? "",
  }));
  const [originPlace, setOriginPlace] = useState<EndpointPlaceDraft>(() => emptyEndpointDraft({
    placeId: item?.origin_place ?? "",
    saveAsPlace: Boolean(item?.origin_place),
    name: item?.origin_name ?? "",
    mapsUrl: item?.maps_url ?? "",
  }));
  const [destinationPlace, setDestinationPlace] = useState<EndpointPlaceDraft>(() => emptyEndpointDraft({
    placeId: item?.destination_place ?? "",
    saveAsPlace: Boolean(item?.destination_place),
    name: item?.destination_name ?? "",
    mapsUrl: item?.maps_url ?? "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRouteLike = ROUTE_LIKE_TYPES.includes(values.type as TimelineItemType);

  useEffect(() => {
    setValues({
      type: item?.type ?? "flight",
      title: item?.title ?? "",
      description: item?.description ?? "",
      start_at: formatDateTimeInput(item?.start_at),
      end_at: formatDateTimeInput(item?.end_at),
      be_there_at: formatDateTimeInput(item?.be_there_at),
      timezone: item?.timezone ?? tripTimezone ?? "",
      location_name: item?.location_name ?? "",
      address: item?.address ?? "",
      maps_url: item?.maps_url ?? "",
      origin_name: item?.origin_name ?? "",
      destination_name: item?.destination_name ?? "",
      origin_item_id: item?.origin_item ?? "",
      destination_item_id: item?.destination_item ?? "",
      provider_name: item?.provider_name ?? "",
      reference_code: item?.reference_code ?? "",
      cost_amount: item?.cost_amount ?? "",
      cost_currency: item?.cost_currency ?? "",
      payment_status: item?.payment_status ?? "unknown",
      status: item?.status ?? "planned",
      manual_order: item ? String(item.manual_order) : "",
    });
    setTimezoneInherited(Boolean(!item?.timezone && tripTimezone));
    setLocationPlace(emptyEndpointDraft({ placeId: item?.place ?? "", saveAsPlace: Boolean(item?.place), name: item?.location_name ?? "", address: item?.address ?? "", mapsUrl: item?.maps_url ?? "" }));
    setOriginPlace(emptyEndpointDraft({ placeId: item?.origin_place ?? "", saveAsPlace: Boolean(item?.origin_place), name: item?.origin_name ?? "", mapsUrl: item?.maps_url ?? "" }));
    setDestinationPlace(emptyEndpointDraft({ placeId: item?.destination_place ?? "", saveAsPlace: Boolean(item?.destination_place), name: item?.destination_name ?? "", mapsUrl: item?.maps_url ?? "" }));
  }, [item, tripTimezone]);

  function updateField(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const category: TripPlaceCategory = values.type === "hotel" ? "hotel" : values.type === "restaurant" ? "restaurant" : values.type === "activity" ? "activity" : values.type === "flight" ? "airport" : ["train", "bus"].includes(values.type) ? "station" : "other";
      const payload: Record<string, unknown> = {
        type: values.type,
        title: values.title,
        description: values.description || null,
        start_at: parseDateTimeInput(values.start_at),
        end_at: parseDateTimeInput(values.end_at),
        be_there_at: parseDateTimeInput(values.be_there_at),
        timezone:
          values.timezone && !timezoneInherited
            ? values.timezone
            : null,
        location_name: values.location_name || null,
        address: values.address || null,
        maps_url: values.maps_url || null,
        origin_item: values.origin_item_id || null,
        destination_item: values.destination_item_id || null,
        origin_name: values.origin_name || null,
        destination_name: values.destination_name || null,
        provider_name: values.provider_name || null,
        reference_code: values.reference_code || null,
        cost_amount: values.cost_amount || null,
        cost_currency: values.cost_currency || null,
        payment_status: values.payment_status,
        status: values.status,
        location_ref: endpointReference(locationPlace, category),
        origin_ref: endpointReference(originPlace, category),
        destination_ref: endpointReference(destinationPlace, category),
      };

      if (values.manual_order.trim()) {
        payload.manual_order = Number(values.manual_order);
      }

      await onSubmit(payload);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to save this timeline item.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={embedded ? "trippy-embedded-form" : "surface-card form-card"} onSubmit={handleSubmit}>
      <div className="form-grid">
        <Field label="Type">
          <SelectInput
            ariaLabel="Type"
            options={orderedTimelineTypes.map((type) => {
              const Icon = timelineTypeIcons[type];
              return {
                value: type,
                label: timelineTypeLabels[type],
                icon: <Icon size={16} strokeWidth={1.85} />,
              };
            })}
            value={values.type}
            onValueChange={(value) => updateField("type", value)}
          />
        </Field>
        <Field label="Title">
          <TextInput required value={values.title} onChange={(event) => updateField("title", event.target.value)} />
        </Field>
        <Field label="Be there at">
          <DateTimeInput value={values.be_there_at} onChange={(value) => updateField("be_there_at", value)} />
        </Field>
        <Field label="Start at">
          <DateTimeInput value={values.start_at} onChange={(value) => updateField("start_at", value)} />
        </Field>
        <Field label="End at">
          <DateTimeInput value={values.end_at} onChange={(value) => updateField("end_at", value)} />
        </Field>
        {isRouteLike ? (
          <>
            {item?.trip ? <PlaceEndpointField label="From" onChange={(value) => { setOriginPlace(value); updateField("origin_name", value.localityName || value.name); }} tripId={item.trip} tripPlaces={tripPlaces} value={originPlace} /> : null}
            {item?.trip ? <PlaceEndpointField label="To" onChange={(value) => { setDestinationPlace(value); updateField("destination_name", value.localityName || value.name); }} tripId={item.trip} tripPlaces={tripPlaces} value={destinationPlace} /> : null}
          </>
        ) : null}
        {!isRouteLike && item?.trip ? <PlaceEndpointField label="Location" onChange={(value) => {
          setLocationPlace(value);
          setValues((current) => ({ ...current, location_name: value.name, address: value.address, maps_url: value.mapsUrl }));
        }} tripId={item.trip} tripPlaces={tripPlaces} value={locationPlace} /> : null}
        <Field label="Provider">
          <TextInput value={values.provider_name} onChange={(event) => updateField("provider_name", event.target.value)} />
        </Field>
        <Field label="Reference code">
          <TextInput value={values.reference_code} onChange={(event) => updateField("reference_code", event.target.value)} />
        </Field>
        <div className="field-pair-row field-full">
          <Field label="Cost amount">
            <TextInput value={values.cost_amount} onChange={(event) => updateField("cost_amount", event.target.value)} />
          </Field>
          <Field label="Cost currency">
            <TextInput value={values.cost_currency} onChange={(event) => updateField("cost_currency", event.target.value.toUpperCase())} />
          </Field>
        </div>
        <Field label="Payment status">
          <SelectInput
            ariaLabel="Payment status"
            options={(["unknown", "unpaid", "partial", "paid"] as const).map((status) => {
              const Icon = timelinePaymentStatusIcons[status];
              return {
                value: status,
                label: timelinePaymentStatusLabels[status],
                icon: <Icon size={16} strokeWidth={1.85} />,
              };
            })}
            value={values.payment_status}
            onValueChange={(value) => updateField("payment_status", value)}
          />
        </Field>
        <Field label="Status">
          <SelectInput
            ariaLabel="Status"
            options={(["planned", "booked", "completed", "cancelled"] as const).map((status) => {
              const Icon = timelineStatusIcons[status];
              return {
                value: status,
                label: timelineStatusLabels[status],
                icon: <Icon size={16} strokeWidth={1.85} />,
              };
            })}
            value={values.status}
            onValueChange={(value) => updateField("status", value)}
          />
        </Field>
        <details className="field-full plan-advanced-details">
          <summary>Advanced timing and details</summary>
          <div className="plan-advanced-grid">
            <TimezoneField
              value={values.timezone}
              onChange={(value) => {
                updateField("timezone", value || tripTimezone || "");
                setTimezoneInherited(!value && Boolean(tripTimezone));
              }}
              helpText={
                timezoneInherited && tripTimezone
                  ? `Inheriting the trip timezone. Use the item's local timezone if the ticket time is from elsewhere.`
                  : "Use the item's local timezone if the ticket time is from elsewhere."
              }
            />
            <Field label="Manual order">
              <TextInput
                type="number"
                value={values.manual_order}
                onChange={(event) => updateField("manual_order", event.target.value)}
                placeholder="Auto"
              />
            </Field>
          </div>
        </details>
        <Field fullWidth label="Description">
          <TextareaInput rows={4} value={values.description} onChange={(event) => updateField("description", event.target.value)} />
        </Field>
      </div>
      {error ? <FormMessage>{error}</FormMessage> : null}
      <div className="form-actions">
        <button className="button button-primary" disabled={submitting} type="submit">
          {submitting ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
