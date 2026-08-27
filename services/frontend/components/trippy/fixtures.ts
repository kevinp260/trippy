export const prototypeTrips = [
  {
    id: "spain-escape",
    title: "Spain Escape",
    location: "Madrid · Valencia · Barcelona",
    dates: "2–10 May 2026",
    status: "Current",
    items: 12,
    places: 7,
    memories: 24,
  },
  {
    id: "iceland-road-trip",
    title: "Iceland Road Trip",
    location: "Reykjavik · Vik · Hofn",
    dates: "14–22 August 2026",
    status: "Upcoming",
    items: 8,
    places: 11,
    memories: 0,
  },
  {
    id: "lisbon-weekend",
    title: "Lisbon Weekend",
    location: "Lisbon",
    dates: "Open plan",
    status: "Draft",
    items: 0,
    places: 2,
    memories: 0,
  },
  {
    id: "japan-spring",
    title: "Japan Spring",
    location: "Tokyo · Kyoto · Osaka",
    dates: "18–30 March 2025",
    status: "Completed",
    items: 18,
    places: 16,
    memories: 146,
  },
] as const;

export const globeDestinations = [
  { name: "Madrid", left: 47, top: 66, trip: "spain-escape" },
  { name: "Valencia", left: 54, top: 64, trip: "spain-escape" },
  { name: "Barcelona", left: 58, top: 55, trip: "spain-escape" },
  { name: "Reykjavik", left: 34, top: 30, trip: "iceland-road-trip" },
  { name: "Lisbon", left: 42, top: 67, trip: "lisbon-weekend" },
] as const;

export const tripDestinations = [
  { city: "Madrid", dates: "2–4 May", nights: "2 nights", active: true },
  { city: "Valencia", dates: "4–7 May", nights: "3 nights", active: false },
  { city: "Barcelona", dates: "7–10 May", nights: "3 nights", active: false },
] as const;

export const savedLocations = [
  { id: "plaza-mayor", name: "Plaza Mayor", city: "Madrid", date: "4 May", crop: "top-left" },
  { id: "mercado", name: "Mercado de San Miguel", city: "Madrid", date: "4 May", crop: "top-right" },
  { id: "retiro", name: "Retiro Park", city: "Madrid", date: "5 May", crop: "bottom-left" },
  { id: "sagrada", name: "Sagrada Familia", city: "Barcelona", date: "8 May", crop: "bottom-right" },
] as const;

export const mediaItems = [
  { id: "m1", title: "Morning in Plaza Mayor", location: "Plaza Mayor", date: "4 May", type: "Photo", crop: "top-left" },
  { id: "m2", title: "Market walk", location: "Mercado de San Miguel", date: "4 May", type: "Video", duration: "0:18", crop: "top-right" },
  { id: "m3", title: "Retiro afternoon", location: "Retiro Park", date: "5 May", type: "Photo", crop: "bottom-left" },
  { id: "m4", title: "First Sagrada view", location: "Sagrada Familia", date: "8 May", type: "Photo", crop: "bottom-right" },
  { id: "m5", title: "Plaza details", location: "Plaza Mayor", date: "4 May", type: "Photo", crop: "top-left" },
  { id: "m6", title: "Market entrance", location: "Mercado de San Miguel", date: "4 May", type: "Processing", crop: "top-right" },
] as const;

export const currentTripCards = [
  { label: "Current hotel", title: "Hotel Preciados", detail: "Preciados, 37 · Madrid", action: "View stay" },
  { label: "Tonight", title: "AVE 02130", detail: "Madrid to Barcelona · 21:05", action: "Open ticket" },
  { label: "Travel buffer", title: "20 minutes", detail: "User-set buffer for WiZink Center", action: "Edit buffer" },
] as const;

export const currentTimeline = [
  { time: "08:30", title: "Check-out complete", detail: "Hotel Preciados", status: "Done" },
  { time: "10:00", title: "Exploring Centro Historico", detail: "Plaza Mayor", status: "Now" },
  { time: "15:30", title: "Hotel check-in", detail: "Hotel Riu Plaza Espana", status: "Later" },
  { time: "18:30", title: "Aitana concert", detail: "WiZink Center", status: "Next" },
] as const;
