import type { Venue } from './types';

export interface VenueMapLocation {
  venueId: string;
  placeId: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  googleMapsUri: string | null;
  directionsUri: string | null;
  fetchedAt: string;
}

export function buildVenueSearchQuery(
  venue: Pick<Venue, 'name' | 'city' | 'district' | 'state' | 'country'>,
  alternateName?: string,
): string {
  const baseName = alternateName?.trim() || venue.name.trim();
  return [baseName, venue.city, venue.district, venue.state, venue.country]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

export function isGoogleMapsQuotaExceeded(
  statusCode: number,
  payload: unknown,
): boolean {
  if (statusCode === 429) {
    return true;
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const err = record.error;
    if (err && typeof err === 'object') {
      const errRecord = err as Record<string, unknown>;
      if (
        errRecord.status === 'RESOURCE_EXHAUSTED' ||
        errRecord.status === 'OVER_QUERY_LIMIT'
      ) {
        return true;
      }
    }
    if (
      record.status === 'RESOURCE_EXHAUSTED' ||
      record.status === 'OVER_QUERY_LIMIT'
    ) {
      return true;
    }
  }
  return false;
}

export function parsePlacesTextSearchResponse(
  venueId: string,
  payload: unknown,
  fetchedAt = new Date().toISOString(),
): VenueMapLocation | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const places = (payload as { places?: unknown }).places;
  if (!Array.isArray(places) || places.length === 0) {
    return null;
  }

  const first = places[0];
  if (!first || typeof first !== 'object') {
    return null;
  }
  const place = first as Record<string, unknown>;
  const loc = place.location as Record<string, unknown> | undefined;
  const lat = typeof loc?.latitude === 'number' ? loc.latitude : Number.NaN;
  const lng = typeof loc?.longitude === 'number' ? loc.longitude : Number.NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const displayNameObj = place.displayName as Record<string, unknown> | undefined;
  const displayName =
    typeof displayNameObj?.text === 'string' && displayNameObj.text.trim()
      ? displayNameObj.text.trim()
      : 'Venue Location';

  const formattedAddress =
    typeof place.formattedAddress === 'string' ? place.formattedAddress.trim() : '';

  const placeId = typeof place.id === 'string' ? place.id.trim() : '';
  const googleMapsUri =
    typeof place.googleMapsUri === 'string' && place.googleMapsUri.trim()
      ? place.googleMapsUri.trim()
      : null;

  const links = place.googleMapsLinks as Record<string, unknown> | undefined;
  const directionsUri =
    typeof links?.directionsUri === 'string' && links.directionsUri.trim()
      ? links.directionsUri.trim()
      : null;

  return {
    venueId,
    placeId,
    displayName,
    formattedAddress,
    location: { lat, lng },
    googleMapsUri,
    directionsUri,
    fetchedAt,
  };
}
