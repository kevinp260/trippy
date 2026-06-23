import type { TimelineItem, TimelineItemType } from "../types";

type CanonicalPlaceLikeType = Extract<
  TimelineItemType,
  "hotel" | "event" | "activity" | "restaurant" | "custom"
>;

type CanonicalPlaceSource = "place_like" | "travel";

type CandidateGroup = {
  coordinatePairs: string[];
  firstSeenIndex: number;
  itemIds: string[];
  locationName: string;
  mapsUrl: string | null;
  latitude: string | null;
  longitude: string | null;
  representative: TimelineItem;
  source: CanonicalPlaceSource;
};

export type CanonicalKnownPlace = {
  id: string;
  itemIds: string[];
  label: string;
  locationName: string;
  displayTitle: string;
  type: TimelineItemType;
  mapsUrl: string | null;
  latitude: string | null;
  longitude: string | null;
  source: CanonicalPlaceSource;
};

const PLACE_LIKE_TYPES: readonly CanonicalPlaceLikeType[] = [
  "hotel",
  "event",
  "activity",
  "restaurant",
  "custom",
];

const TRAVEL_TYPES: readonly TimelineItemType[] = ["flight", "train", "bus"];

function normalizeWhitespace(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizePlaceText(value: string) {
  return normalizeWhitespace(value).toLowerCase();
}

function getLocationName(item: TimelineItem) {
  if (!item.location_name) {
    return null;
  }

  const value = normalizeWhitespace(item.location_name);
  return value ? value : null;
}

function isPlaceLikeItem(item: TimelineItem): item is TimelineItem & { type: CanonicalPlaceLikeType } {
  return PLACE_LIKE_TYPES.includes(item.type as CanonicalPlaceLikeType);
}

function isTravelDerivedItem(item: TimelineItem) {
  return TRAVEL_TYPES.includes(item.type);
}

function getDisplayTitle(item: TimelineItem) {
  return item.display_title || item.title;
}

function getCoordinatePair(item: Pick<TimelineItem, "latitude" | "longitude">) {
  if (item.latitude === null || item.longitude === null) {
    return null;
  }

  return `${item.latitude},${item.longitude}`;
}

function placesMatch(group: CandidateGroup, item: TimelineItem) {
  const candidateCoordinatePair = getCoordinatePair(item);
  if (candidateCoordinatePair && group.coordinatePairs.length) {
    return group.coordinatePairs.includes(candidateCoordinatePair);
  }

  const locationName = getLocationName(item);
  return locationName ? normalizePlaceText(group.locationName) === normalizePlaceText(locationName) : false;
}

function compareRepresentative(current: TimelineItem, candidate: TimelineItem) {
  const currentIsPlaceLike = isPlaceLikeItem(current);
  const candidateIsPlaceLike = isPlaceLikeItem(candidate);

  if (currentIsPlaceLike !== candidateIsPlaceLike) {
    return candidateIsPlaceLike ? candidate : current;
  }

  const currentIsArrival = current.occurrence_kind === "arrival";
  const candidateIsArrival = candidate.occurrence_kind === "arrival";
  if (currentIsArrival !== candidateIsArrival) {
    return candidateIsArrival ? candidate : current;
  }

  if (candidate.sequence < current.sequence) {
    return candidate;
  }

  return current;
}

function mergeIntoGroup(group: CandidateGroup, item: TimelineItem, firstSeenIndex: number) {
  const candidateCoordinatePair = getCoordinatePair(item);
  const representative = compareRepresentative(group.representative, item);

  return {
    ...group,
    coordinatePairs:
      candidateCoordinatePair && !group.coordinatePairs.includes(candidateCoordinatePair)
        ? [...group.coordinatePairs, candidateCoordinatePair]
        : group.coordinatePairs,
    firstSeenIndex: Math.min(group.firstSeenIndex, firstSeenIndex),
    itemIds: group.itemIds.includes(item.id) ? group.itemIds : [...group.itemIds, item.id],
    latitude: representative.latitude ?? group.latitude,
    longitude: representative.longitude ?? group.longitude,
    mapsUrl: representative.maps_url ?? group.mapsUrl,
    representative,
  };
}

function mergeGroups(target: CandidateGroup, source: CandidateGroup) {
  const representative = compareRepresentative(target.representative, source.representative);

  return {
    ...target,
    coordinatePairs: [...new Set([...target.coordinatePairs, ...source.coordinatePairs])],
    firstSeenIndex: Math.min(target.firstSeenIndex, source.firstSeenIndex),
    itemIds: [...new Set([...target.itemIds, ...source.itemIds])],
    latitude: representative.latitude ?? target.latitude ?? source.latitude,
    longitude: representative.longitude ?? target.longitude ?? source.longitude,
    mapsUrl: representative.maps_url ?? target.mapsUrl ?? source.mapsUrl,
    representative,
  };
}

function buildGroup(item: TimelineItem, firstSeenIndex: number, source: CanonicalPlaceSource): CandidateGroup {
  const coordinatePair = getCoordinatePair(item);

  return {
    coordinatePairs: coordinatePair ? [coordinatePair] : [],
    firstSeenIndex,
    itemIds: [item.id],
    locationName: getLocationName(item) ?? "",
    mapsUrl: item.maps_url,
    latitude: item.latitude,
    longitude: item.longitude,
    representative: item,
    source,
  };
}

function buildDisambiguatedLabels(places: Omit<CanonicalKnownPlace, "label">[]) {
  const counts = new Map<string, number>();

  for (const place of places) {
    counts.set(place.locationName, (counts.get(place.locationName) ?? 0) + 1);
  }

  return places.map((place) => ({
    ...place,
    label:
      (counts.get(place.locationName) ?? 0) > 1
        ? `${place.locationName} (${place.displayTitle})`
        : place.locationName,
  }));
}

export function buildCanonicalKnownPlaces(
  items: TimelineItem[],
  options?: { excludeItemIds?: string[] },
): CanonicalKnownPlace[] {
  const excludedIds = new Set(options?.excludeItemIds ?? []);
  const placeLikeGroups = new Map<string, CandidateGroup>();
  const travelGroups: CandidateGroup[] = [];

  items.forEach((item, index) => {
    if (excludedIds.has(item.id)) {
      return;
    }

    const locationName = getLocationName(item);
    if (!locationName) {
      return;
    }

    if (isPlaceLikeItem(item)) {
      const key = item.plan ?? item.id;
      const existingGroup = placeLikeGroups.get(key);
      let nextGroup = existingGroup ? mergeIntoGroup(existingGroup, item, index) : buildGroup(item, index, "place_like");

      const matchingTravelIndexes = travelGroups.reduce<number[]>((matches, group, travelIndex) => {
        if (placesMatch(group, item)) {
          matches.push(travelIndex);
        }
        return matches;
      }, []);

      if (matchingTravelIndexes.length === 1) {
        nextGroup = mergeGroups(nextGroup, travelGroups[matchingTravelIndexes[0]]);
        travelGroups.splice(matchingTravelIndexes[0], 1);
      }
      placeLikeGroups.set(key, nextGroup);
      return;
    }

    if (!isTravelDerivedItem(item)) {
      return;
    }

    for (const [key, group] of placeLikeGroups.entries()) {
      if (!placesMatch(group, item)) {
        continue;
      }

      placeLikeGroups.set(key, mergeIntoGroup(group, item, index));
      return;
    }

    const matchingTravelIndex = travelGroups.findIndex((group) => placesMatch(group, item));
    if (matchingTravelIndex === -1) {
      travelGroups.push(buildGroup(item, index, "travel"));
      return;
    }

    travelGroups[matchingTravelIndex] = mergeIntoGroup(travelGroups[matchingTravelIndex], item, index);
  });

  const placesWithoutLabels = [...placeLikeGroups.values(), ...travelGroups]
    .sort((left, right) => left.firstSeenIndex - right.firstSeenIndex)
    .map<Omit<CanonicalKnownPlace, "label">>((group) => ({
      id: group.representative.id,
      itemIds: group.itemIds,
      locationName: group.locationName,
      displayTitle: getDisplayTitle(group.representative),
      type: group.representative.type,
      mapsUrl: group.mapsUrl,
      latitude: group.latitude,
      longitude: group.longitude,
      source: group.source,
    }));

  return buildDisambiguatedLabels(placesWithoutLabels);
}
