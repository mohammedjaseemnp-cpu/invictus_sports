import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVenueSearchQuery,
  isGoogleMapsQuotaExceeded,
  parsePlacesTextSearchResponse,
} from './venueMapUtils';

test('buildVenueSearchQuery formats venue name and locality cleanly', () => {
  const query = buildVenueSearchQuery({
    name: 'M. K. Jinachandran Memorial District Stadium',
    city: 'Kalpetta',
    district: 'Wayanad',
    state: 'Kerala',
    country: 'India',
  });
  assert.equal(
    query,
    'M. K. Jinachandran Memorial District Stadium, Kalpetta, Wayanad, Kerala, India',
  );
});

test('parsePlacesTextSearchResponse extracts coordinates, links, and place metadata safely', () => {
  const parsed = parsePlacesTextSearchResponse(
    'kalpetta-district-stadium',
    {
      places: [
        {
          id: 'ChIJexample123',
          displayName: { text: 'District Stadium Kalpetta', languageCode: 'en' },
          formattedAddress: 'Maravayal, Kalpetta, Kerala 673121, India',
          location: { latitude: 11.6101, longitude: 76.0825 },
          googleMapsUri: 'https://maps.google.com/?cid=123',
          googleMapsLinks: {
            directionsUri: 'https://www.google.com/maps/dir/?api=1&destination_place_id=ChIJexample123',
          },
        },
      ],
    },
    '2026-11-28T00:00:00.000Z',
  );

  assert.deepEqual(parsed, {
    venueId: 'kalpetta-district-stadium',
    placeId: 'ChIJexample123',
    displayName: 'District Stadium Kalpetta',
    formattedAddress: 'Maravayal, Kalpetta, Kerala 673121, India',
    location: { lat: 11.6101, lng: 76.0825 },
    googleMapsUri: 'https://maps.google.com/?cid=123',
    directionsUri:
      'https://www.google.com/maps/dir/?api=1&destination_place_id=ChIJexample123',
    fetchedAt: '2026-11-28T00:00:00.000Z',
  });
});

test('parsePlacesTextSearchResponse returns null safely on empty or malformed payloads', () => {
  assert.equal(parsePlacesTextSearchResponse('v1', { places: [] }), null);
  assert.equal(parsePlacesTextSearchResponse('v1', null), null);
  assert.equal(
    parsePlacesTextSearchResponse('v1', {
      places: [{ id: 'p1', displayName: { text: 'Test' } }],
    }),
    null,
  );
});

test('isGoogleMapsQuotaExceeded identifies HTTP 429 and RESOURCE_EXHAUSTED payloads', () => {
  assert.equal(isGoogleMapsQuotaExceeded(429, {}), true);
  assert.equal(
    isGoogleMapsQuotaExceeded(403, { error: { status: 'RESOURCE_EXHAUSTED' } }),
    true,
  );
  assert.equal(
    isGoogleMapsQuotaExceeded(200, { status: 'OVER_QUERY_LIMIT' }),
    true,
  );
  assert.equal(isGoogleMapsQuotaExceeded(404, { error: { status: 'NOT_FOUND' } }), false);
});
