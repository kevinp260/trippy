"use client";

import { Camera, Check, Image as ImageIcon, List, MapPin, Navigation, Pencil, Phone, Plus, Search, Ticket, Trash2, Users } from "lucide-react";
import { useState } from "react";

import {
  ActionGrid, ActionTile, Answers, Avatar, Badge, Band, BandDays, BandTail, BookingStatus, Button, ButtonRow, CheckField, CheckLine, Chips, ConfirmDialog, CopyReference, Count,
  DateInput, DateTimeInput, DayStrip, Disclosure, Fact, Facts, Field, FieldGrid, FormMessage, IconButton, KindGrid, Legs, Line, Lines, LoadingBar, Menu, Meter, Mosaic,
  MissingHint, Note, Notice, Pass, PaymentStatus, People, PictureLine, PlaceTile, PlanAdd, PlanDay, PlanGap, PlanList, PlanNight, PlanNow, PlanRow, QuickFill,
  PasswordInput, SearchInput, Section, Segmented, SelectInput, Sheet, Skeleton, SkeletonBand, SkeletonChips, SkeletonList, SkeletonMosaic, StatePanel, Stat, Stats, Switch, TextareaInput, TextInput, Thumb, MapThumb, TypeTile, useToast,
} from "./index";
import styles from "./catalog.module.css";

const COLOURS = [
  "bg", "fill", "fill-strong", "line", "text", "muted", "primary", "primary-strong", "primary-soft", "deep", "way", "way-soft", "danger", "danger-soft",
  "success", "success-soft",
];
const TYPES = ["flight", "transport", "hotel", "event", "restaurant", "custom"] as const;

