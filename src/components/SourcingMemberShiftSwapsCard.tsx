import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { getMemberShiftSwapDashboardData } from '../utils/shiftSwapDashboard.ts';

interface SourcingMemberShiftSwapsCardProps {
  onOpenSwapDesk: () => void;
}

export const SourcingMemberShiftSwapsCard: React.FC<SourcingMemberShiftSwapsCardProps> = ({
  onOpenSwapDesk,
}) => {
  const {
    currentUser,
    shiftSwapRequests,
    respondToShiftSwapAsColleague,
  } = useCRM();

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const dashboardData = useMemo(
    () => getMemberShiftSwapDashboardData(shiftSwapRequests || [], currentUser),
    [shiftSwapRequests, currentUser]
  );

  if (!dashboardData.shouldShow || !currentUser) {
    return null;
  }

  return (
    <section
      aria-label="My Shift Swap Requests"
      className="bg-white dark:bg-[#111113] rounded-2xl border border-[#c59b27]/45 shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-black via-[#14120e] to-black border-b border-[#c59b27]/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#c59b27]/20 border border-[#c59b27]/45 flex items-center justify-center text-[#dfb746] shrink-0">
            <ArrowRightLeft className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-white tracking-tight">
                My Shift Swap Requests ({dashboardData.entries.length})
              </h3>
              {dashboardData.actionRequiredCount > 0 && (
                <span className="text-[10px] font-black bg-amber-500 text-black px-2 py-0.5 rounded-full animate-pulse">
                  {dashboardData.actionRequiredCount} Action Needed
                </span>
              )}
              {dashboardData.awaitingSupervisorCount > 0 && (
                <span className="text-[10px] font-bold bg-[#c59b27]/20 text-[#dfb746] border border-[#c59b27]/40 px-2 py-0.5 rounded-full">
                  {dashboardData.awaitingSupervisorCount} Awaiting Supervision
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-300 mt-0.5">
              Shift exchange requests involving <strong>{currentUser.name}</strong> (requested with you or sent by you).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSwapDesk}
          className="text-xs px-3 py-1.5 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-extrabold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          <span>Open Duty &amp; Swap Desk</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-5 py-2.5 text-xs font-bold flex items-center justify-between border-b ${
            feedback.type === 'success'
              ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60'
              : 'bg-rose-950/70 text-rose-300 border-rose-800/60'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Involved Swap Entries */}
      <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {dashboardData.entries.map(({ swap, involvement, canColleagueAct }) => {
          const isPendingColleague = swap.status === 'pending_colleague_approval';
          const isPendingSupervisor = swap.status === 'pending_supervisor_approval';
          const isColleagueRejected = swap.status === 'colleague_rejected';
          const isSupervisorApproved = swap.status === 'supervisor_approved';
          const isSupervisorRejected = swap.status === 'supervisor_rejected';

          return (
            <div key={swap.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-neutral-50/70 dark:hover:bg-black/30 transition">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                        involvement === 'target_colleague'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40'
                      }`}
                    >
                      {involvement === 'target_colleague' ? 'Requested With You' : 'Sent by You'}
                    </span>
                    <span className="text-xs font-extrabold text-neutral-900 dark:text-white">
                      {swap.requesterName}
                    </span>
                    <span className="text-[11px] text-neutral-500">wants to swap with</span>
                    <span className="text-xs font-extrabold text-[#a9801a] dark:text-[#dfb746]">
                      {swap.targetColleagueName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-300">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Calendar className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>Swap Date:</span>
                      <span className="font-mono font-bold text-neutral-900 dark:text-white">{swap.swapDate}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-neutral-400" />
                      <span>{swap.requesterName}: {swap.requesterCurrentShift}</span>
                      <span className="text-[#c59b27] font-bold mx-0.5">&harr;</span>
                      <span>{swap.targetColleagueName}: {swap.targetCurrentShift}</span>
                    </span>
                  </div>
                </div>

                {/* 2-Step Approval Badges */}
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
                    <span className="text-neutral-500 dark:text-neutral-400">Step 1:</span>
                    {isPendingColleague && (
                      <span className="text-amber-600 dark:text-amber-400 font-black">
                        {canColleagueAct ? 'Your Approval Needed' : `Awaiting ${swap.targetColleagueName}`}
                      </span>
                    )}
                    {(isPendingSupervisor || isSupervisorApproved) && (
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-bold">
                        <Check className="w-3 h-3" /> Colleague Agreed
                      </span>
                    )}
                    {isColleagueRejected && (
                      <span className="text-rose-600 dark:text-rose-400 font-bold">Colleague Declined</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
                    <span className="text-neutral-500 dark:text-neutral-400">Step 2:</span>
                    {isPendingColleague && (
                      <span className="text-neutral-400 italic">Locked (Awaiting Step 1)</span>
                    )}
                    {isPendingSupervisor && (
                      <span className="text-[#a9801a] dark:text-[#dfb746] font-black">
                        Awaiting Supervision
                      </span>
                    )}
                    {isSupervisorApproved && (
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Approved &amp; Updated
                      </span>
                    )}
                    {isSupervisorRejected && (
                      <span className="text-rose-600 dark:text-rose-400 font-bold">Supervisor Declined</span>
                    )}
                    {isColleagueRejected && (
                      <span className="text-neutral-400">Cancelled</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Reason + Direct Colleague Action Buttons */}
              <div className="bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="text-neutral-700 dark:text-neutral-300">
                  <span className="font-bold text-neutral-500 dark:text-neutral-400">Reason: </span>
                  <span>{swap.reason}</span>
                  {swap.colleagueRemarks && (
                    <span className="ml-2 text-[11px] text-amber-600 dark:text-amber-300 italic">
                      &bull; {swap.colleagueRemarks}
                    </span>
                  )}
                  {swap.supervisorRemarks && (
                    <span className="ml-2 text-[11px] text-emerald-600 dark:text-emerald-300 italic">
                      &bull; {swap.supervisorRemarks}
                    </span>
                  )}
                </div>

                {canColleagueAct ? (
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        respondToShiftSwapAsColleague(swap.id, true, `Approved by ${currentUser.name}`);
                        setFeedback({
                          type: 'success',
                          message: `Swap ${swap.swapDate} agreed by ${currentUser.name} and forwarded to Sourcing Supervision.`,
                        });
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Agree to Swap</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        respondToShiftSwapAsColleague(swap.id, false, `Declined by ${currentUser.name}`);
                        setFeedback({
                          type: 'error',
                          message: `Shift swap request for ${swap.swapDate} declined by ${currentUser.name}.`,
                        });
                      }}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                ) : isPendingSupervisor ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 shrink-0">
                    <Lock className="w-3.5 h-3.5 text-[#c59b27]" />
                    <span>Awaiting Sourcing Supervision final approval</span>
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
