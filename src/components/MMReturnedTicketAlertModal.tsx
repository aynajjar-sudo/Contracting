import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Building,
  CheckCircle2,
  CornerUpLeft,
  ExternalLink,
  MapPin,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { getMarketManagerAlerts } from '../utils/missingPointsUtils.ts';

interface MMReturnedTicketAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectContract?: (contractId: string) => void;
}

export const MMReturnedTicketAlertModal: React.FC<MMReturnedTicketAlertModalProps> = ({
  isOpen,
  onClose,
  onSelectContract,
}) => {
  const {
    currentUser,
    contracts,
    dismissMMReturnAlert,
    submitMarketManagerFeedback,
  } = useCRM();

  const [selectedMMFilter, setSelectedMMFilter] = useState<string>('all');
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [submittedBanner, setSubmittedBanner] = useState<string | null>(null);

  const isMarketManager = currentUser?.role === 'contracting';
  const allAlerts = useMemo(
    () => getMarketManagerAlerts(contracts, currentUser),
    [contracts, currentUser]
  );

  const filteredAlerts = useMemo(() => {
    if (isMarketManager || selectedMMFilter === 'all') return allAlerts;
    return allAlerts.filter((a) => a.contract.contractingOwner === selectedMMFilter);
  }, [allAlerts, isMarketManager, selectedMMFilter]);

  const distinctMMNames = useMemo(
    () => Array.from(new Set(allAlerts.map((a) => a.contract.contractingOwner))),
    [allAlerts]
  );

  if (!isOpen) return null;

  const handleSubmitClarification = (
    contractId: string,
    inquiryId: string,
    hotelName: string
  ) => {
    const note = (feedbackMap[inquiryId] || '').trim();
    if (!note) return;

    submitMarketManagerFeedback(contractId, inquiryId, note);
    setFeedbackMap((prev) => {
      const next = { ...prev };
      delete next[inquiryId];
      return next;
    });
    setSubmittedBanner(
      `Clarification for "${hotelName}" sent to Sourcing Supervision (Youssef Ahmed & Karim Khamis) for specialist reassignment.`
    );
    setTimeout(() => {
      setSubmittedBanner(null);
    }, 5000);
  };

  return (
    <div className="fixed inset-0 z-[105] overflow-y-auto bg-neutral-900/50 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div
        className="w-full max-w-4xl bg-white dark:bg-neutral-900 border-2 border-rose-300 dark:border-rose-500/70 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-neutral-900 dark:text-neutral-100 max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        aria-label="Market Manager Returned Ticket Alert"
      >
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-rose-50 via-white to-rose-50 dark:from-neutral-950 dark:via-rose-950/75 dark:to-neutral-950 p-5 sm:p-6 border-b border-rose-200 dark:border-rose-800/70 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 shrink-0">
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40">
                  Supervision-Approved Return Alert
                </span>
                <span className="text-xs font-bold text-[#8c6910] dark:text-amber-300 bg-amber-50 dark:bg-black/50 px-2.5 py-0.5 rounded border border-[#c59b27]/40 dark:border-amber-500/30">
                  {filteredAlerts.length} Ticket{filteredAlerts.length === 1 ? '' : 's'} Awaiting MM Action
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white mt-1 tracking-tight">
                {isMarketManager
                  ? `Action Required (${currentUser.name}): Returned Contract Clarification`
                  : 'Supervision-Approved Tickets Returned to Market Managers'}
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-2xl mt-0.5 leading-relaxed">
                Sourcing Supervision has verified and approved returning these tickets for missing contract conditions. Submit clarification below to route the ticket back to Sourcing Supervision for specialist reassignment.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close MM Returned Ticket Alert"
            className="p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Optional Leadership Filter */}
        {!isMarketManager && distinctMMNames.length > 1 && (
          <div className="px-5 py-3 bg-neutral-50 dark:bg-neutral-950/70 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-neutral-600 dark:text-neutral-400">Filter by Market Manager:</span>
            <select
              value={selectedMMFilter}
              onChange={(e) => setSelectedMMFilter(e.target.value)}
              className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-neutral-900 dark:text-white"
            >
              <option value="all">All Market Managers ({allAlerts.length})</option>
              {distinctMMNames.map((mmName) => (
                <option key={mmName} value={mmName}>
                  {mmName} ({allAlerts.filter((a) => a.contract.contractingOwner === mmName).length})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {submittedBanner && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-400 dark:border-emerald-500/60 text-emerald-900 dark:text-emerald-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-bold">{submittedBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setSubmittedBanner(null)}
                aria-label="Dismiss banner"
                className="text-emerald-700 hover:text-emerald-950 dark:text-emerald-300 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {filteredAlerts.length === 0 ? (
            <div className="text-center py-10 space-y-2 bg-neutral-50 dark:bg-neutral-950/60 rounded-2xl border border-neutral-200 dark:border-neutral-800">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-sm font-extrabold text-neutral-900 dark:text-white">
                All Returned Ticket Alerts Resolved
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
                No supervision-approved returned tickets are currently waiting for Market Manager clarification.
              </p>
            </div>
          ) : (
            filteredAlerts.map(({ contract, inquiry }) => {
              const draftFeedback = feedbackMap[inquiry.id] || '';
              return (
                <div
                  key={`${contract.id}-${inquiry.id}`}
                  className="bg-neutral-50 dark:bg-neutral-950 border border-rose-200 dark:border-rose-700/60 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm dark:shadow-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Approved by Supervision: {inquiry.supervisionApprovedBy}</span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40">
                          Assigned MM: {contract.contractingOwner}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2 pt-0.5">
                        <Building className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746] shrink-0" />
                        <span>{contract.hotelName}</span>
                        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                          &bull; {contract.title}
                        </span>
                      </h3>
                      <div className="text-xs text-neutral-600 dark:text-neutral-400 flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-neutral-500" />
                          {contract.destinationCity}, {contract.destinationCountry}
                        </span>
                        <span className="flex items-center gap-1 text-rose-700 dark:text-rose-300">
                          <CornerUpLeft className="w-3.5 h-3.5" />
                          Returned By: {inquiry.sentBy}
                        </span>
                      </div>
                    </div>

                    {onSelectContract && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectContract(contract.id);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-100 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                        <span>Open Full Ticket</span>
                      </button>
                    )}
                  </div>

                  {/* Missing Points Details */}
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 space-y-2 text-xs">
                    {inquiry.missingPoints && inquiry.missingPoints.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 block mb-1">
                          Missing Conditions Flagged:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {inquiry.missingPoints.map((pt, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded bg-white dark:bg-black/50 border border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200 text-[11px] font-semibold"
                            >
                              {pt}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-neutral-800 dark:text-neutral-200 italic">"{inquiry.inquiryNotes}"</p>
                    {inquiry.supervisionRemarks && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                        Supervisor Note ({inquiry.supervisionApprovedBy}): "{inquiry.supervisionRemarks}"
                      </p>
                    )}
                  </div>

                  {/* Direct MM Clarification Submission */}
                  <div className="space-y-2 pt-1">
                    <label
                      htmlFor={`mm-alert-feedback-${inquiry.id}`}
                      className="text-xs font-bold text-neutral-800 dark:text-neutral-200 block"
                    >
                      Market Manager Clarification &amp; Updated Terms:
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <textarea
                        id={`mm-alert-feedback-${inquiry.id}`}
                        rows={2}
                        value={draftFeedback}
                        onChange={(e) =>
                          setFeedbackMap((prev) => ({
                            ...prev,
                            [inquiry.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter confirmed hotel clarification, amended rates/tax/cutoff, or signed addendum notes..."
                        className="flex-1 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 focus:border-[#c59b27] dark:focus:border-[#dfb746] rounded-xl p-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={!draftFeedback.trim()}
                        onClick={() =>
                          handleSubmitClarification(contract.id, inquiry.id, contract.hotelName)
                        }
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] disabled:opacity-40 disabled:cursor-not-allowed text-black font-extrabold text-xs hover:brightness-110 transition shadow-md flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send to Sourcing Supervision</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-neutral-50 dark:bg-neutral-950 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-neutral-600 dark:text-neutral-400">
            Route: <strong className="text-neutral-900 dark:text-neutral-200">MM Clarification &rarr; Sourcing Supervision &rarr; Specialist Reassignment</strong>
          </span>
          <div className="flex items-center gap-2 ml-auto">
            {filteredAlerts.length > 0 && (
              <button
                type="button"
                onClick={dismissMMReturnAlert}
                className="px-3.5 py-2 rounded-xl bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold transition cursor-pointer"
              >
                Dismiss Popup for Now
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
