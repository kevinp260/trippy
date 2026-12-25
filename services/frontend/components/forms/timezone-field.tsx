"use client";

import { useCallback, useMemo } from "react";

import { formatTimezoneLabel, getCurrentTimezone, getSupportedTimezones } from "../../lib/timezones";
import { Field, SearchSelect } from "../kit";

export function TimezoneField({ value, onChange, helpText, placeholder = "Select timezone" }: {
  value: string;
  onChange: (value: string) => void;
  helpText?: string;
  placeholder?: string;
}) {
  const currentTimezone = useMemo(() => getCurrentTimezone(), []);
  const timezones = useMemo(
    () => getSupportedTimezones().map((timezone) => ({ value: timezone, label: formatTimezoneLabel(timezone) })),
    [],
  );
  const search = useCallback((query: string) => {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return timezones;
    return timezones.filter(({ value: id, label }) => id.toLowerCase().includes(wanted) || label.toLowerCase().includes(wanted));
  }, [timezones]);

  const here = currentTimezone ? `You are in ${formatTimezoneLabel(currentTimezone)}.` : null;

  return (
    <Field group helpText={[helpText, here].filter(Boolean).join(" ") || undefined} label="Timezone">
      <SearchSelect
        clearLabel="Clear timezone"
        emptyText="No timezone matches."
        onValueChange={onChange}
        placeholder={placeholder}
        search={search}
        searchLabel="Search timezones"
        value={value}
        valueLabel={value ? timezones.find((timezone) => timezone.value === value)?.label : null}
      />
    </Field>
  );
}
