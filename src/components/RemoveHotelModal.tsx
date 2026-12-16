import React, { useState, useEffect } from 'react';
import { Trash2, X, AlertTriangle, Building2, Calendar, UserCheck, Hash } from 'lucide-react';
import type { HotelAccount } from '../types/crm.ts';
import { validateRemovalReason, formatMonthKeyLabel, getCurrentMonthKey } from '../utils/lostHotels.ts';

interface RemoveHotelModalProps {
  hotel: HotelAccount | null;
  onClose: () => void;
  onConfirmRemove: (hotelId: string, reason: string) => { success: boolean; error?: string };
}

export const RemoveHotelModal: React.FC<RemoveHotelModalProps> = ({
  hotel,
  onClose,
  onConfirmRemove,
}) => {
  const [reason, setReason] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setReason('');
    setErrorMessage(null);
  }, [hotel?.id]);

  if (!hotel) return null;

  const currentMonthLabel = formatMonthKeyLabel(getCurrentMonthKey());
  const displayManager = hotel.managedBy || hotel.recommendedMarketManager || 'Unassigned';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateRemovalReason(reason);
    if (!check.valid) {
      setErrorMessage(check.error || 'Explanation is mandatory.');
      return;
    }

    const res = onConfirmRemove(hotel.id, check.trimmed);
    if (!res.success) {
      setErrorMessage(res.error || 'Failed to remove hotel from contracted properties.');
      return;
    }

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-hotel-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-rose-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-6">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-500/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="remove-hotel-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Remove Property from Contracted List
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Logged automatically in Monthly Lost Hotels Report ({currentMonthLabel})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close remove property modal"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
          {/* Property Summary Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Hash className="w-3 h-3" />
                  <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                    {hotel.hotelCode || 'NO CODE'}
                  </span>
                  <span>·</span>
                  <span>
                    {hotel.city}, {hotel.country}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{hotel.name}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">
                  Managed By: <strong className="text-slate-900 dark:text-white">{displayManager}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">
                  {hotel.contractStartDate || '—'} → {hotel.contractEndDate || '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Warning notice */}
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              Confirming removal will delete this hotel from active <strong>Contracted Properties</strong> and record it under <strong>{currentMonthLabel}</strong> in the Lost Hotels Report with your explanation.
            </span>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
            >
              {errorMessage}
            </div>
          )}

          {/* Mandatory Free-Text Explanation */}
          <div className="space-y-1.5">
            <label
              htmlFor="remove-hotel-reason"
              className="block text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              Reason for Removing Hotel from Contracted List{' '}
              <span className="text-rose-500" aria-hidden="true">*</span>
              <span className="ml-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                (Mandatory)
              </span>
            </label>
            <textarea
              id="remove-hotel-reason"
              rows={4}
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Explain why this property must be removed (e.g., declined renewal terms, closed for renovation, uncompetitive net rates, repeated stop-sell breach)..."
              className={`w-full rounded-xl px-3 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 border focus:outline-none focus:ring-2 ${
                errorMessage
                  ? 'border-rose-500 focus:ring-rose-500'
                  : 'border-slate-300 dark:border-slate-700 focus:ring-rose-500'
              }`}
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
              <span>Minimum 5 characters required</span>
              <span>{reason.trim().length} characters</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Confirm Removal &amp; Log Report</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
