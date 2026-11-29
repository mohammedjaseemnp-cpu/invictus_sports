import { useCallback, useEffect, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import { MapPin, RefreshCw } from 'lucide-react';
import type { Venue } from '../domain/types';
import type { VenueMapLocation } from '../domain/venueMapUtils';
import { apiClient } from '../services/apiClient';

interface VenueMapSectionProps {
  venue: Venue;
}

function VenueMapCanvas({
  venue,
  mapLocation,
}: {
  venue: Venue;
  mapLocation: VenueMapLocation;
}) {
  const apiStatus = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  if (
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[340px] sm:h-[400px] w-full rounded-xl border border-stone-200 bg-[#F8F7F4] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <MapPin className="w-6 h-6 text-stone-400" />
        <p className="text-sm font-semibold text-[#141413]">
          Interactive map is temporarily unavailable
        </p>
        <p className="text-xs text-stone-600 max-w-md">
          {venue.addressForDirections}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[360px] sm:h-[420px] w-full rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={mapLocation.location}
        defaultZoom={15}
        gestureHandling="cooperative"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker
          ref={markerRef}
          position={mapLocation.location}
          title={mapLocation.displayName}
          onClick={() => setInfoOpen((open) => !open)}
        >
          <Pin
            background="#1B2A4A"
            borderColor="#0F172A"
            glyphColor="#FFFFFF"
            scale={1.15}
          />
        </AdvancedMarker>

        {infoOpen && marker && (
          <InfoWindow
            anchor={marker}
            maxWidth={280}
            onCloseClick={() => setInfoOpen(false)}
          >
            <div className="space-y-1.5 pr-1 text-[#141413]">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#1B2A4A]">
                Confirmed Athletics Venue · 9 Dec
              </p>
              <p className="text-sm font-bold leading-snug">
                {mapLocation.displayName}
              </p>
              {mapLocation.formattedAddress && (
                <p className="text-xs text-stone-600 leading-relaxed">
                  {mapLocation.formattedAddress}
                </p>
              )}
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}

export function VenueMapSection({ venue }: VenueMapSectionProps) {
  const envClientKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ||
    '';

  const [apiKey, setApiKey] = useState<string>(envClientKey);
  const [mapLocation, setMapLocation] = useState<VenueMapLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let resolvedKey = envClientKey;
      if (!resolvedKey) {
        const cfg = await apiClient.fetchMapsClientConfig();
        resolvedKey = cfg.apiKey?.trim() || '';
        setApiKey(resolvedKey);
      }

      if (!resolvedKey) {
        setError('Google Maps key is not configured for this environment yet.');
        return;
      }

      const { mapLocation: resolvedPlace } =
        await apiClient.fetchVenueMapLocation(venue.id);
      setMapLocation(resolvedPlace);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load venue location on Google Maps.',
      );
    } finally {
      setLoading(false);
    }
  }, [envClientKey, venue.id]);

  useEffect(() => {
    void loadMapData();
  }, [loadMapData]);

  return (
    <div className="space-y-4 pt-2 border-t border-stone-200">
      <div>
        <p className="text-xs font-medium text-stone-500">
          Venue Map · Kalpetta, Wayanad
        </p>
        <h3 className="font-display text-2xl font-bold text-[#141413]">
          Stadium Location on Map
        </h3>
      </div>

      {loading ? (
        <div className="h-[360px] sm:h-[420px] w-full rounded-xl border border-stone-200 bg-stone-100 animate-pulse flex items-center justify-center text-xs text-stone-500">
          Loading venue map…
        </div>
      ) : error || !apiKey || !mapLocation ? (
        <div className="h-[260px] w-full rounded-xl border border-stone-200 bg-[#F8F7F4] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <MapPin className="w-6 h-6 text-stone-400" />
          <p className="text-sm font-semibold text-[#141413]">
            {error ?? 'Unable to display venue map right now.'}
          </p>
          <p className="text-xs text-stone-600 max-w-md">
            {venue.addressForDirections}
          </p>
          <button
            type="button"
            onClick={() => void loadMapData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-stone-300 bg-white text-[#141413] hover:bg-stone-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Map
          </button>
        </div>
      ) : (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="IN"
          libraries={['marker']}
        >
          <VenueMapCanvas venue={venue} mapLocation={mapLocation} />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-stone-600">
            <p>
              <span className="font-semibold text-[#141413]">
                {mapLocation.displayName}
              </span>
              {mapLocation.formattedAddress
                ? ` — ${mapLocation.formattedAddress}`
                : ''}
            </p>
            <p className="font-mono text-stone-500">
              {mapLocation.location.lat.toFixed(5)},{' '}
              {mapLocation.location.lng.toFixed(5)}
            </p>
          </div>
        </APIProvider>
      )}
    </div>
  );
}
