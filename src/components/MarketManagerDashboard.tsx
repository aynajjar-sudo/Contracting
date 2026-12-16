import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  Plus,
  Radio,
  Search,
  Sparkles,
  UserCheck,
  Workflow,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import { SlaRowCountdownTimer } from './SlaTicketTimerBadge.tsx';
import {
  computeMMDashboardStats,
  filterMMDashboardTickets,
  getMMOwnContracts,
  getTicketProcessSummary,
  type MMDealTypeFilter,
  type MMStageBucketFilter,
} from '../utils/mmDashboardUtils.ts';

interface MarketManagerDashboardProps {
  onSelectContract: (id: string) => void;
  onOpenNewContract: () => void;
}

export const MarketManagerDashboard: React.FC<MarketManagerDashboardProps> = ({
  onSelectContract,
  onOpenNewContract,
}) => {
  const { currentUser, contracts, searchQuery } = useCRM();

  const [dealTypeFilter, setDealTypeFilter] = useState<MMDealTypeFilter>('all');
  const [stageBucketFilter, setStageBucketFilter] = useState<MMStageBucketFilter>('all');
  const [localSearch, setLocalSearch] = useState('');

  // Strict personal portfolio: ONLY contracts/promotions owned or approached by this MM
  const ownContracts = useMemo(
    () => getMMOwnContracts(contracts, currentUser),
    [contracts, currentUser]
  );

  const stats = useMemo(
    () => computeMMDashboardStats(ownContracts, currentUser),
    [ownContracts, currentUser]
  );

  const combinedSearch = (localSearch || searchQuery).trim();

  const filteredTickets = useMemo(() => {
    const list = filterMMDashboardTickets(ownContracts, {
      dealTypeFilter,
      stageBucketFilter,
      searchQuery: combinedSearch,
    });
    // Prioritize supervision-approved MM clarification tickets, then active processing, then live
    return [...list].sort((a, b) => {
      const sumA = getTicketProcessSummary(a);
      const sumB = getTicketProcessSummary(b);
      if (sumA.hasMMClarificationRequired !== sumB.hasMMClarificationRequired) {
        return sumA.hasMMClarificationRequired ? -1 : 1;
      }
      if (a.stage === 'live_on_platform' && b.stage !== 'live_on_platform') return 1;
      if (a.stage !== 'live_on_platform' && b.stage === 'live_on_platform') return -1;
      return (b.approachedDate || '').localeCompare(a.approachedDate || '');
    });
  }, [ownContracts, dealTypeFilter, stageBucketFilter, combinedSearch]);

  const countriesSummary =
    currentUser?.assignedCountries && currentUser.assignedCountries.length > 0
      ? currentUser.assignedCountries.join(' · ')
      : currentUser?.region || 'Assigned Territory';

  return (
    <div className="space-y-5" data-testid="mm-personal-dashboard">
      {/* Personal MM Identity & Monthly Quota Banner */}
      <section className="bg-gradient-to-r from-black via-[#14120e] to-black border border-[#c59b27]/40 rounded-2xl p-5 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5 min-w-0">
            <StaffAvatar
              name={currentUser?.name}
              role={currentUser?.role}
              staffColorHex={currentUser?.staffColorHex}
              size="lg"
              showOnlineDot
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#dfb746]">
                <span>My Commercial Portfolio</span>
                <span className="text-neutral-600">&bull;</span>
                <span className="text-neutral-300 font-semibold normal-case tracking-normal">
                  Private MM Workspace ({currentUser?.name} Only)
                </span>
              </div>
              <h2 className="text-xl font-black tracking-tight text-white truncate">
                {currentUser?.name} &mdash; Live Ticket Process Tracker
              </h2>
              <p className="text-xs text-neutral-300 truncate">
                {currentUser?.title || 'Market Manager'} &middot; {countriesSummary}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
            {/* Personal Monthly Quota Meter */}
            <div className="bg-[#0c0c0e] border border-[#c59b27]/30 rounded-xl px-4 py-2.5 min-w-[210px]">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-neutral-400 font-semibold">Monthly Deal Target</span>
                <span className="font-mono font-black text-[#dfb746]">
                  {stats.totalOwnDeals} / {stats.monthlyTarget} ({stats.quotaProgressPercent}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-neutral-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] transition-all duration-300"
                  style={{ width: `${stats.quotaProgressPercent}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenNewContract}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Contract / Promo</span>
            </button>
          </div>
        </div>
      </section>

      {/* Personal Stats Strip (Own Tickets Only) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            My Active Deals
          </div>
          <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1">
            {stats.totalOwnDeals}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {stats.contractsCount} Contracts &middot; {stats.promotionsCount} Promos
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            In Sourcing (L1)
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-[#dfb746] mt-1">
            {stats.approachedCount + stats.inSourcingCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Supervision &amp; Data Entry
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            In QC Audit (L2)
          </div>
          <div className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1">
            {stats.inQcCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Maker-Checker Review
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Set LIVE
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.liveCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Bookable on Platform
          </div>
        </div>

        <div
          className={`col-span-2 sm:col-span-1 rounded-xl p-4 border ${
            stats.actionRequiredCount > 0
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
              : 'bg-white dark:bg-[#111113] border-neutral-200 dark:border-neutral-800'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Clarification Needed
          </div>
          <div
            className={`text-2xl font-black mt-1 ${
              stats.actionRequiredCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-neutral-900 dark:text-white'
            }`}
          >
            {stats.actionRequiredCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Supervision-Approved Returns
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Deal Type Filter */}
          <div className="inline-flex items-center bg-neutral-100 dark:bg-black p-1 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-bold">
            {(
              [
                { id: 'all', label: `All (${stats.totalOwnDeals})` },
                { id: 'contract', label: `Contracts (${stats.contractsCount})` },
                { id: 'promotion', label: `Promotions (${stats.promotionsCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDealTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  dealTypeFilter === opt.id
                    ? 'bg-[#c59b27] text-black font-black shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Stage Bucket Filter */}
          <div className="inline-flex flex-wrap items-center gap-1 text-xs font-semibold">
            {(
              [
                { id: 'all', label: 'All Stages' },
                { id: 'in_sourcing', label: 'In Sourcing / L1' },
                { id: 'in_qc', label: 'In QC Audit' },
                { id: 'live', label: 'Set LIVE' },
                ...(stats.actionRequiredCount > 0
                  ? [{ id: 'action_needed' as const, label: `Action Needed (${stats.actionRequiredCount})` }]
                  : []),
              ] as const
            ).map((stageOpt) => (
              <button
                key={stageOpt.id}
                type="button"
                onClick={() => setStageBucketFilter(stageOpt.id)}
                className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
                  stageBucketFilter === stageOpt.id
                    ? 'bg-black text-[#dfb746] border-[#c59b27]/60 font-bold'
                    : 'bg-neutral-50 dark:bg-[#17171a] text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {stageOpt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scoped Search */}
        <div className="relative min-w-[240px] lg:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter your hotels, cities, deals..."
            className="w-full bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-[#c59b27]"
          />
        </div>
      </section>

      {/* Tickets Live 6-Stage Process List */}
      {filteredTickets.length === 0 ? (
        <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#c59b27]/15 border border-[#c59b27]/30 text-[#c59b27] flex items-center justify-center mx-auto">
            <FileSignature className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black text-neutral-900 dark:text-white">
            {ownContracts.length === 0
              ? `No contracts or promotions submitted yet under ${currentUser?.name}`
              : 'No matching deals for the active filter'}
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            {ownContracts.length === 0
              ? 'Only your own approached contracts and promotions appear here. Submit a new deal to track its 6-stage sourcing and QC progress.'
              : 'Try resetting your stage or type filter to inspect your submitted contracts and promotions.'}
          </p>
          <div className="pt-2 flex items-center justify-center gap-2">
            {ownContracts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDealTypeFilter('all');
                  setStageBucketFilter('all');
                  setLocalSearch('');
                }}
                className="px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewContract}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black text-xs font-black flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>+ New Contract / Promo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredTickets.map((ticket) => {
            const summary = getTicketProcessSummary(ticket);
            const isPromo = summary.dealCategory === 'Promotion';
            const isLive = ticket.stage === 'live_on_platform';

            return (
              <article
                key={ticket.id}
                data-testid={`mm-ticket-card-${ticket.id}`}
                className={`bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 border transition shadow-xs space-y-4 ${
                  summary.hasMMClarificationRequired
                    ? 'border-rose-500/70 ring-1 ring-rose-500/20'
                    : isLive
                    ? 'border-emerald-500/40'
                    : 'border-neutral-200 dark:border-[#c59b27]/25 hover:border-[#c59b27]/60'
                }`}
              >
                {/* Ticket Header */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          isPromo
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                        }`}
                      >
                        {summary.dealCategory}
                      </span>

                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          summary.hasMMClarificationRequired
                            ? 'bg-rose-600 text-white'
                            : isLive
                            ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                            : 'bg-[#c59b27]/15 text-[#a9801a] dark:text-[#dfb746] border border-[#c59b27]/40'
                        }`}
                      >
                        {summary.currentStageLabel}
                      </span>

                      <SlaRowCountdownTimer ticket={ticket} />
                    </div>

                    <h3 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#c59b27] shrink-0" />
                      <span className="truncate">{ticket.hotelName}</span>
                    </h3>

                    {/* Static metadata with clean typographic middots */}
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {ticket.destinationCity}, {ticket.destinationCountry}
                      {' · '}
                      {ticket.contractType.replace(/_/g, ' ')}
                      {' · '}
                      {ticket.currency || 'USD'}
                      {' · '}
                      Valid {ticket.validFrom} to {ticket.validTo}
                    </p>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right hidden sm:block">
                      <div className="text-[11px] font-semibold text-neutral-400">
                        Active Desk
                      </div>
                      <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-end gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-[#c59b27]" />
                        <span>{summary.activeHandlerLabel}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectContract(ticket.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        summary.hasMMClarificationRequired
                          ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm'
                          : 'bg-black hover:bg-neutral-900 text-[#dfb746] border border-[#c59b27]/40'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>
                        {summary.hasMMClarificationRequired
                          ? 'Reply to Missing Points'
                          : 'Inspect Ticket Process'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Supervision-Approved Return Clarification Banner (If Applicable) */}
                {summary.hasMMClarificationRequired && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-black block">
                          Supervision Approved Return ({summary.clarificationApprovedBy || 'Sourcing Supervision'})
                        </span>
                        <span className="text-rose-700 dark:text-rose-300">
                          Missing: {summary.clarificationMissingPoints.join(', ')}
                          {summary.clarificationNotes ? ` — "${summary.clarificationNotes}"` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 6-Stage Horizontal Process Progress Stepper */}
                <div className="bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-neutral-800 dark:text-neutral-200">
                      <Workflow className="w-3.5 h-3.5 text-[#c59b27]" />
                      <span>{summary.processDetailLabel}</span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                      DE Tasks {summary.dataEntryCompletedTasks}/{summary.dataEntryTotalTasks}
                      {' · '}
                      QC Checks {summary.qcPassedCount}/{summary.qcTotalChecks}
                      {' · '}
                      <span className="font-bold text-[#c59b27] dark:text-[#dfb746]">
                        {summary.progressPercent}%
                      </span>
                    </div>
                  </div>

                  {/* Stepper Nodes */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {summary.steps.map((step) => {
                      const isDone = step.status === 'completed';
                      const isCurrent = step.status === 'current';
                      const isAttention = step.status === 'attention';

                      return (
                        <div
                          key={step.id}
                          className={`rounded-lg px-2.5 py-2 border text-left transition ${
                            isDone
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                              : isAttention
                              ? 'bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-300'
                              : isCurrent
                              ? 'bg-[#c59b27]/15 border-[#c59b27]/60 text-neutral-900 dark:text-[#dfb746]'
                              : 'bg-white/60 dark:bg-[#111113] border-neutral-200 dark:border-neutral-800 text-neutral-400 dark:text-neutral-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-black">
                            <span className="truncate">{step.shortLabel}</span>
                            {isDone ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : isAttention ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            ) : isCurrent ? (
                              isLive ? (
                                <Radio className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-[#dfb746] shrink-0" />
                              )
                            ) : (
                              <ArrowRight className="w-3 h-3 opacity-40 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] opacity-80 truncate mt-0.5">
                            {step.deskLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
