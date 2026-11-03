"""What a transfer's two ends are, said in words a person would use.

A transfer is the one item whose endpoints are almost never worth naming: it
runs between two places that are already named by the items on either side of
it, and both of them usually sit in the same city. Titling it from those place
labels produced "Transfer from Köln to Köln", because the label ladder reaches
for the locality first.

So the title names the *kind* of each end instead — "Transfer from the airport
to the hotel" — and the specific names are left to the line underneath, which
has room for them and is not repeating the title when it shows them.
"""

from __future__ import annotations

# What a transfer's title and its directions link read, per item. Left lazy
# these are four queries an item — invisible on a test trip, ruinous on a real
# itinerary — so every queryset that serialises timeline items loads them.
ENDPOINT_RELATIONS = (
    "place",
    "origin_place",
    "destination_place",
    "origin_item",
    "destination_item",
)
ENDPOINT_PREFETCH = (
    "origin_place__trip_associations",
    "destination_place__trip_associations",
)


# A travel plan's title reads its route off its legs when the plan itself has
# no endpoints, so anything serialising a plan title loads them too.
PLAN_LEG_LOADING = ("legs__origin_place", "legs__destination_place")


def endpoint_loading(prefix: str) -> tuple[str, ...]:
    """The same relations, reached through a related name.

    A plan generates its own title as well as its occurrences', so a queryset
    that serialises either has to load both levels.
    """
    return tuple(f"{prefix}{name}" for name in ENDPOINT_RELATIONS + ENDPOINT_PREFETCH)

# One noun per kind of place, in the form the title interpolates directly.
ENDPOINT_NOUNS = {
    "airport": "the airport",
    "station": "the station",
    "bus_stop": "the bus stop",
    "hotel": "the hotel",
    "restaurant": "the restaurant",
    "venue": "the venue",
}

# TripPlace.Category, curated per trip by whoever saved the place. "city" and
# "other" are deliberately absent: neither names a kind of place you transfer
# to, and "the place" is worse than saying nothing.
_CATEGORY_KEYS = {
    "airport": "airport",
    "station": "station",
    "hotel": "hotel",
    "restaurant": "restaurant",
    "venue": "venue",
    "activity": "venue",
}

# Google's `types` array, which arrives on any place picked from search. Read
# in the order Google returns it, most specific first.
_PROVIDER_TYPE_KEYS = {
    "airport": "airport",
    "international_airport": "airport",
    "train_station": "station",
    "subway_station": "station",
    "light_rail_station": "station",
    "transit_station": "station",
    "bus_station": "bus_stop",
    "bus_stop": "bus_stop",
    "lodging": "hotel",
    "hotel": "hotel",
    "resort_hotel": "hotel",
    "guest_house": "hotel",
    "restaurant": "restaurant",
    "cafe": "restaurant",
    "bar": "restaurant",
    "stadium": "venue",
    "concert_hall": "venue",
    "performing_arts_theater": "venue",
    "movie_theater": "venue",
    "museum": "venue",
    "art_gallery": "venue",
    "tourist_attraction": "venue",
    "amusement_park": "venue",
    "night_club": "venue",
}

# The item a transfer connects to says what its end is: you meet a flight at an
# airport and a stay at a hotel, whichever direction the transfer runs.
_ITEM_TYPE_KEYS = {
    "flight": "airport",
    "train": "station",
    "bus": "bus_stop",
    "hotel": "hotel",
    "restaurant": "restaurant",
    "event": "venue",
    "activity": "venue",
}


def _category_key(place, trip_id) -> str | None:
    if place is None or trip_id is None:
        return None
    # `.all()` rather than `.filter()` so a prefetched cache is used instead of
    # a query per endpoint per item.
    for association in place.trip_associations.all():
        if association.trip_id == trip_id:
            return _CATEGORY_KEYS.get(association.category)
    return None


def _provider_type_key(place) -> str | None:
    if place is None:
        return None
    for provider_type in place.provider_types or ():
        key = _PROVIDER_TYPE_KEYS.get(provider_type)
        if key:
            return key
    return None


def endpoint_noun(place, linked_item, trip_id) -> str | None:
    """The noun for one end of a transfer, from the best signal available.

    Curated category first, then Google's types, then the kind of item this end
    connects to. None when nothing says what sort of place it is.
    """
    key = _category_key(place, trip_id) or _provider_type_key(place)
    if key is None and linked_item is not None:
        key = _ITEM_TYPE_KEYS.get(linked_item.type)
    return ENDPOINT_NOUNS.get(key) if key else None


def transfer_title(origin_noun: str | None, destination_noun: str | None) -> str:
    if origin_noun and destination_noun:
        # Two ends of the same kind name nothing between them: "from the
        # airport to the airport" is worse than leaving it to the place line.
        if origin_noun == destination_noun:
            return "Transfer"
        return f"Transfer from {origin_noun} to {destination_noun}"
    if destination_noun:
        return f"Transfer to {destination_noun}"
    if origin_noun:
        return f"Transfer from {origin_noun}"
    return "Transfer"


def transfer_title_for(source) -> str:
    """The generated title of a transfer plan or its occurrence.

    Both models carry the same four endpoint fields, so one reader serves both.
    """
    trip_id = source.trip_id
    return transfer_title(
        endpoint_noun(source.origin_place, source.origin_item, trip_id),
        endpoint_noun(source.destination_place, source.destination_item, trip_id),
    )
