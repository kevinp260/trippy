let googleLoaderConfiguration: string | null = null;

async function configureGoogleLoader(apiKey: string) {
  const loader = await import("@googlemaps/js-api-loader");
  if (!googleLoaderConfiguration) {
    loader.setOptions({ key: apiKey, v: "weekly" });
    googleLoaderConfiguration = apiKey;
  } else if (googleLoaderConfiguration !== apiKey) {
    throw new Error("Google Maps loader is already configured with a different key.");
  }
  return loader;
}

export async function loadGoogleMapLibraries(apiKey: string) {
  const { importLibrary } = await configureGoogleLoader(apiKey);
  return Promise.all([
    importLibrary("maps") as Promise<google.maps.MapsLibrary>,
    importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
    // LatLngBounds lives in core, not maps, and the trip map needs it to frame
    // its places rather than average them.
    importLibrary("core") as Promise<google.maps.CoreLibrary>,
  ]);
}

export async function loadGooglePlacesLibrary(apiKey: string) {
  const { importLibrary } = await configureGoogleLoader(apiKey);
  return importLibrary("places") as Promise<google.maps.PlacesLibrary>;
}
