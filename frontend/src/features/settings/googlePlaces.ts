/** Thin wrapper around the Google Maps Places JS API, loaded via a runtime
 * script tag (no @types/google.maps or @googlemaps/js-api-loader dependency
 * needed) so this stays swappable without touching package.json. */

export interface PlacePrediction {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
}

export interface StructuredAddress {
  addressLine: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
}

interface RawPrediction {
  place_id: string;
  description: string;
  structured_formatting?: { main_text: string; secondary_text: string };
}

interface RawAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface RawPlaceResult {
  address_components?: RawAddressComponent[];
  formatted_address?: string;
}

interface AutocompleteServiceInstance {
  getPlacePredictions(
    request: { input: string; componentRestrictions: { country: string }; sessionToken?: unknown },
    callback: (predictions: RawPrediction[] | null, status: string) => void,
  ): void;
}

interface PlacesServiceInstance {
  getDetails(
    request: { placeId: string; fields: string[]; sessionToken?: unknown },
    callback: (result: RawPlaceResult | null, status: string) => void,
  ): void;
}

interface GoogleMapsNamespace {
  maps: {
    places: {
      AutocompleteService: new () => AutocompleteServiceInstance;
      AutocompleteSessionToken: new () => unknown;
      PlacesService: new (attrContainer: Element) => PlacesServiceInstance;
      PlacesServiceStatus: { OK: string; ZERO_RESULTS: string };
    };
  };
}

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
  }
}

let loaderPromise: Promise<GoogleMapsNamespace> | null = null;

export function loadGooglePlaces(): Promise<GoogleMapsNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Places can only load in a browser"));
  }
  if (window.google?.maps?.places) {
    return Promise.resolve(window.google);
  }
  if (loaderPromise) return loaderPromise;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  if (!apiKey) {
    return Promise.reject(new Error("VITE_GOOGLE_MAPS_API_KEY is not configured"));
  }

  loaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&loading=async`;
    script.async = true;
    script.onload = () => {
      if (window.google?.maps?.places) resolve(window.google);
      else reject(new Error("Google Places failed to initialize"));
    };
    script.onerror = () => {
      loaderPromise = null;
      reject(new Error("Failed to load Google Places"));
    };
    document.head.appendChild(script);
  });
  return loaderPromise;
}

let placesServiceContainer: HTMLDivElement | null = null;

function getPlacesServiceContainer(): HTMLDivElement {
  if (!placesServiceContainer) {
    placesServiceContainer = document.createElement("div");
  }
  return placesServiceContainer;
}

export function createSessionToken(google: GoogleMapsNamespace): unknown {
  return new google.maps.places.AutocompleteSessionToken();
}

export function fetchPredictions(google: GoogleMapsNamespace, input: string, sessionToken: unknown): Promise<PlacePrediction[]> {
  const service = new google.maps.places.AutocompleteService();
  return new Promise((resolve, reject) => {
    service.getPlacePredictions(
      { input, componentRestrictions: { country: "in" }, sessionToken },
      (predictions, status) => {
        if (status === google.maps.places.PlacesServiceStatus.ZERO_RESULTS) {
          resolve([]);
          return;
        }
        if (status !== google.maps.places.PlacesServiceStatus.OK || !predictions) {
          reject(new Error(`Places autocomplete failed: ${status}`));
          return;
        }
        resolve(predictions.map((p) => ({
          placeId: p.place_id,
          description: p.description,
          mainText: p.structured_formatting?.main_text ?? p.description,
          secondaryText: p.structured_formatting?.secondary_text ?? "",
        })));
      },
    );
  });
}

export function fetchPlaceDetails(google: GoogleMapsNamespace, placeId: string, sessionToken: unknown): Promise<StructuredAddress> {
  const service = new google.maps.places.PlacesService(getPlacesServiceContainer());
  return new Promise((resolve, reject) => {
    service.getDetails(
      { placeId, fields: ["address_component", "formatted_address"], sessionToken },
      (result, status) => {
        if (status !== google.maps.places.PlacesServiceStatus.OK || !result) {
          reject(new Error(`Place details failed: ${status}`));
          return;
        }
        resolve(extractStructuredAddress(result));
      },
    );
  });
}

/** Indian place results are not perfectly uniform -- this builds safe
 * fallback chains rather than assuming every result has e.g. `locality`. */
export function extractStructuredAddress(result: RawPlaceResult): StructuredAddress {
  const components = result.address_components ?? [];
  const byType = (type: string) => components.find((c) => c.types.includes(type));

  const streetNumber = byType("street_number")?.long_name;
  const route = byType("route")?.long_name;
  const sublocality = byType("sublocality_level_1")?.long_name ?? byType("sublocality")?.long_name ?? byType("neighborhood")?.long_name;
  const streetLine = [streetNumber, route].filter(Boolean).join(" ") || sublocality;

  const city =
    byType("locality")?.long_name
    ?? byType("postal_town")?.long_name
    ?? byType("administrative_area_level_2")?.long_name
    ?? "";
  const state = byType("administrative_area_level_1")?.long_name ?? "";
  const country = byType("country")?.long_name ?? "";
  const postalCode = byType("postal_code")?.long_name ?? "";

  return {
    addressLine: streetLine || result.formatted_address || "",
    city,
    state,
    country,
    postalCode,
  };
}
