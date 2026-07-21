"use client";

import { ScanSearch } from "lucide-react";
import { useId, useState } from "react";

import type { MapsUrlVerification } from "../../types";
import { useAuth } from "../layout/auth-provider";
import { TextInput } from "./field-controls";

export function MapsUrlField({
  tripId,
  value,
  onChange,
  onResolved,
}: {
  tripId?: string;
  value: string;
  onChange: (value: string) => void;
  onResolved?: (result: MapsUrlVerification) => void;
}) {
  const id = useId();
  const { authorizedRequest } = useAuth();
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<MapsUrlVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function verify() {
    if (!tripId || !value) return;
    setVerifying(true);
    setError(null);
    try {
      const response = await authorizedRequest<MapsUrlVerification>(`/trips/${tripId}/places/verify-url/`, {
        method: "POST",
        body: JSON.stringify({ maps_url: value }),
      });
      setResult(response);
      onResolved?.(response);
    } catch (verifyError) {
      setResult(null);
      setError(verifyError instanceof Error ? verifyError.message : "Unable to verify this Maps URL.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="field map-url-field">
      <label className="field-label" htmlFor={id}>Maps URL</label>
      <div className="map-url-input-row">
        <TextInput
          id={id}
          onChange={(event) => {
            onChange(event.target.value);
            setResult(null);
            setError(null);
          }}
          placeholder="https://maps.google.com/..."
          type="url"
          value={value}
        />
        <button
          className="button button-secondary"
          disabled={!tripId || !value || verifying}
          onClick={() => void verify()}
          type="button"
        >
          <ScanSearch size={16} />
          {verifying ? "Checking" : "Verify"}
        </button>
      </div>
      {result ? (
        <small className={result.status === "coordinates" ? "map-url-result is-success" : "map-url-result"}>
          {result.message}
        </small>
      ) : null}
      {error ? <small className="map-url-result is-error">{error}</small> : null}
    </div>
  );
}
