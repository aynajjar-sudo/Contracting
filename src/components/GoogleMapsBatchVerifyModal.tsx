/// <reference types="google.maps" />
import React, { useCallback, useEffect, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { HotelAccount } from '../types/crm.ts';
import { useGoogleMapsConfig } from './GoogleMapsProvider.tsx';
import {
  buildHotelCorrectionPatch,
  buildHotelMapsSearchQuery,
  computeHotelCorrectionDiff,
  isMapsQuotaError,
  mapJsSdkPlaceToMatch,
  mapRestPlaceToMatch,
  type GoogleMapsPlaceMatch,
  type HotelCorrectionDiff,
} from '../utils/hotelGoogleMapsSync.ts';

interface GoogleMapsBatchVerifyModalProps {
  isOpen: boolean;
  hotelsToCheck: HotelAccount[];
  canManageHotel: (hotel: HotelAccount) => boolean;
  onClose: () => void;
  onApplyCorrections: (
    updates: Array<{ hotelId: string; patch: Partial<HotelAccount> }>
  ) => void;
  onInspectHotelInEditor: (hotel: HotelAccount) => void;
}

interface VerificationRowState {
  hotel: HotelAccount;
  editable: boolean;
  status: 'pending' | 'checking' | 'matched' | 'not_found' | 'error';
  diff?: HotelCorrectionDiff;
  applyName: boolean;
  applyAddress: boolean;
  selected: boolean;
  errorMessage?: string;
}

const MAX_BATCH_SIZE = 10;

const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'addressComponents',
  'location',
  'googleMapsURI',
  'businessStatus',
];

const BatchVerifyModalSdkBody: React.FC<
  Omit<GoogleMapsBatchVerifyModalProps, 'isOpen'>
