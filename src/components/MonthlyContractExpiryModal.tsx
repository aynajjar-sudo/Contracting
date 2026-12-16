import React, { useState, useMemo, useEffect } from 'react';
import {
  Building,
  MapPin,
  FileText,
  CheckCircle2,
  X,
  BellRing,
  RefreshCw,
  Search,
  Mail,
  Phone,
  CalendarClock,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import {
  resolveHotelIdForRenewalNotice,
  type ExpiringNoticeItem,
  type ExpiringSourceType,
  type ExpiryWindowDays,
} from '../utils/contractExpiry.ts';

interface MonthlyContractExpiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectContract?: (contractId: string) => void;
  onApproachRenewal?: (
    hotelId: string | null,
    ownerName: string,
    notice: ExpiringNoticeItem
  ) => void;
}

type SourceFilter = 'all' | ExpiringSourceType;

export const MonthlyContractExpiryModal: React.FC<MonthlyContractExpiryModalProps> = ({
  isOpen,
  onClose,
  onSelectContract,
  onApproachRenewal,
}) => {
  const {
    currentUser,
    hotels,
    getExpiringRenewalNotices,
    setDismissedMonthlyExpiryMonth,
  } = useCRM();

  const now = new Date();
  const currentMonthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const isFirstOfMonth = now.getDate() === 1;

  const isMarketManager = currentUser.role === 'contracting';
  const canFilterManagers = !isMarketManager;

  const [windowDays, setWindowDays] = useState<ExpiryWindowDays>(30);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [selectedMMFilter, setSelectedMMFilter] = useState<string>(
    isMarketManager ? currentUser.name : 'all'
  );
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    setSelectedMMFilter(isMarketManager ? currentUser.name : 'all');
  }, [isMarketManager, currentUser.name]);

  const effectiveMMFilter = isMarketManager ? currentUser.name : selectedMMFilter;

  const baseWindowNotices = useMemo(() => {
    return getExpiringRenewalNotices(
      isMarketManager ? currentUser.name : undefined,
      windowDays
    );
  }, [getExpiringRenewalNotices, isMarketManager, currentUser.name, windowDays]);

  const allExpiringMMs = useMemo(() => {
    if (isMarketManager) return [currentUser.name];
    return Array.from(new Set(baseWindowNotices.map((item) => item.contractingOwner))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [baseWindowNotices, isMarketManager, currentUser.name]);

  const mmScopedNotices = useMemo(() => {
    if (effectiveMMFilter === 'all') return baseWindowNotices;
    return baseWindowNotices.filter((item) => item.contractingOwner === effectiveMMFilter);
  }, [baseWindowNotices, effectiveMMFilter]);

  const sourceCounts = useMemo(() => {
    let existingCount = 0;
    let pipelineCount = 0;
    for (const item of mmScopedNotices) {
      if (item.sourceType === 'existing_property') existingCount += 1;
      else pipelineCount += 1;
    }
    return {
      all: mmScopedNotices.length,
      existing: existingCount,
      pipeline: pipelineCount,
    };
  }, [mmScopedNotices]);

  const filteredNotices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mmScopedNotices.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.hotelName.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.hotelCode || '').toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.contactName.toLowerCase().includes(q) ||
        item.contactEmail.toLowerCase().includes(q) ||
        item.contractingOwner.toLowerCase().includes(q)
      );
    });
  }, [mmScopedNotices, sourceFilter, searchTerm]);

  if (!isOpen) return null;

  const handleDismissForMonth = () => {
    setDismissedMonthlyExpiryMonth(currentMonthKey);
    onClose();
  };

  const getUrgencyBadge = (item: ExpiringNoticeItem) => {
    if (item.daysRemaining < 0) {
      return {
        label: `Expired ${Math.abs(item.daysRemaining)}d ago`,
        classes: 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
      };
    }
    if (item.daysRemaining === 0) {
      return {
        label: 'Expires Today',
        classes: 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
      };
    }
    if (item.daysRemaining <= 15) {
      return {
        label: `Expires in ${item.daysRemaining}d`,
        classes: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35',
      };
    }
    return {
      label: `Expires in ${item.daysRemaining}d`,
      classes: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35',
    };
  };

  const windowLabel =
    windowDays === 30
      ? `${currentMonthName} & Next 30d`
      : `Next ${windowDays} Days`;

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-neutral-900/50 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div
        className="w-full max-w-5xl bg-white dark:bg-neutral-900 border border-[#c59b27]/60 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-neutral-900 dark:text-neutral-100 max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        aria-label="Contract Expirations & Renewal Notice"
      >
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-neutral-50 via-rose-50 to-neutral-50 dark:from-neutral-950 dark:via-rose-950/50 dark:to-neutral-950 p-5 sm:p-6 border-b border-neutral-200 dark:border-neutral-800 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-600/90 text-white flex items-center justify-center shadow-lg shadow-rose-900/20 dark:shadow-rose-900/30 shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40">
                    1st of the Month Automatic Alarm
                  </span>
                  <span className="font-mono font-bold text-[#8c6910] dark:text-amber-300 bg-amber-50 dark:bg-black/40 px-2 py-0.5 rounded border border-[#c59b27]/40 dark:border-amber-500/30">
                    {currentMonthName}
                  </span>
                  {isFirstOfMonth && (
                    <span className="bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 px-2 py-0.5 rounded font-bold">
                      Day 1 Scheduled Alert
                    </span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white mt-1 tracking-tight">
                  Contract Expirations &amp; Renewal Notice
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-3xl mt-0.5 leading-relaxed">
                  Covers both existing contracted properties in Hotels &amp; Properties and active pipeline contracts expiring within the selected renewal window ({windowLabel}).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-neutral-200/80 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white transition cursor-pointer"
              aria-label="Close monthly expiry modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800/80">
            {/* Source Toggle */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSourceFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer tabular-nums ${
                  sourceFilter === 'all'
                    ? 'bg-[#c59b27] text-black'
                    : 'bg-neutral-200/80 text-neutral-700 hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                All ({sourceCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setSourceFilter('existing_property')}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer tabular-nums ${
                  sourceFilter === 'existing_property'
                    ? 'bg-[#c59b27] text-black'
                    : 'bg-neutral-200/80 text-neutral-700 hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                Existing Properties ({sourceCounts.existing})
              </button>
              <button
                type="button"
                onClick={() => setSourceFilter('pipeline_contract')}
                className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer tabular-nums ${
                  sourceFilter === 'pipeline_contract'
                    ? 'bg-[#c59b27] text-black'
                    : 'bg-neutral-200/80 text-neutral-700 hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                Pipeline Contracts ({sourceCounts.pipeline})
              </button>
            </div>

            {/* Renewal Window + Search */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-0.5 text-[11px]">
                <CalendarClock className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746] mx-1.5 shrink-0" />
                {([
                  { days: 30 as ExpiryWindowDays, label: 'This Month & 30d' },
                  { days: 60 as ExpiryWindowDays, label: 'Next 60d' },
                  { days: 90 as ExpiryWindowDays, label: 'Next 90d' },
                ]).map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setWindowDays(opt.days)}
                    className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer whitespace-nowrap ${
                      windowDays === opt.days
                        ? 'bg-amber-100 text-[#8c6910] dark:bg-neutral-800 dark:text-[#dfb746]'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-[200px] sm:w-60">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search hotel, code, city, contact..."
                  aria-label="Search expiring contracts and properties"
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 focus:border-[#c59b27] rounded-lg pl-8 pr-7 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear expiry search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* MM Filter for Leadership */}
          {canFilterManagers && allExpiringMMs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-neutral-600 dark:text-neutral-400 font-semibold mr-1">Market Manager:</span>
              <button
                type="button"
                onClick={() => setSelectedMMFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer tabular-nums ${
                  selectedMMFilter === 'all'
                    ? 'bg-[#c59b27] text-black'
                    : 'bg-neutral-200/80 text-neutral-700 hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                All ({baseWindowNotices.length})
              </button>
              {allExpiringMMs.map((mm) => {
                const count = baseWindowNotices.filter((c) => c.contractingOwner === mm).length;
                return (
                  <button
                    key={mm}
                    type="button"
                    onClick={() => setSelectedMMFilter(mm)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer tabular-nums ${
                      selectedMMFilter === mm
                        ? 'bg-[#c59b27] text-black'
                        : 'bg-neutral-200/80 text-neutral-700 hover:text-neutral-900 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:text-white'
                    }`}
                  >
                    {mm} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Expiring Contracts & Properties List */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-3 flex-1 bg-white dark:bg-transparent">
          {filteredNotices.length === 0 ? (
            <div className="text-center py-12 bg-neutral-50 dark:bg-neutral-950/60 rounded-2xl border border-neutral-200 dark:border-neutral-800 space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">No Expiring Properties or Contracts Found</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
                No existing contracted properties or pipeline contracts match the current filters ({windowLabel}).
              </p>
            </div>
          ) : (
            filteredNotices.map((item) => {
              const urgency = getUrgencyBadge(item);
              const resolvedHotelId = resolveHotelIdForRenewalNotice(item, hotels);

              return (
                <div
                  key={item.id}
                  className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/60 dark:hover:border-neutral-700 rounded-xl p-4 transition space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className={`font-bold px-2 py-0.5 rounded border tabular-nums ${urgency.classes}`}>
                          {urgency.label}
                        </span>
                        <span
                          className={`font-bold px-2 py-0.5 rounded border ${
                            item.sourceType === 'existing_property'
                              ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/35'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35'
                          }`}
                        >
                          {item.sourceType === 'existing_property'
                            ? 'Existing Property'
                            : 'Pipeline Contract'}
                        </span>
                        {item.hotelCode && (
                          <span className="font-mono font-bold text-[#8c6910] dark:text-[#dfb746] bg-[#c59b27]/15 border border-[#c59b27]/35 px-2 py-0.5 rounded">
                            {item.hotelCode}
                          </span>
                        )}
                      </div>

                      <h3 className="font-extrabold text-base text-neutral-900 dark:text-white truncate">
                        {item.hotelName}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          {item.city}, {item.country}
                          {item.countryCode ? ` (${item.countryCode})` : ''}
                        </span>
                        <span>&bull;</span>
                        <span className="flex items-center gap-1">
                          <Building className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          {item.contractTypeLabel}
                          {item.contractStatus ? ` (${item.contractStatus})` : ''}
                        </span>
                        <span>&bull;</span>
                        <span className="text-neutral-800 dark:text-neutral-200 font-semibold">
                          MM: {item.contractingOwner}
                        </span>
                      </div>
                    </div>

                    <div className="sm:text-right sm:shrink-0 space-y-0.5">
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Contract Period</div>
                      <div className="text-xs font-mono font-bold text-neutral-900 dark:text-white tabular-nums">
                        {item.validFrom || 'N/A'} &rarr;{' '}
                        <span className="text-rose-600 dark:text-rose-400">{item.validTo}</span>
                      </div>
                      <div className="text-[11px] font-mono font-bold text-[#8c6910] dark:text-[#dfb746]">
                        Currency: {item.currency}
                      </div>
                    </div>
                  </div>

                  {/* Contact Details & Action Bar */}
                  <div className="pt-2.5 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 min-w-0">
                      <span>
                        Contact: <strong className="text-neutral-900 dark:text-neutral-200">{item.contactName}</strong>
                      </span>
                      {item.contactEmail && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 text-neutral-500" />
                          {item.contactEmail}
                        </span>
                      )}
                      {item.contactPhone && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Phone className="w-3 h-3 text-neutral-500" />
                          {item.contactPhone}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.contractId && onSelectContract && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectContract(item.contractId!);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 dark:border-transparent dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View Contract</span>
                        </button>
                      )}

                      {onApproachRenewal && (
                        <button
                          type="button"
                          onClick={() => {
                            onApproachRenewal(resolvedHotelId, item.contractingOwner, item);
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black font-extrabold hover:brightness-110 transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Approach Renewal</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-950 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-neutral-600 dark:text-neutral-400 text-[11px] tabular-nums">
            Showing <strong className="text-neutral-900 dark:text-neutral-200">{filteredNotices.length}</strong> of{' '}
            <strong className="text-neutral-900 dark:text-neutral-200">{sourceCounts.all}</strong> expiring item(s) (
            {sourceCounts.existing} existing properties, {sourceCounts.pipeline} pipeline contracts) &bull; Window: {windowLabel}.
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDismissForMonth}
              className="px-4 py-2 rounded-xl bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-300 font-bold transition cursor-pointer whitespace-nowrap"
            >
              Acknowledge &amp; Dismiss for {currentMonthName}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#c59b27] text-black font-black hover:brightness-110 transition cursor-pointer whitespace-nowrap"
            >
              Close Alarm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
