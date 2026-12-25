"use client";

import { useState, type FormEvent } from "react";

import type { Trip } from "../../types";
import { Button, DateInput, Disclosure, Field, FieldGrid, FormMessage, Sheet, TextareaInput, TextInput, useToast } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "../trippy/common";
import { TimezoneField } from "./timezone-field";

/** A trip's name and dates, with the rest of what it was given behind one line. */
export function TripFormSheet({ trip, onBack, onClose, onSaved }: { trip: Trip; onBack: () => void; onClose: () => void; onSaved: () => void }) {
  const { authorizedRequest } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({
    title: trip.title,
    start_date: trip.start_date ?? "",
    end_date: trip.end_date ?? "",
    main_location: trip.main_location ?? "",
    timezone: trip.timezone,
    currency: trip.currency,
    description: trip.description ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof values>) => setValues((current) => ({ ...current, ...patch }));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (values.start_date && values.end_date && values.end_date < values.start_date) {
      setError("The trip ends before it starts.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await authorizedRequest<Trip>(`/trips/${trip.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          ...values,
          title: values.title.trim(),
          start_date: values.start_date || null,
          end_date: values.end_date || null,
          main_location: values.main_location.trim() || null,
          description: values.description.trim() || null,
        }),
      });
      toast("Saved");
      onSaved();
      onClose();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save this trip."));
      setSaving(false);
    }
  }

  return (
    <Sheet
      footer={<Button disabled={saving || !values.title.trim()} type="submit" wide>{saving ? "Saving" : "Save"}</Button>}
      locked
      onBack={onBack}
      onClose={onClose}
      onSubmit={save}
      title="Name and dates"
    >
      <Field label="Name">
        <TextInput maxLength={255} onChange={(event) => set({ title: event.target.value })} required value={values.title} />
      </Field>
      <FieldGrid>
        <Field group label="From">
          <DateInput onChange={(value) => set({ start_date: value, ...(value && values.end_date && values.end_date < value ? { end_date: value } : {}) })} value={values.start_date} />
        </Field>
        <Field group label="To">
          <DateInput near={values.start_date || undefined} onChange={(value) => set({ end_date: value })} value={values.end_date} />
        </Field>
      </FieldGrid>
      <Disclosure title="Time zone, currency and notes">
        <TimezoneField helpText="New things on the plan start in this one." onChange={(value) => set({ timezone: value })} value={values.timezone} />
        <Field label="Currency">
          <TextInput autoCapitalize="characters" maxLength={3} onChange={(event) => set({ currency: event.target.value.toUpperCase() })} value={values.currency} />
        </Field>
        <Field helpText="Shown until the trip has places on the globe." label="Main place">
          <TextInput onChange={(event) => set({ main_location: event.target.value })} value={values.main_location} />
        </Field>
        <Field label="Notes">
          <TextareaInput onChange={(event) => set({ description: event.target.value })} rows={4} value={values.description} />
        </Field>
      </Disclosure>
      {error ? <FormMessage>{error}</FormMessage> : null}
    </Sheet>
  );
}
