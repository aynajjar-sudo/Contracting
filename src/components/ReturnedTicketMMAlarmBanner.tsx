import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Send, 
  CheckCircle2, 
  Building, 
  MapPin, 
  X, 
  CornerUpLeft, 
  FileText, 
  ShieldCheck, 
  MessageSquare,
  Clock,
  ArrowRight,
  BellRing
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { ContractPromotionItem, MissingPointInquiry } from '../types/crm.ts';
import { getMarketManagerAlerts } from '../utils/missingPointsUtils.ts';

interface ReturnedTicketMMAlarmBannerProps {
  onSelectContract?: (contractId: string) => void;
}

export const ReturnedTicketMMAlarmBanner: React.FC<ReturnedTicketMMAlarmBannerProps> = ({
  onSelectContract
}) => {
  const { 
    currentUser, 
    contracts, 
    submitMarketManagerFeedback,
    setShowMMReturnAlertModal
  } = useCRM();

  const [selectedTicketForFeedback, setSelectedTicketForFeedback] = useState<{
    contract: ContractPromotionItem;
    inquiry: MissingPointInquiry;
  } | null>(null);

  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Action Required banner is strictly for Market Managers (and Sourcing Leadership oversight) - never Head of Contracting
  if (currentUser?.role === 'head_of_contracting') return null;

  // Strict supervision-gated MM alerts: returns [] for DE/QC specialists
  const returnedAlerts = getMarketManagerAlerts(contracts, currentUser);

  if (returnedAlerts.length === 0 && !successToast) return null;

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketForFeedback) return;
    if (!feedbackNotes.trim()) {
      return;
    }

    const { contract, inquiry } = selectedTicketForFeedback;

    // Send back to Sourcing Team through Sourcing Supervision!
    submitMarketManagerFeedback(contract.id, inquiry.id, feedbackNotes.trim());

    setSuccessToast(
      `Feedback for "${contract.hotelName}" submitted back to Sourcing Supervision (Youssef Ahmed & Karim Khamis) for reassignment.`
    );
    setSelectedTicketForFeedback(null);
    setFeedbackNotes('');

    setTimeout(() => {
      setSuccessToast(null);
    }, 5000);
  };

  return (
    <div className="space-y-3">
      {/* Toast Confirmation */}
      {successToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-400 dark:border-emerald-500/60 text-emerald-900 dark:text-emerald-200 text-xs flex items-center justify-between gap-3 shadow-lg animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-bold">{successToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-950 dark:text-emerald-400 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Returned Tickets Alarm Cards */}
      {returnedAlerts.length > 0 && (
        <div className="bg-gradient-to-r from-rose-50 via-red-50 to-white dark:from-rose-950/60 dark:via-red-950/45 dark:to-neutral-950 border-2 border-rose-300 dark:border-rose-500/80 rounded-2xl p-4 text-neutral-900 dark:text-white shadow-sm dark:shadow-[0_0_20px_rgba(239,68,68,0.2)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black shadow-md shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white px-2.5 py-0.5 rounded-full">
                    ACTION REQUIRED &bull; RETURNED TICKET ALERT
                  </span>
                  <span className="text-xs text-rose-700 dark:text-rose-300 font-bold">
                    {returnedAlerts.length} Supervision-Approved Ticket{returnedAlerts.length === 1 ? '' : 's'} Returned to MM
                  </span>
                </div>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white mt-1">
                  Sourcing Supervision Approved Ticket Return for Missing Conditions
                </h3>
                <p className="text-xs text-rose-800 dark:text-rose-200/90 max-w-3xl mt-0.5">
                  The Sourcing loading team identified missing contract checklist conditions and Sourcing Supervision (Youssef Ahmed / Karim Khamis) approved returning this ticket to the Market Manager. Submit feedback to route back to Sourcing Supervision for reassignment.
                </p>
              </div>
            </div>

            <div className="text-xs shrink-0 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMMReturnAlertModal(true)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Open Alert Popup</span>
              </button>
              <span className="text-[11px] font-mono text-rose-700 dark:text-rose-300 bg-white/90 dark:bg-black/40 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800">
                Route: MM &rarr; Sourcing Supervision &rarr; Specialist
              </span>
            </div>
          </div>

          {/* List of returned tickets */}
          <div className="mt-3.5 pt-3 border-t border-rose-200 dark:border-rose-900/60 grid grid-cols-1 md:grid-cols-2 gap-3">
            {returnedAlerts.map(({ contract: ticket, inquiry }) => {
              return (
                <div
                  key={`${ticket.id}-${inquiry.id}`}
                  className="bg-white dark:bg-black/60 border border-rose-200 dark:border-rose-800/80 rounded-xl p-3.5 space-y-2 hover:border-rose-400 dark:hover:border-rose-600 transition shadow-xs dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">
                        MM: {ticket.contractingOwner}
                      </div>
                      <h4 className="font-bold text-xs text-neutral-900 dark:text-white">
                        {ticket.title}
                      </h4>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {ticket.hotelName} ({ticket.destinationCountry})
                      </div>
                    </div>

                    <span className="text-[10px] bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 px-2 py-0.5 rounded font-black shrink-0">
                      Returned to MM
                    </span>
                  </div>

                  {/* Missing Points Box */}
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] space-y-1">
                    <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1">
                      <CornerUpLeft className="w-3 h-3" />
                      <span>Returned By: {inquiry.sentBy}</span>
                    </div>
                    {inquiry.supervisionApprovedBy && (
                      <div className="text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
                        &bull; Supervision Approved By: {inquiry.supervisionApprovedBy}
                      </div>
                    )}
                    <div className="text-neutral-700 dark:text-neutral-300 text-[11px] italic">
                      "{inquiry.inquiryNotes}"
                    </div>
                    {inquiry.missingPoints && inquiry.missingPoints.length > 0 && (
                      <ul className="list-disc list-inside text-[10px] text-rose-800 dark:text-rose-200 mt-1">
                        {inquiry.missingPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    {onSelectContract && (
                      <button
                        type="button"
                        onClick={() => onSelectContract(ticket.id)}
                        className="text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white text-[11px] font-bold underline cursor-pointer"
                      >
                        View Full Details
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedTicketForFeedback({ contract: ticket, inquiry })}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold transition shadow-md flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Respond &amp; Send Feedback</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MM FEEDBACK MODAL */}
      {selectedTicketForFeedback && (
        <div className="fixed inset-0 z-[110] overflow-y-auto bg-neutral-900/50 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
          <div 
            className="w-full max-w-2xl bg-white dark:bg-neutral-900 border border-rose-300 dark:border-rose-500/70 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-neutral-900 dark:text-neutral-100"
            role="dialog"
            aria-modal="true"
            aria-label="Market Manager Feedback Form"
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-rose-50 via-white to-rose-50 dark:from-neutral-950 dark:via-rose-950/70 dark:to-neutral-950 p-5 border-b border-rose-200 dark:border-rose-800 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black shadow-md shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-500/20 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-500/30">
                    Route Back Through Sourcing Supervision
                  </span>
                  <h3 className="text-base font-extrabold text-neutral-900 dark:text-white mt-1">
                    Market Manager Commercial Feedback
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {selectedTicketForFeedback.contract.hotelName} &bull; {selectedTicketForFeedback.contract.destinationCountry}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTicketForFeedback(null)}
                aria-label="Close Market Manager feedback form"
                className="p-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitFeedback} className="p-5 sm:p-6 space-y-4 text-xs">
              {/* Sourcing Inquiry Summary */}
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-rose-200 dark:border-rose-900/50 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
                  <span>Inquiry from: <strong className="text-neutral-900 dark:text-neutral-200">{selectedTicketForFeedback.inquiry.sentBy}</strong></span>
                  {selectedTicketForFeedback.inquiry.supervisionApprovedBy && (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">Approved by: {selectedTicketForFeedback.inquiry.supervisionApprovedBy}</span>
                  )}
                </div>
                <div className="text-xs text-neutral-900 dark:text-white font-medium bg-white dark:bg-black/40 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  "{selectedTicketForFeedback.inquiry.inquiryNotes}"
                </div>
                {selectedTicketForFeedback.inquiry.missingPoints?.length > 0 && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-neutral-600 dark:text-neutral-400 block mb-1">Missing Points Specified:</span>
                    <ul className="list-disc list-inside text-rose-700 dark:text-rose-300 text-[11px] space-y-0.5">
                      {selectedTicketForFeedback.inquiry.missingPoints.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* MM Clarification Textarea */}
              <div className="space-y-1.5">
                <label className="font-bold text-neutral-900 dark:text-white text-xs block">
                  Market Manager Clarification &amp; Commercial Instructions:
                </label>
                <textarea
                  rows={4}
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="e.g. Environmental fees confirmed as $4.20/night payable directly at check-in; rate plan amended to include BB; allotments confirmed as Free Sale with 3-day cut-off."
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 focus:border-[#c59b27] dark:focus:border-[#dfb746] rounded-xl p-3 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-hidden"
                  required
                />
              </div>

              {/* Protocol Notice */}
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-blue-900 dark:text-blue-200 text-[11px] space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Sourcing Supervision Reassignment Gate</span>
                </div>
                <p>
                  Per operational policy, your feedback will be routed back to <strong>Sourcing Supervision (Youssef Ahmed &amp; Karim Khamis)</strong>. Supervision will review your commercial feedback and assign this ticket to either the same sourcing specialist or a new team member.
                </p>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedTicketForFeedback(null)}
                  className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black font-extrabold hover:brightness-110 transition shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send to Sourcing Supervision</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