> = ({
  hotelsToCheck,
  canManageHotel,
  onClose,
  onApplyCorrections,
  onInspectHotelInEditor,
}) => {
  const placesLib = useMapsLibrary('places');
  const { triggerQuotaExceeded } = useGoogleMapsConfig();

  const [rows, setRows] = useState<VerificationRowState[]>([]);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completedCount, setCompletedCount] = useState<number>(0);

  useEffect(() => {
    const batch = hotelsToCheck.slice(0, MAX_BATCH_SIZE);
    setRows(
      batch.map((hotel) => ({
        hotel,
        editable: canManageHotel(hotel),
        status: 'pending',
        applyName: true,
        applyAddress: true,
        selected: false,
      }))
    );
    setCompletedCount(0);
    setIsRunning(false);
  }, [hotelsToCheck, canManageHotel]);

  const verifySingleHotel = useCallback(
    async (hotel: HotelAccount): Promise<GoogleMapsPlaceMatch | null> => {
      const textQuery = buildHotelMapsSearchQuery(hotel);
      if (!textQuery) return null;

      if (placesLib?.Place?.searchByText) {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery,
            fields: PLACE_FIELDS,
            maxResultCount: 1,
            language: 'en',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          });
          const first = places?.[0];
          return first ? mapJsSdkPlaceToMatch(first) : null;
        } catch (err) {
          if (isMapsQuotaError(err)) {
            triggerQuotaExceeded();
            throw err;
          }
          // Fall back to server proxy on non-quota SDK failure
        }
      }

      const res = await fetch('/api/maps/verify-hotel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: textQuery }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        places?: unknown[];
        error?: string;
        status?: string;
      };
      if (res.status === 429 || payload?.status === 'RESOURCE_EXHAUSTED') {
        triggerQuotaExceeded();
        throw new Error('Google Maps Platform quota reached.');
      }
      if (!res.ok) {
        throw new Error(payload?.error || `Maps verification failed (${res.status})`);
      }
      const first = payload?.places?.[0];
      return first ? mapRestPlaceToMatch(first) : null;
    },
    [placesLib, triggerQuotaExceeded]
  );

  const handleRunVerification = async () => {
    if (isRunning || rows.length === 0) return;
    setIsRunning(true);
    setCompletedCount(0);

    for (let i = 0; i < rows.length; i++) {
      const currentHotel = rows[i].hotel;
      setRows((prev) =>
        prev.map((r, idx) =>
          idx === i ? { ...r, status: 'checking', errorMessage: undefined } : r
        )
      );

      try {
        const match = await verifySingleHotel(currentHotel);
        if (!match) {
          setRows((prev) =>
            prev.map((r, idx) =>
              idx === i ? { ...r, status: 'not_found', selected: false } : r
            )
          );
        } else {
          const diff = computeHotelCorrectionDiff(currentHotel, match);
          setRows((prev) =>
            prev.map((r, idx) =>
              idx === i
                ? {
                    ...r,
                    status: 'matched',
                    diff,
                    applyName: diff.nameChanged,
                    applyAddress: diff.addressChanged,
                    selected: r.editable && diff.needsCorrection,
                  }
                : r
            )
          );
        }
      } catch (err) {
        const quotaHit = isMapsQuotaError(err);
        if (quotaHit) {
          triggerQuotaExceeded();
        }
        setRows((prev) =>
          prev.map((r, idx) =>
            idx === i
              ? {
                  ...r,
                  status: 'error',
                  errorMessage:
                    err instanceof Error ? err.message : 'Unable to verify hotel.',
                  selected: false,
                }
              : r
          )
        );
        if (quotaHit) {
          setCompletedCount(i + 1);
          break;
        }
      }
      setCompletedCount(i + 1);
    }

    setIsRunning(false);
  };

  const selectedEditableRows = rows.filter(
    (r) => r.selected && r.editable && r.diff && (r.applyName || r.applyAddress)
  );

  const handleApplySelected = () => {
    const updates = selectedEditableRows
      .filter((r): r is VerificationRowState & { diff: HotelCorrectionDiff } => Boolean(r.diff))
      .map((r) => ({
        hotelId: r.hotel.id,
        patch: buildHotelCorrectionPatch(r.hotel, r.diff, {
          applyName: r.applyName,
          applyAddress: r.applyAddress,
        }),
      }));

    if (updates.length > 0) {
      onApplyCorrections(updates);
    }
    onClose();
  };

  const diffsFoundCount = rows.filter((r) => r.diff?.needsCorrection).length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-indigo-500/40 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-4 flex flex-col max-h-[90vh]">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-indigo-50/70 dark:bg-indigo-950/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3
              id="gmaps-batch-modal-title"
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              Verify &amp; Correct Hotel Names and Addresses via Google Maps
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Checks up to {MAX_BATCH_SIZE} visible properties per batch against Google Places API (New) and highlights spelling or address corrections.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Google Maps verification modal"
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Action Bar */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/80 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
            Batch Scope: {rows.length} {rows.length === 1 ? 'property' : 'properties'}
          </span>
          {completedCount > 0 && (
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Checked {completedCount}/{rows.length} ·{' '}
              <strong className="text-amber-600 dark:text-amber-400">
                {diffsFoundCount} {diffsFoundCount === 1 ? 'correction' : 'corrections'} found
              </strong>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleRunVerification()}
          disabled={isRunning || rows.length === 0}
          data-testid="gmaps-run-batch-btn"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold transition shadow-xs cursor-pointer"
        >
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : completedCount > 0 ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>
            {isRunning
              ? `Verifying (${completedCount}/${rows.length})...`
              : completedCount > 0
              ? 'Re-Check Batch on Google Maps'
              : 'Check Properties on Google Maps'}
          </span>
        </button>
      </div>

      {/* Rows List */}
      <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
        {rows.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            No properties visible in the current filter.
          </div>
        ) : (
          rows.map((row, idx) => {
            const { hotel, diff } = row;
            return (
              <div
                key={hotel.id}
                data-testid="gmaps-batch-row"
                className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                  diff?.needsCorrection
                    ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {diff && row.editable && (
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRows((prev) =>
                            prev.map((r, rIdx) =>
                              rIdx === idx ? { ...r, selected: checked } : r
                            )
                          );
                        }}
                        aria-label={`Select Google Maps correction for ${hotel.name}`}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {hotel.hotelCode || hotel.id}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {hotel.name}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {hotel.city}, {hotel.country}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Current Address: {hotel.address}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {row.status === 'pending' && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[11px] font-semibold">
                        Ready to check
                      </span>
                    )}
                    {row.status === 'checking' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Checking...</span>
                      </span>
                    )}
                    {row.status === 'matched' && diff && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          diff.needsCorrection
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                            : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                        }`}
                      >
                        {diff.needsCorrection ? (
                          <span>Correction Suggested</span>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Exact Match</span>
                          </>
                        )}
                      </span>
                    )}
                    {row.status === 'not_found' && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[11px] font-semibold">
                        No exact place match
                      </span>
                    )}
                    {row.status === 'error' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                        {row.errorMessage || 'Lookup Error'}
                      </span>
                    )}

                    {row.editable && (
                      <button
                        type="button"
                        onClick={() => onInspectHotelInEditor(hotel)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Pick / Map Preview
                      </button>
                    )}
                  </div>
                </div>

                {diff && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950/60 p-2.5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          Google Maps Verified Name
                        </span>
                        {row.editable && diff.nameChanged && (
                          <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.applyName}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setRows((prev) =>
                                  prev.map((r, rIdx) =>
                                    rIdx === idx
                                      ? {
                                          ...r,
                                          applyName: checked,
                                          selected: checked || r.applyAddress,
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                            />
                            <span>Update Name</span>
                          </label>
                        )}
                      </div>
                      <div
                        className={`font-bold ${
                          diff.nameChanged
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {diff.suggestedName}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950/60 p-2.5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          Google Maps Formatted Address
                        </span>
                        <div className="flex items-center gap-2">
                          {diff.googleMapsUri && (
                            <a
                              href={diff.googleMapsUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                            >
                              <span>Map</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {row.editable && diff.addressChanged && (
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={row.applyAddress}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setRows((prev) =>
                                    prev.map((r, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...r,
                                            applyAddress: checked,
                                            selected: r.applyName || checked,
                                          }
                                        : r
                                    )
                                  );
                                }}
                                className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                              />
                              <span>Update Address</span>
                            </label>
                          )}
                        </div>
                      </div>
                      <div
                        className={`font-medium ${
                          diff.addressChanged
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {diff.suggestedAddress}
                      </div>
                    </div>
                  </div>
                )}

                {!row.editable && diff?.needsCorrection && (
                  <div className="text-[11px] text-slate-400">
                    Read-only for your account (managed by {hotel.managedBy || hotel.recommendedMarketManager || 'another Market Manager'}).
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/90">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Corrections apply only to checked rows that you are authorized to manage.
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={selectedEditableRows.length === 0}
            onClick={handleApplySelected}
            data-testid="gmaps-apply-batch-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              Apply Selected Corrections ({selectedEditableRows.length})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const GoogleMapsBatchVerifyModal: React.FC<GoogleMapsBatchVerifyModalProps> = ({
  isOpen,
  ...props
}) => {
  const { isMapsConfigured } = useGoogleMapsConfig();

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmaps-batch-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      {isMapsConfigured ? (
        <BatchVerifyModalSdkBody {...props} />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 id="gmaps-batch-modal-title" className="text-sm font-bold">
                Google Maps API Key Required
              </h3>
            </div>
            <button
              type="button"
              onClick={props.onClose}
              aria-label="Close modal"
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Configure <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in the environment to verify and correct hotel names and addresses from Google Maps Places API (New).
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={props.onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
