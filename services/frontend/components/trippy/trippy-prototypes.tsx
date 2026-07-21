"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCircle2,
  CircleAlert,
  Clock3,
  CloudOff,
  ExternalLink,
  Grid2X2,
  ImageIcon,
  List,
  LocateFixed,
  Map,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Ticket,
  TrainFront,
  Upload,
  Video,
} from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import {
  currentTimeline,
  currentTripCards,
  mediaItems,
  prototypeTrips,
  savedLocations,
  tripDestinations,
} from "./trippy-fixtures";
import styles from "./trippy-prototypes.module.css";
import { GoogleTripMap } from "./maps/google-trip-map";
import { MapLibreGlobe } from "./maps/maplibre-globe";
import type { MapDestination } from "./maps/map-data";
import {
  TrippyBadge,
  TrippyButton,
  TrippyMapPanel,
  TrippyNextAction,
  TrippyPlacePicker,
  TrippyShell,
  TrippyTimeline,
} from "./trippy-ui";

type PreviewState = "ready" | "loading" | "empty" | "error" | "permission" | "provider";

const previewStates: { id: PreviewState; label: string }[] = [
  { id: "ready", label: "Ready" },
  { id: "loading", label: "Loading" },
  { id: "empty", label: "Empty" },
  { id: "error", label: "Error" },
  { id: "permission", label: "Restricted" },
  { id: "provider", label: "Provider off" },
];

const stateCopy: Record<Exclude<PreviewState, "ready" | "provider">, { title: string; copy: string }> = {
  loading: { title: "Loading this view", copy: "Trip details are being prepared." },
  empty: { title: "Nothing here yet", copy: "Add the first item when you are ready." },
  error: { title: "This view could not load", copy: "Your saved trip is unchanged. Try the request again." },
  permission: { title: "Access restricted", copy: "Only trip editors can change or view this content." },
};

