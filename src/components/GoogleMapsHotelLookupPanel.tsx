/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { useGoogleMapsConfig } from './GoogleMapsProvider.tsx';
import {
  computeHotelCorrectionDiff,
  isMapsQuotaError,
  mapJsSdkPlaceToMatch,
  mapRestPlaceToMatch,
  type GoogleMapsPlaceMatch,
  type HotelCorrectionDiff,
} from '../utils/hotelGoogleMapsSync.ts';

interface GoogleMapsHotelLookupPanelProps {
  hotelId: string;
  currentName: string;
  currentAddress: string;
  currentCity: string;
  currentCountry: string;
  autoSearchKey?: string;
  mode?: 'edit' | 'add';
  onApplyCorrection: (payload: {
    name?: string;
    address?: string;
    city?: string;
    country?: string;
    countryCode?: string;
    googlePlaceId?: string;
    googleMapsUri?: string;
  }) => void;
}

const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'addressComponents',
  'location',
  'googleMapsURI',
  'businessStatus',
];

const MapViewportSynchronizer: React.FC<{
  location?: { lat: number; lng: number };
}> = ({ location }) => {
  const map = useMap('hotel-lookup-map');

  useEffect(() => {
    if (!map || !location) return;
    map.panTo(location);
    map.setZoom(16);
  }, [map, location]);

  return null;
};

interface SdkSearchBridgeProps {
  hotelId: string;
  currentName: string;
  currentAddress: string;
  currentCity: string;
  currentCountry: string;
  autoSearchKey?: string;
  mode: 'edit' | 'add';
  onApplyCorrection: GoogleMapsHotelLookupPanelProps['onApplyCorrection'];
}

