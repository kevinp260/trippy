"use client";

import { useEffect, useState } from "react";

import type { Trip } from "../../types";
import { FormMessage } from "../ui/form-message";
import { DateInput, Field, TextInput, TextareaInput } from "./field-controls";
import { TimezoneField } from "./timezone-field";

type TripPayload = {
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  main_location: string | null;
  timezone: string;
  currency: string;
};

export function TripForm({
  trip,
  submitLabel,
  embedded = false,
  onSubmit,
}: {
  trip?: Trip | null;
  submitLabel: string;
  embedded?: boolean;
  onSubmit: (payload: TripPayload) => Promise<void>;
}) {
  const [values, setValues] = useState({
    title: trip?.title ?? "",
    description: trip?.description ?? "",
    start_date: trip?.start_date ?? "",
    end_date: trip?.end_date ?? "",
    main_location: trip?.main_location ?? "",
    timezone: trip?.timezone ?? "Europe/Tirane",
    currency: trip?.currency ?? "EUR",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setValues({
      title: trip?.title ?? "",
      description: trip?.description ?? "",
      start_date: trip?.start_date ?? "",
      end_date: trip?.end_date ?? "",
      main_location: trip?.main_location ?? "",
      timezone: trip?.timezone ?? "Europe/Tirane",
      currency: trip?.currency ?? "EUR",
    });
  }, [trip]);

  function updateField(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        title: values.title,
        description: values.description || null,
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        main_location: values.main_location || null,
        timezone: values.timezone,
        currency: values.currency,
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save this trip.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={embedded ? "trippy-embedded-form" : "surface-card form-card"} onSubmit={handleSubmit}>
      <div className="form-grid">
        <Field label="Title">
          <TextInput required value={values.title} onChange={(event) => updateField("title", event.target.value)} />
        </Field>
        <Field label="Main location">
          <TextInput value={values.main_location} onChange={(event) => updateField("main_location", event.target.value)} />
        </Field>
        <Field label="Start date">
          <DateInput value={values.start_date} onChange={(value) => updateField("start_date", value)} />
        </Field>
        <Field label="End date">
          <DateInput value={values.end_date} onChange={(value) => updateField("end_date", value)} />
        </Field>
        <TimezoneField
          value={values.timezone}
          onChange={(value) => updateField("timezone", value)}
          helpText="Default timezone for this trip."
        />
        <Field label="Currency">
          <TextInput value={values.currency} onChange={(event) => updateField("currency", event.target.value.toUpperCase())} />
        </Field>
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