/** Every part of the kit, on the ground the device is set to. */
function Panel() {
  const toast = useToast();
  const [kind, setKind] = useState("flight");
  const [view, setView] = useState("grid");
  const [place, setPlace] = useState("all");
  const [day, setDay] = useState("fri");
  const [traffic, setTraffic] = useState(true);
  const [packed, setPacked] = useState(false);
  const [role, setRole] = useState("viewer");
  const [date, setDate] = useState("2026-12-25");
  const [moment, setMoment] = useState("2026-12-25T13:30");
  const [open, setOpen] = useState<"sheet" | "confirm" | null>(null);

  return (
    <div className={styles.panel} >

      <Section title="Colour">
        <div className={styles.swatches}>
          {COLOURS.map((name) => <span key={name}><i style={{ background: `var(--trippy-${name})` }} />{name}</span>)}
        </div>
      </Section>

      <Section title="Buttons">
        <ButtonRow>
          <Button icon={Plus}>Add</Button>
          <Button icon={Pencil} variant="secondary">Edit</Button>
          <Button variant="quiet">See all</Button>
          <Button icon={Trash2} variant="danger">Delete</Button>
          <Button disabled>Saving</Button>
        </ButtonRow>
        <ButtonRow>
          <IconButton icon={Navigation} label="Directions" />
          <IconButton icon={Search} label="Search" tone="ghost" />
          <IconButton icon={Trash2} label="Delete" tone="danger" />
          <Menu actions={[{ id: "edit", label: "Edit", icon: Pencil }, { id: "delete", label: "Delete", icon: Trash2, danger: true }]} />
        </ButtonRow>
        <Button onClick={() => toast("Saved", { label: "Undo", onPress: () => undefined })} variant="secondary" wide>Show a toast</Button>
      </Section>

      <Section title="Badges and cues">
        <ButtonRow>
          <Badge>Past</Badge><Badge tone="info">Upcoming</Badge><Badge tone="now">Now</Badge><Badge icon={Check} tone="success">Paid</Badge>
          <Badge tone="danger">Unpaid</Badge><Badge hint>No ticket</Badge><Count>3</Count>
        </ButtonRow>
        <ButtonRow>
          <BookingStatus status="booked" /><BookingStatus status="planned" /><BookingStatus status="cancelled" />
          <PaymentStatus status="paid" /><PaymentStatus status="partial" /><PaymentStatus status="unpaid" />
          <MissingHint what="time" /><MissingHint what="ticket" />
        </ButtonRow>
        <ButtonRow>
          {TYPES.map((type) => <TypeTile key={type} type={type} />)}
          <TypeTile state="past" type="flight" /><TypeTile state="now" type="restaurant" /><TypeTile state="idea" type="event" />
          <PlaceTile category="restaurant" /><Thumb />
          <MapThumb places={[{ longitude: 20.49, latitude: 38.18 }, { longitude: 20.75, latitude: 38.96 }]} />
          <MapThumb here places={[{ longitude: -3.7, latitude: 40.42 }, { longitude: 2.17, latitude: 41.39 }]} />
        </ButtonRow>
        <ButtonRow><Avatar name="Arben Leka" /><Avatar name="Dea Leka" size="small" tint={1} /><People names={["Arben Leka", "Dea Leka", "Mira Hoxha"]} /></ButtonRow>
      </Section>

      <Section title="The plan">
        <Band actions={<People names={["Arben Leka", "Dea Leka"]} />} note="Day 4 of 8, Madrid" title="Christmas in Spain" />
        <BandDays>
          <DayStrip
            days={[
              { key: "thu", weekday: "Thu", day: 24, label: "Thursday 24 December", city: "Madrid" },
              { key: "fri", weekday: "Fri", day: 25, label: "Friday 25 December", city: "Madrid", today: true },
              { key: "sat", weekday: "Sat", day: 26, label: "Saturday 26 December", city: "Barcelona" },
            ]}
            onChange={setDay}
            value={day}
          />
        </BandDays>
        <BandTail>
          <Pass label="Next up: Lunch at Casa Lucio" place="Cava Baja 35, Madrid" time="13:30" title="Lunch at Casa Lucio" when="Next, in 40 min">
            <ButtonRow><Button icon={Navigation}>Directions</Button><Button icon={Ticket} variant="secondary">Ticket</Button></ButtonRow>
          </Pass>
        </BandTail>
        <PlanDay note="2 plans" title="Friday 25 December">
          <PlanList>
            <PlanRow href="#" meta="Prado, main entrance" state="past" tile={<TypeTile state="past" type="event" />} time="10:00" title="Prado Museum" />
            <PlanNow label="12:50" />
            <PlanGap kind="tight">20 min to get there</PlanGap>
            <PlanRow
              href="#"
              meta="Cava Baja 35"
              state="next"
              tile={<TypeTile state="now" type="restaurant" />}
              time="13:30"
              title="Lunch at Casa Lucio"
              trailing={<IconButton icon={Navigation} label="Directions" />}
            />
            <PlanAdd href="#" icon={Plus}>Free from 15:00</PlanAdd>
            <PlanNight>Hotel Urban</PlanNight>
          </PlanList>
        </PlanDay>
        <Legs from={{ label: "MAD", time: "09:15", detail: "Terminal 4" }} note="1h 20m" to={{ label: "BCN", time: "10:35", detail: "Terminal 1" }} />
      </Section>

      <Section actions={<Button variant="quiet">See all</Button>} note="2 of 5" title="Rows">
        <Lines>
          <Line icon={MapPin} meta="Goes deeper into Trippy" title="Places" to="#" />
          <Line href="https://example.com" icon={Phone} meta="Leaves Trippy" title="Call the hotel" />
          <Line leading={<Avatar name="Dea Leka" />} meta="Can edit" title="Dea Leka" trailing={<Badge>Editor</Badge>} />
        </Lines>
        <PictureLine href="#" meta="3 to 17 Apr 2027, Tokyo, Kyoto" note="99 days" picture={<Thumb />} title="Japan in spring" />
        <CheckLine checked={packed} onChange={() => setPacked(!packed)}>Passports</CheckLine>
        <Facts><Fact label="Seat" value="14C" /><Fact label="Gate" value="" /></Facts>
        <CopyReference value="4KJ2P1" />
        <Disclosure summary="Cost, notes" title="More details"><Note>Folded away until asked for.</Note></Disclosure>
        <ActionGrid>
          <ActionTile icon={Navigation} primary>Directions</ActionTile><ActionTile icon={Ticket}>Ticket</ActionTile><ActionTile icon={Phone}>Call</ActionTile>
        </ActionGrid>
        <Notice icon={Camera}>Two photos are waiting for a connection.</Notice>
        <Stats><Stat label="Trips" value={8} /><Stat label="Places" value={11} /><Stat label="Memories" value={424} /></Stats>
        <Meter label="Storage used" note="3.1 GB left" pending={0.4} title="1.9 GB of 5 GB" total={5} used={1.9} />
        <StatePanel action={<Button icon={Plus}>Add photos</Button>} icon={ImageIcon} title="No memories yet">They are sorted by day for you.</StatePanel>
      </Section>

      <Section title="Choices">
        <Segmented
          label="View"
          onChange={setView}
          options={[{ value: "grid", label: "Grid", icon: ImageIcon }, { value: "list", label: "List", icon: List }]}
          value={view}
        />
        <Chips label="Places" onChange={setPlace} options={[{ value: "all", label: "All", note: 12 }, { value: "prado", label: "Prado", note: 4 }]} value={place} />
        <KindGrid
          label="What are you adding?"
          onChoose={setKind}
          options={TYPES.slice(0, 4).map((type) => ({ value: type, label: type[0].toUpperCase() + type.slice(1), tile: <TypeTile type={type} /> }))}
          value={kind}
        />
        <Answers options={[{ key: "yes", label: "Yes, add it", onPress: () => undefined }, { key: "no", label: "Not now", onPress: () => undefined }]} />
        <Lines><Line icon={Users} title="Show traffic" trailing={<Switch checked={traffic} label="Show traffic" onChange={setTraffic} />} /></Lines>
      </Section>

      <Section title="Fields">
        <FieldGrid>
          <Field label="Name"><TextInput defaultValue="Lunch at Casa Lucio" /></Field>
          <Field helpText="At least 8 characters, and not only numbers." label="Password"><PasswordInput defaultValue="hello there" /></Field>
          <Field helpText="They can change it later." label="They can">
            <SelectInput
              onValueChange={setRole}
              options={[{ value: "viewer", label: "Look" }, { value: "editor", label: "Edit" }]}
              value={role}
            />
          </Field>
          <Field group label="Day"><DateInput onChange={setDate} value={date} /></Field>
          <Field group label="Starts"><DateTimeInput onChange={setMoment} value={moment} /></Field>
          <Field fullWidth label="Find a place"><SearchInput aria-label="Find a place" placeholder="Name or address" /></Field>
          <Field fullWidth label="Notes"><TextareaInput placeholder="Anything to remember" /></Field>
        </FieldGrid>
        <QuickFill label="Be there" options={[{ key: "30", label: "30 min before", onPress: () => undefined }, { key: "60", label: "1 h before", onPress: () => undefined }]} />
        <CheckField helpText="Only people on this trip." label="Share my notes" />
        <FormMessage>Add a name first.</FormMessage>
        <FormMessage tone="success">Saved.</FormMessage>
      </Section>

      <Section title="On its way">
        <LoadingBar label="Something whose size is not known" />
        <LoadingBar label="Something that says how far it is" value={0.4} />
        <Mosaic
          items={[
            { id: "coming", label: "A photo on its way", src: "/api/nothing-yet" },
            { id: "processing", label: "A photo being prepared", children: "Getting ready" },
          ]}
        />
        <Mosaic
          even
          items={[
            { id: "picked", label: "The one picked", chosen: true, onOpen: () => toast("Picked") },
            { id: "other", label: "Another one", chosen: false, onOpen: () => toast("Picked") },
            { id: "third", label: "A third", chosen: false, onOpen: () => toast("Picked") },
          ]}
        />
        <SkeletonBand />
        <SkeletonChips />
        <SkeletonList groups={1} rows={2} />
        <SkeletonMosaic days={1} />
        <Skeleton width="60%" />
      </Section>

      <Section title="Sheets">
        <ButtonRow>
          <Button onClick={() => setOpen("sheet")} variant="secondary">Open a sheet</Button>
          <Button onClick={() => setOpen("confirm")} variant="secondary">Ask first</Button>
        </ButtonRow>
        <Note>They open in the page&apos;s own theme, not this panel&apos;s.</Note>
      </Section>

      {open === "sheet" ? (
        <Sheet footer={<Button onClick={() => setOpen(null)} wide>Save</Button>} onClose={() => setOpen(null)} title="Edit details">
          <Field label="Title"><TextInput defaultValue="Christmas in Spain" /></Field>
          <Field group label="Day"><DateInput onChange={setDate} value={date} /></Field>
        </Sheet>
      ) : null}
      {open === "confirm" ? (
        <ConfirmDialog
          body="It goes for everyone on the trip. This cannot be undone."
          confirmLabel="Delete lunch"
          onCancel={() => setOpen(null)}
          onConfirm={() => setOpen(null)}
          title="Delete lunch?"
        />
      ) : null}
    </div>
  );
}


export function DesignSystemView() {
  return (
    <main className={styles.page}>
      <h1>Trippy&apos;s parts</h1>
      <p>Everything a screen is built from. When to use what is in docs/DESIGN.md.</p>
      <Panel />
    </main>
  );
}
