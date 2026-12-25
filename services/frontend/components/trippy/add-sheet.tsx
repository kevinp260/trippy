"use client";

import { ImageIcon, Luggage } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { QUICK_ADD_TEMPLATES } from "../../lib/quick-add-templates";
import type { GlobeResponse, GlobeTrip } from "../../types";
import { KindGrid, Line, Lines, Sheet, TypeTile } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { chooseCurrentTrip } from "./data";

/** Adding, from anywhere: a plan of some kind, photos, or a trip. */
export function AddSheet({ tripId, date, onClose }: { tripId?: string; date?: string | null; onClose: () => void }) {
  const router = useRouter();
  const { authorizedRequest } = useAuth();
  const [trip, setTrip] = useState<GlobeTrip | null>(null);

  useEffect(() => {
    let cancelled = false;
    void authorizedRequest<GlobeResponse>("/trips/globe/")
      .then(({ trips }) => {
        if (cancelled) return;
        const editable = trips.filter((entry) => entry.access_role !== "reader");
        setTrip(editable.find((entry) => entry.id === tripId) ?? chooseCurrentTrip(editable));
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [authorizedRequest, tripId]);

  const go = (href: string) => {
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(href);
  };

  return (
    <Sheet onClose={onClose} title="Add">
      {trip ? (
        <>
          <p>To {trip.title}</p>
          <KindGrid
            label="What are you adding?"
            onChoose={(kind) => go(`/trips/${trip.id}/timeline/new?template=${kind}${date ? `&date=${date}` : ""}`)}
            options={QUICK_ADD_TEMPLATES.map(({ value, label }) => ({ value, label, tile: <TypeTile type={value === "scratch" ? "custom" : value} /> }))}
          />
        </>
      ) : null}
      <Lines>
        {trip ? <Line icon={ImageIcon} meta="They file themselves by day" title="Photos" to={`/trips/${trip.id}/memories`} /> : null}
        <Line icon={Luggage} meta="Where and when is enough" title="New trip" to="/trips/new" />
      </Lines>
    </Sheet>
  );
}