function PreviewStateBar({ value, onChange }: { value: PreviewState; onChange: (value: PreviewState) => void }) {
  return (
    <div className={styles.stateBar}>
      <span>Preview state</span>
      <div aria-label="Preview state" className={styles.stateSegments} role="group">
        {previewStates.map((state) => (
          <button
            aria-pressed={value === state.id}
            className={value === state.id ? styles.stateSegmentActive : ""}
            key={state.id}
            onClick={() => onChange(state.id)}
            type="button"
          >
            {state.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProviderBanner({ noun }: { noun: string }) {
  return (
    <div className={styles.providerBanner} role="status">
      <CloudOff aria-hidden="true" size={19} />
      <div><strong>{noun} provider unavailable</strong><span>Saved details and external links remain available.</span></div>
      <TrippyBadge tone="warning">Offline</TrippyBadge>
    </div>
  );
}

function StateSurface({ state, noun }: { state: Exclude<PreviewState, "ready" | "provider">; noun: string }) {
  const Icon = state === "error" ? CircleAlert : state === "permission" ? ShieldAlert : state === "empty" ? Plus : Clock3;
  const copy = stateCopy[state];

  return (
    <section className={styles.stateSurface}>
      <span className={styles.stateIcon}><Icon aria-hidden="true" size={24} /></span>
      <h2>{state === "empty" ? `No ${noun} yet` : copy.title}</h2>
      <p>{copy.copy}</p>
      {state === "loading" ? (
        <div aria-label="Loading" className={styles.loadingRows}>
          <span /><span /><span />
        </div>
      ) : (
        <TrippyButton icon={state === "error" ? RotateCcw : state === "empty" ? Plus : ArrowRight} variant="secondary">
          {state === "error" ? "Try again" : state === "empty" ? `Add ${noun}` : "Back to trips"}
        </TrippyButton>
      )}
    </section>
  );
}

function PrototypeFrame({
  state,
  setState,
  noun,
  provider,
  children,
}: {
  state: PreviewState;
  setState: (value: PreviewState) => void;
  noun: string;
  provider: string;
  children: ReactNode;
}) {
  return (
    <>
      <PreviewStateBar onChange={setState} value={state} />
      {state === "provider" ? <ProviderBanner noun={provider} /> : null}
      {state !== "ready" && state !== "provider" ? <StateSurface noun={noun} state={state} /> : children}
    </>
  );
}

function PageHeading({
  title,
  eyebrow,
  copy,
  actions,
}: {
  title: string;
  eyebrow: string;
  copy: string;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.pageHeading}>
      <div>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {actions ? <div className={styles.headingActions}>{actions}</div> : null}
    </header>
  );
}

export function TrippyGlobeDashboard() {
  const [state, setState] = useState<PreviewState>("ready");
  const [selectedTrip, setSelectedTrip] = useState("spain-escape");
  const [selectedDestination, setSelectedDestination] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<"globe" | "trip">("globe");
  const trip = prototypeTrips.find((item) => item.id === selectedTrip) ?? prototypeTrips[0];

  const handleDestinationSelection = (destination: MapDestination) => {
    setSelectedTrip(destination.tripId);
    setSelectedDestination(destination.id);
  };

  const handleTripSelection = (tripId: string) => {
    setSelectedTrip(tripId);
    setSelectedDestination(null);
    setMapMode("globe");
  };

  return (
    <TrippyShell>
      <PageHeading
        actions={<TrippyButton icon={Plus}>New trip</TrippyButton>}
        copy="Four trips across Europe and Asia, organized around the places that matter."
        eyebrow="Dashboard"
        title="Your travel world"
      />
      <PrototypeFrame noun="trips" provider="Map" setState={setState} state={state}>
        <section className={styles.globeSection} id="globe">
          <div className={styles.globeStage}>
            {mapMode === "globe" ? (
              <MapLibreGlobe
                forceFallback={state === "provider"}
                key={state === "provider" ? "globe-fallback" : "globe-live"}
                onSelectDestination={handleDestinationSelection}
                selectedDestinationId={selectedDestination}
                selectedTripId={selectedTrip}
              />
            ) : (
              <GoogleTripMap
                forceFallback={state === "provider"}
                key={state === "provider" ? "google-fallback" : "google-live"}
                onBack={() => setMapMode("globe")}
                tripId={selectedTrip}
              />
            )}
            {mapMode === "globe" ? (
              <article className={styles.globeSelection}>
                <div className={styles.selectionTop}><TrippyBadge tone={trip.status === "Current" ? "info" : "neutral"}>{trip.status}</TrippyBadge><span>{trip.dates}</span></div>
                <h2>{trip.title}</h2>
                <p>{trip.location}</p>
                <div className={styles.globeSelectionActions}>
                  <button className={styles.textLink} onClick={() => setMapMode("trip")} type="button">
                    Explore trip map <Map aria-hidden="true" size={16} />
                  </button>
                  <Link className={styles.textLink} href={trip.id === "spain-escape" ? "/trips/spain-escape" : "/globe"}>
                    Open trip <ArrowRight aria-hidden="true" size={16} />
                  </Link>
                </div>
              </article>
            ) : null}
          </div>
          <div className={styles.statsStrip}>
            <div><strong>4</strong><span>Trips</span></div>
            <div><strong>36</strong><span>Saved places</span></div>
            <div><strong>170</strong><span>Memories</span></div>
            <div><strong>6</strong><span>Countries</span></div>
          </div>
        </section>

        <section className={styles.contentSection}>
          <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Trip library</span><h2>Choose a journey</h2></div><span>{prototypeTrips.length} total</span></div>
          <div className={styles.tripList}>
            {prototypeTrips.map((item) => (
              <button
                aria-pressed={selectedTrip === item.id}
                className={`${styles.tripRow} ${selectedTrip === item.id ? styles.tripRowActive : ""}`}
                key={item.id}
                onClick={() => handleTripSelection(item.id)}
                type="button"
              >
                <span className={styles.tripIcon}><MapPin aria-hidden="true" size={18} /></span>
                <span className={styles.tripRowCopy}><strong>{item.title}</strong><span>{item.location}</span></span>
                <span className={styles.tripRowMeta}><strong>{item.dates}</strong><span>{item.places} places · {item.memories} memories</span></span>
                <ArrowRight aria-hidden="true" size={18} />
              </button>
            ))}
          </div>
        </section>
      </PrototypeFrame>
    </TrippyShell>
  );
}

export function TrippyTripDetail() {
  const [state, setState] = useState<PreviewState>("ready");

  return (
    <TrippyShell>
      <PageHeading
        actions={<><TrippyBadge tone="success">Confirmed</TrippyBadge><TrippyButton icon={Map} variant="secondary">View map</TrippyButton><TrippyButton icon={Pencil}>Edit trip</TrippyButton></>}
        copy="Madrid · Valencia · Barcelona"
        eyebrow="2–10 May 2026"
        title="Spain Escape"
      />
      <PrototypeFrame noun="timeline items" provider="Places" setState={setState} state={state}>
        <div className={styles.destinationStrip}>
          {tripDestinations.map((destination, index) => (
            <button className={`${styles.destinationStop} ${destination.active ? styles.destinationStopActive : ""}`} key={destination.city} type="button">
              <span>{index + 1}</span>
              <span><strong>{destination.city}</strong><small>{destination.dates} · {destination.nights}</small></span>
            </button>
          ))}
        </div>

        <section className={styles.tripWorkspace}>
          <div className={styles.tripMain}>
            <TrippyTimeline />
            <TrippyMapPanel />
          </div>
          <aside className={styles.tripAside}>
            <TrippyPlacePicker />
            <div className={styles.fallbackPanel}>
              <div><span className={styles.eyebrow}>Place fallback</span><h3>Can&apos;t find the place?</h3></div>
              <button type="button"><ExternalLink aria-hidden="true" size={17} /><span><strong>Paste a Maps link</strong><small>Use a shared place URL</small></span></button>
              <button type="button"><LocateFixed aria-hidden="true" size={17} /><span><strong>Drop a pin</strong><small>Choose coordinates directly</small></span></button>
              <button type="button"><Pencil aria-hidden="true" size={17} /><span><strong>Custom place</strong><small>Save a name and address</small></span></button>
            </div>
          </aside>
        </section>
      </PrototypeFrame>
    </TrippyShell>
  );
}

export function TrippyMemories() {
  const [state, setState] = useState<PreviewState>("ready");
  const [selectedLocation, setSelectedLocation] = useState("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const filteredMedia = useMemo(() => {
    if (selectedLocation === "all") return mediaItems;
    const location = savedLocations.find((item) => item.id === selectedLocation);
    return mediaItems.filter((item) => item.location === location?.name);
  }, [selectedLocation]);

  return (
    <TrippyShell>
      <PageHeading
        actions={<TrippyButton icon={Sparkles}>Create recap</TrippyButton>}
        copy="24 photos and videos saved across Madrid, Valencia, and Barcelona."
        eyebrow="Spain Escape"
        title="Memories"
      />
      <PrototypeFrame noun="memories" provider="Media" setState={setState} state={state}>
        <section className={styles.memoryWorkspace}>
          <aside className={styles.locationRail}>
            <div className={styles.locationRailHeading}><span className={styles.eyebrow}>Locations</span><TrippyBadge>{savedLocations.length}</TrippyBadge></div>
            <button className={selectedLocation === "all" ? styles.locationActive : ""} onClick={() => setSelectedLocation("all")} type="button">
              <span className={styles.locationThumb}><ImageIcon aria-hidden="true" size={18} /></span>
              <span><strong>All memories</strong><small>{mediaItems.length} items</small></span>
            </button>
            {savedLocations.map((location) => (
              <button className={selectedLocation === location.id ? styles.locationActive : ""} key={location.id} onClick={() => setSelectedLocation(location.id)} type="button">
                <span className={`${styles.locationThumb} ${styles[location.crop]}`} />
                <span><strong>{location.name}</strong><small>{location.city} · {location.date}</small></span>
              </button>
            ))}
            <button type="button">
              <span className={styles.locationThumb}><Search aria-hidden="true" size={18} /></span>
              <span><strong>Choose another place</strong><small>Search trip locations</small></span>
            </button>
          </aside>

          <div className={styles.memoryMain}>
            <div className={styles.captureActions}>
              <button type="button"><span><Camera aria-hidden="true" size={20} /></span><strong>Take photo</strong><small>Attach current location</small><ArrowRight aria-hidden="true" size={17} /></button>
              <button type="button"><span><Upload aria-hidden="true" size={20} /></span><strong>Upload media</strong><small>Photos and videos</small><ArrowRight aria-hidden="true" size={17} /></button>
            </div>
            <div className={styles.galleryToolbar}>
              <div><h2>{selectedLocation === "all" ? "All memories" : savedLocations.find((item) => item.id === selectedLocation)?.name}</h2><span>{filteredMedia.length} items</span></div>
              <div aria-label="Gallery view" className={styles.viewSwitch} role="group">
                <button aria-label="Grid view" aria-pressed={view === "grid"} className={view === "grid" ? styles.viewActive : ""} onClick={() => setView("grid")} type="button"><Grid2X2 aria-hidden="true" size={17} /></button>
                <button aria-label="List view" aria-pressed={view === "list"} className={view === "list" ? styles.viewActive : ""} onClick={() => setView("list")} type="button"><List aria-hidden="true" size={18} /></button>
              </div>
            </div>
            {filteredMedia.length ? (
              <div className={`${styles.gallery} ${view === "list" ? styles.galleryList : ""}`}>
                {filteredMedia.map((item) => (
                  <article className={styles.memoryCard} key={item.id}>
                    <div className={`${styles.memoryImage} ${styles[item.crop]}`}>
                      {item.type === "Video" ? <span className={styles.mediaPill}><Video aria-hidden="true" size={13} />{item.duration}</span> : null}
                      {item.type === "Processing" ? <span className={styles.processingPill}><Clock3 aria-hidden="true" size={13} />Processing</span> : null}
                    </div>
                    <div className={styles.memoryCopy}><strong>{item.title}</strong><span><MapPin aria-hidden="true" size={13} />{item.location} · {item.date}</span></div>
                  </article>
                ))}
              </div>
            ) : <StateSurface noun="memories for this place" state="empty" />}
          </div>
        </section>
      </PrototypeFrame>
    </TrippyShell>
  );
}

export function TrippyToday() {
  const [state, setState] = useState<PreviewState>("ready");

  return (
    <TrippyShell>
      <PageHeading
        actions={<><TrippyBadge tone="success">18°C · Clear</TrippyBadge><TrippyButton icon={Plus} variant="secondary">Quick note</TrippyButton></>}
        copy="Monday, 4 May · Europe/Madrid"
        eyebrow="Spain Escape · Day 3"
        title="Today in Madrid"
      />
      <PrototypeFrame noun="plans for today" provider="Map" setState={setState} state={state}>
        <section className={styles.todayLead}>
          <TrippyNextAction />
          <TrippyMapPanel />
        </section>

        <section className={styles.currentCards}>
          {currentTripCards.map((card, index) => {
            const Icon = index === 0 ? MapPin : index === 1 ? TrainFront : Clock3;
            return (
              <article key={card.title}>
                <span className={styles.currentIcon}><Icon aria-hidden="true" size={19} /></span>
                <span className={styles.eyebrow}>{card.label}</span>
                <h2>{card.title}</h2>
                <p>{card.detail}</p>
                <button type="button">{card.action}<ArrowRight aria-hidden="true" size={15} /></button>
              </article>
            );
          })}
        </section>

        <section className={styles.todayGrid}>
          <div className={styles.dayTimeline}>
            <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Local time</span><h2>Day timeline</h2></div><TrippyBadge tone="info">Madrid</TrippyBadge></div>
            {currentTimeline.map((item, index) => (
              <div className={`${styles.dayRow} ${item.status === "Now" ? styles.dayRowNow : ""}`} key={item.time}>
                <time>{item.time}</time>
                <span className={styles.dayDot}>{item.status === "Done" ? <CheckCircle2 aria-hidden="true" size={16} /> : null}</span>
                <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                <TrippyBadge tone={item.status === "Now" ? "success" : item.status === "Next" ? "warning" : "neutral"}>{item.status}</TrippyBadge>
              </div>
            ))}
          </div>

          <aside className={styles.reminders}>
            <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>Keep in view</span><h2>Reminders</h2></div></div>
            <article><span className={styles.reminderIcon}><CircleAlert aria-hidden="true" size={19} /></span><div><strong>Platform check</strong><p>AVE 02130 platform is usually posted 20 minutes before departure.</p></div><TrippyBadge tone="warning">Later</TrippyBadge></article>
            <article><span className={styles.reminderIcon}><Ticket aria-hidden="true" size={19} /></span><div><strong>Concert ticket</strong><p>Ticket and venue map are saved for offline access.</p></div><TrippyBadge tone="success">Ready</TrippyBadge></article>
            <article><span className={styles.reminderIcon}><Clock3 aria-hidden="true" size={19} /></span><div><strong>Travel buffer</strong><p>20 minutes was set manually. Live traffic is not included.</p></div><TrippyBadge>User-set</TrippyBadge></article>
          </aside>
        </section>
      </PrototypeFrame>
    </TrippyShell>
  );
}