const SdkHotelLookupBody: React.FC<SdkSearchBridgeProps> = ({
  hotelId,
  currentName,
  currentAddress,
  currentCity,
  currentCountry,
  autoSearchKey,
  mode,
  onApplyCorrection,
}) => {
  const placesLib = useMapsLibrary('places');
  const { triggerQuotaExceeded } = useGoogleMapsConfig();

  const initialQuery = useMemo(() => {
    const parts = [currentName, currentCity, currentCountry]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.join(', ');
  }, [currentName, currentCity, currentCountry]);

  const [query, setQuery] = useState<string>(initialQuery);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<GoogleMapsPlaceMatch[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState<boolean>(false);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastAutoSearchRef = useRef<string>('');

  useEffect(() => {
    setQuery(initialQuery);
    setCandidates([]);
    setSelectedIndex(0);
    setSearchError(null);
    setAppliedNotice(null);
  }, [hotelId, initialQuery]);

  const runServerProxyTextSearch = useCallback(
    async (textQuery: string): Promise<GoogleMapsPlaceMatch[]> => {
      const res = await fetch('/api/maps/verify-hotel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: textQuery }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        places?: unknown[];
        error?: string;
        status?: string;
      };

      if (res.status === 429 || data?.status === 'RESOURCE_EXHAUSTED') {
        triggerQuotaExceeded();
        throw new Error('Google Maps Platform quota reached.');
      }

      if (!res.ok) {
        throw new Error(data?.error || `Unable to search Google Maps (${res.status})`);
      }

      return (Array.isArray(data.places) ? data.places : [])
        .map((p) => mapRestPlaceToMatch(p))
        .filter((m): m is GoogleMapsPlaceMatch => Boolean(m));
    },
    [triggerQuotaExceeded]
  );

  const handleFindBestMatch = useCallback(
    async (overrideQuery?: string) => {
      const textQuery = (overrideQuery ?? query).trim();
      if (!textQuery) {
        setSearchError('Enter a hotel name or address to verify on Google Maps.');
        return;
      }

      setIsSearching(true);
      setSearchError(null);
      setShowSuggestions(false);
      setAppliedNotice(null);

      try {
        let mapped: GoogleMapsPlaceMatch[] = [];

        if (placesLib?.Place?.searchByText) {
          const { places } = await placesLib.Place.searchByText({
            textQuery,
            fields: PLACE_FIELDS,
            maxResultCount: 5,
            language: 'en',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          });
          mapped = (places || [])
            .map((p) => mapJsSdkPlaceToMatch(p))
            .filter((m): m is GoogleMapsPlaceMatch => Boolean(m));
        } else {
          mapped = await runServerProxyTextSearch(textQuery);
        }

        setCandidates(mapped);
        setSelectedIndex(0);
        if (mapped.length === 0) {
          setSearchError('No matching hotel found on Google Maps for that query.');
        }
      } catch (err) {
        if (isMapsQuotaError(err)) {
          triggerQuotaExceeded();
          setSearchError('Google Maps Platform quota reached. Please try again later.');
        } else {
          // Fallback to server-side proxy if browser SDK fails with non-quota error
          try {
            const fallbackMatches = await runServerProxyTextSearch(textQuery);
            setCandidates(fallbackMatches);
            setSelectedIndex(0);
            if (fallbackMatches.length === 0) {
              setSearchError('No matching hotel found on Google Maps for that query.');
            }
          } catch (proxyErr) {
            if (isMapsQuotaError(proxyErr)) {
              triggerQuotaExceeded();
            }
            setSearchError(
              proxyErr instanceof Error
                ? proxyErr.message
                : 'Unable to look up property on Google Maps.'
            );
          }
        }
      } finally {
        setIsSearching(false);
      }
    },
    [placesLib, query, runServerProxyTextSearch, triggerQuotaExceeded]
  );

  // Trigger optional auto-search when opened directly from "Verify on Google Maps"
  useEffect(() => {
    if (!autoSearchKey || lastAutoSearchRef.current === autoSearchKey) return;
    if (!placesLib && !initialQuery) return;
    lastAutoSearchRef.current = autoSearchKey;
    if (initialQuery) {
      void handleFindBestMatch(initialQuery);
    }
  }, [autoSearchKey, placesLib, initialQuery, handleFindBestMatch]);

  // Debounced AutocompleteSuggestion lookup (Zero-Legacy API with Session Tokens)
  useEffect(() => {
    if (!placesLib?.AutocompleteSuggestion || !showSuggestions) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsFetchingSuggestions(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions: nextSuggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            language: 'en',
          });
        setSuggestions(nextSuggestions || []);
      } catch (err) {
        if (isMapsQuotaError(err)) {
          triggerQuotaExceeded();
        }
        setSuggestions([]);
      } finally {
        setIsFetchingSuggestions(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [placesLib, query, showSuggestions, triggerQuotaExceeded]);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setShowSuggestions(false);
    setIsSearching(true);
    setSearchError(null);
    setAppliedNotice(null);

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({ fields: PLACE_FIELDS });
      sessionTokenRef.current = null;
      setSuggestions([]);

      const match = mapJsSdkPlaceToMatch(place);
      if (match) {
        setCandidates([match]);
        setSelectedIndex(0);
        setQuery(match.displayName || suggestion.placePrediction.text.text);
      }
    } catch (err) {
      if (isMapsQuotaError(err)) {
        triggerQuotaExceeded();
        setSearchError('Google Maps Platform quota reached.');
      } else {
        setSearchError(
          err instanceof Error ? err.message : 'Unable to fetch Google Maps place details.'
        );
      }
    } finally {
      setIsSearching(false);
    }
  };

  const selectedMatch = candidates[selectedIndex] || null;
  const diff: HotelCorrectionDiff | null = useMemo(() => {
    if (!selectedMatch) return null;
    return computeHotelCorrectionDiff(
      {
        id: hotelId,
        name: currentName,
        address: currentAddress,
        city: currentCity,
        country: currentCountry,
      },
      selectedMatch
    );
  }, [selectedMatch, hotelId, currentName, currentAddress, currentCity, currentCountry]);

  const handleApply = (scope: 'both' | 'name' | 'address') => {
    if (!selectedMatch) return;
    onApplyCorrection({
      name: scope === 'both' || scope === 'name' ? selectedMatch.displayName : undefined,
      address: scope === 'both' || scope === 'address' ? selectedMatch.formattedAddress : undefined,
      city: selectedMatch.city,
      country: selectedMatch.country,
      countryCode: selectedMatch.countryCode,
      googlePlaceId: selectedMatch.placeId,
      googleMapsUri: selectedMatch.googleMapsUri,
    });
    setAppliedNotice(
      scope === 'both'
        ? 'Applied Google Maps verified name & address to form.'
        : scope === 'name'
        ? 'Applied Google Maps verified name to form.'
        : 'Applied Google Maps verified address to form.'
    );
  };

  return (
    <div
      data-testid="google-maps-lookup-panel"
      className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <MapPin className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>Google Maps Verification &amp; Correction</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                Places API (New)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {mode === 'add'
                ? 'Look up the hotel on Google Maps to auto-fill its verified name and street address.'
                : 'Check the hotel name and full address against Google Maps and apply verified corrections.'}
            </p>
          </div>
        </div>
      </div>

      {/* Search bar + Autocomplete */}
      <div className="relative flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowSuggestions(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleFindBestMatch();
              } else if (e.key === 'Escape') {
                setShowSuggestions(false);
              }
            }}
            placeholder="Search hotel name, city, or address on Google Maps..."
            aria-label="Search hotel on Google Maps"
            data-testid="gmaps-hotel-search-input"
            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          {showSuggestions && (suggestions.length > 0 || isFetchingSuggestions) && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
              {isFetchingSuggestions && suggestions.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Fetching Google Maps suggestions...</span>
                </div>
              ) : (
                suggestions.map((s, idx) => (
                  <button
                    key={`${s.placePrediction?.placeId || idx}`}
                    type="button"
                    onClick={() => void handleSelectSuggestion(s)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border-b last:border-b-0 border-slate-100 dark:border-slate-800 transition cursor-pointer flex items-start gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                    <span className="text-slate-800 dark:text-slate-200">
                      {s.placePrediction?.text.text}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleFindBestMatch()}
          disabled={isSearching}
          data-testid="gmaps-find-match-btn"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isSearching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>{isSearching ? 'Checking Maps...' : 'Verify on Google Maps'}</span>
        </button>
      </div>

      {searchError && (
        <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {appliedNotice && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{appliedNotice}</span>
        </div>
      )}

      {/* Candidate Picker + Diff + Map Preview */}
      {selectedMatch && diff && (
        <div className="space-y-3 pt-1">
          {candidates.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Matches ({candidates.length}):
              </span>
              {candidates.map((cand, idx) => (
                <button
                  key={`${cand.placeId}-${idx}`}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(idx);
                    setAppliedNotice(null);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                    idx === selectedIndex
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  {cand.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Diff Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">
                  {diff.needsCorrection
                    ? 'Suggested Google Maps Correction'
                    : 'Matches Google Maps Record'}
                </span>
                {selectedMatch.googleMapsUri && (
                  <a
                    href={selectedMatch.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <span>Open in Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="space-y-2">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Official Hotel Name
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        diff.nameChanged
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {diff.nameChanged ? 'Differs from current' : 'Exact match'}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {diff.suggestedName}
                  </div>
                  {diff.nameChanged && diff.currentName && (
                    <div className="text-[11px] text-slate-400 line-through mt-0.5">
                      Current: {diff.currentName}
                    </div>
                  )}
                </div>

                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Formatted Street Address
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        diff.addressChanged
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {diff.addressChanged ? 'Differs from current' : 'Exact match'}
                    </span>
                  </div>
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {diff.suggestedAddress}
                  </div>
                  {diff.addressChanged && diff.currentAddress && (
                    <div className="text-[11px] text-slate-400 line-through mt-0.5">
                      Current: {diff.currentAddress}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleApply('both')}
                  data-testid="gmaps-apply-both-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Apply Name &amp; Address</span>
                </button>
                {diff.nameChanged && (
                  <button
                    type="button"
                    onClick={() => handleApply('name')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold transition cursor-pointer"
                  >
                    Name Only
                  </button>
                )}
                {diff.addressChanged && (
                  <button
                    type="button"
                    onClick={() => handleApply('address')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold transition cursor-pointer"
                  >
                    Address Only
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Map Preview (CF2 explicit height + CF9 mapId + attribution override) */}
            {selectedMatch.location ? (
              <div className="w-full h-48 md:h-auto min-h-[192px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                <GoogleMap
                  id="hotel-lookup-map"
                  mapId="DEMO_MAP_ID"
                  defaultCenter={selectedMatch.location}
                  defaultZoom={16}
                  gestureHandling="cooperative"
                  disableDefaultUI={false}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="w-full h-full"
                >
                  <MapViewportSynchronizer location={selectedMatch.location} />
                  <AdvancedMarker
                    position={selectedMatch.location}
                    title={selectedMatch.displayName}
                  >
                    <Pin
                      background="#4f46e5"
                      borderColor="#312e81"
                      glyphColor="#ffffff"
                    />
                  </AdvancedMarker>
                </GoogleMap>
              </div>
            ) : (
              <div className="w-full min-h-[192px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center p-4 text-center text-xs text-slate-500">
                Verified place details loaded (coordinates unavailable for this entry).
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const GoogleMapsHotelLookupPanel: React.FC<GoogleMapsHotelLookupPanelProps> = ({
  mode = 'edit',
  ...props
}) => {
  const { isMapsConfigured, isLoadingKey } = useGoogleMapsConfig();

  if (isLoadingKey) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Initializing Google Maps Places verification...</span>
      </div>
    );
  }

  if (!isMapsConfigured) {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Google Maps API key required for live lookup.</span>{' '}
          Set <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in the runtime secrets to verify and correct hotel names and addresses from Google Maps.
        </div>
      </div>
    );
  }

  return <SdkHotelLookupBody mode={mode} {...props} />;
};
