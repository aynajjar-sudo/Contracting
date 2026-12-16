import React, { useState, useMemo, useEffect } from 'react';
import {
  FileMinus2,
  X,
  Search,
  FileSpreadsheet,
  Calendar,
  UserCheck,
  MapPin,
  RotateCcw,
  Building2,
  MessageSquareWarning,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { HotelAccount } from '../types/crm.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import {
  canRecallLostHotel,
  getVisibleHotelsForUser,
  getVisibleLostHotelsForUser,
  isMarketManagerOnly,
} from '../utils/rolePermissions.ts';
import {
  filterLostHotelsMonthlyReport,
  formatMonthKeyLabel,
  getAvailableLostHotelMonths,
  getCurrentMonthKey,
  summarizeLostHotelsReport,
} from '../utils/lostHotels.ts';
import type { LostHotelRecord } from '../types/crm.ts';

interface MonthlyLostHotelsReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecallAndStartContract?: (hotel: HotelAccount) => void;
}

export const MonthlyLostHotelsReportModal: React.FC<MonthlyLostHotelsReportModalProps> = ({
  isOpen,
  onClose,
  onRecallAndStartContract,
}) => {
  const { hotels, lostHotels, teamMembers, currentUser, restoreLostHotel } = useCRM();

  const isMM = isMarketManagerOnly(currentUser);
  const canRecall = canRecallLostHotel(currentUser);
  const scopedLostHotels = useMemo(
    () => getVisibleLostHotelsForUser(lostHotels, currentUser),
    [lostHotels, currentUser]
  );
  const scopedActiveHotelsCount = useMemo(
    () => getVisibleHotelsForUser(hotels, currentUser).length,
    [hotels, currentUser]
  );

  const currentMonthKey = getCurrentMonthKey();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const hasCurrentMonth = scopedLostHotels.some((r) => r.monthKey === currentMonthKey);
    return hasCurrentMonth || scopedLostHotels.length === 0 ? currentMonthKey : 'all';
  });
  const [selectedManager, setSelectedManager] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Recall confirmation dialog state
  const [recallingRecord, setRecallingRecord] = useState<LostHotelRecord | null>(null);
  const [recallManager, setRecallManager] = useState<string>('');
  const [recallStatus, setRecallStatus] = useState<HotelAccount['contractStatus']>('Active');
  const [recallStartDate, setRecallStartDate] = useState<string>('');
  const [recallEndDate, setRecallEndDate] = useState<string>('');
  const [recallNote, setRecallNote] = useState<string>('');
  const [recallError, setRecallError] = useState<string | null>(null);

  const marketManagers = useMemo(
    () =>
      teamMembers
        .filter((m) => m.role === 'contracting' && (!isMM || m.name === currentUser?.name))
        .map((m) => m.name)
        .sort((a, b) => a.localeCompare(b)),
    [teamMembers, isMM, currentUser?.name]
  );

  // Sync sensible default month whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      setRecallingRecord(null);
      setRecallError(null);
      return;
    }
    const hasCurrentMonth = scopedLostHotels.some((r) => r.monthKey === currentMonthKey);
    setSelectedMonth(hasCurrentMonth || scopedLostHotels.length === 0 ? currentMonthKey : 'all');
  }, [isOpen, currentMonthKey, scopedLostHotels]);

  const currentMonthLostCount = useMemo(
    () => scopedLostHotels.filter((r) => r.monthKey === currentMonthKey).length,
    [scopedLostHotels, currentMonthKey]
  );

  const availableMonths = useMemo(
    () => getAvailableLostHotelMonths(scopedLostHotels, currentMonthKey),
    [scopedLostHotels, currentMonthKey]
  );

  const availableManagers = useMemo(() => {
    const set = new Set<string>();
    scopedLostHotels.forEach((r) => {
      if (r.managedBy?.trim()) set.add(r.managedBy.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedLostHotels]);

  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    scopedLostHotels.forEach((r) => {
      if (r.country?.trim()) set.add(r.country.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedLostHotels]);

  const filteredRecords = useMemo(
    () =>
      filterLostHotelsMonthlyReport(scopedLostHotels, {
        monthKey: selectedMonth,
        managedBy: isMM ? 'all' : selectedManager,
        country: selectedCountry,
        searchQuery: searchTerm,
      }),
    [scopedLostHotels, selectedMonth, isMM, selectedManager, selectedCountry, searchTerm]
  );

  const summary = useMemo(
    () => summarizeLostHotelsReport(filteredRecords, scopedLostHotels, scopedActiveHotelsCount),
    [filteredRecords, scopedLostHotels, scopedActiveHotelsCount]
  );

  if (!isOpen) return null;

  const handleResetFilters = () => {
    setSelectedMonth('all');
    setSelectedManager('all');
    setSelectedCountry('all');
    setSearchTerm('');
  };

  const handleExportExcel = () => {
    const headers = [
      'Month',
      'Hotel Code',
      'Country Code',
      'Hotel Name',
      'Chain',
      'Star Rating',
      'Country',
      'City',
      'Managed By',
      'Contract Start Date',
      'Contract End Date',
      'Removal Reason',
      'Removed By',
      'Removed At',
    ];

    const rows = filteredRecords.map((r) => [
      formatMonthKeyLabel(r.monthKey),
      r.hotelCode || '',
      r.countryCode || '',
      r.hotelName,
      r.chain || 'Independent Hotel',
      r.starRating,
      r.country,
      r.city,
      r.managedBy || '',
      r.contractStartDate || '',
      r.contractEndDate || '',
      r.removalReason,
      r.removedBy,
      new Date(r.removedAt).toLocaleString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    ]);

    const suffix = selectedMonth === 'all' ? 'All_Months' : selectedMonth;
    exportToExcelFile(`Monthly_Lost_Hotels_Report_${suffix}`, headers, rows);
    setActionBanner(`Exported ${filteredRecords.length} lost property records to Excel.`);
    setTimeout(() => setActionBanner(null), 4000);
  };

  const openRecallDialog = (rec: LostHotelRecord) => {
    setRecallingRecord(rec);
    setRecallManager(
      isMM && currentUser?.name
        ? currentUser.name
        : rec.managedBy || currentUser?.name || marketManagers[0] || ''
    );
    setRecallStatus('Active');
    setRecallStartDate(rec.contractStartDate || new Date().toISOString().slice(0, 10));
    setRecallEndDate(rec.contractEndDate || '');
    setRecallNote('New contract signed — recalled back to active hotel directory');
    setRecallError(null);
  };

  const executeRecall = (launchNewContract: boolean) => {
    if (!recallingRecord) return;
    const res = restoreLostHotel(recallingRecord.id, {
      managedBy: recallManager.trim() || recallingRecord.managedBy,
      contractStatus: recallStatus || 'Active',
      contractStartDate: recallStartDate.trim() || recallingRecord.contractStartDate,
      contractEndDate: recallEndDate.trim() || recallingRecord.contractEndDate,
      contractType: 'New',
      recallNote: recallNote.trim() || 'Recalled back to hotel directory with new contract',
    });

    if (!res.success || !res.restoredHotel) {
      setRecallError(res.error || 'Unable to recall hotel back to directory.');
      return;
    }

    const recalledHotelName = recallingRecord.hotelName;
    const assignedMgr = res.restoredHotel.managedBy || recallManager;
    setRecallingRecord(null);
    setRecallError(null);

    if (launchNewContract && onRecallAndStartContract) {
      onRecallAndStartContract(res.restoredHotel);
      return;
    }

    setActionBanner(
      `Recalled "${recalledHotelName}" back to the active Hotel Directory under ${assignedMgr}.`
    );
    setTimeout(() => setActionBanner(null), 5000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lost-hotels-report-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl relative">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <FileMinus2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="lost-hotels-report-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  Monthly Lost Hotels Report
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 tabular-nums">
                  {formatMonthKeyLabel(selectedMonth)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Removed hotels logged with explanations — recall any lost property back to the directory when a new contract is secured
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-xs whitespace-nowrap ${
                filteredRecords.length === 0
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel ({filteredRecords.length})</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Monthly Lost Hotels Report"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Optional confirmation banner */}
        {actionBanner && (
          <div
            data-testid="lost-hotels-action-banner"
            className="px-6 py-2.5 bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionBanner}</span>
          </div>
        )}

        {/* Filters & Summary Strip */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 space-y-4 bg-white dark:bg-slate-900">
          {/* 4 Single-Elevation Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Lost Hotels ({formatMonthKeyLabel(selectedMonth)})
              </span>
              <span className="text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5 block">
                {summary.totalLostInScope}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Active Contracted Portfolio
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {summary.activePortfolioCount.toLocaleString()}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Countries Affected
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {summary.uniqueCountriesCount}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                All-Time Lost List
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                {summary.totalLostAllTime}
              </span>
            </div>
          </div>

          {/* Filter Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-3">
              <label htmlFor="lost-report-month" className="sr-only">
                Filter by Month
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <select
                  id="lost-report-month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="all">All Months ({scopedLostHotels.length})</option>
                  {availableMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatMonthKeyLabel(mk)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!isMM && (
              <div className="sm:col-span-3">
                <label htmlFor="lost-report-manager" className="sr-only">
                  Filter by Market Manager
                </label>
                <select
                  id="lost-report-manager"
                  value={selectedManager}
                  onChange={(e) => setSelectedManager(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <option value="all">All Market Managers</option>
                  {availableManagers.map((mgr) => (
                    <option key={mgr} value={mgr}>
                      {mgr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isMM ? 'sm:col-span-3' : 'sm:col-span-2'}>
              <label htmlFor="lost-report-country" className="sr-only">
                Filter by Country
              </label>
              <select
                id="lost-report-country"
                value={selectedCountry}
                onChange={(e) => setSelectedCountry(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All Countries</option>
                {availableCountries.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </div>

            <div className={isMM ? 'sm:col-span-6 relative' : 'sm:col-span-4 relative'}>
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search lost hotels by name, code, manager, or removal reason"
                placeholder="Search property, code, manager, or reason..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-7 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Scope & Manager Breakdown Strip */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
            <button
              type="button"
              onClick={() => setSelectedMonth('all')}
              className={`px-2.5 py-1 rounded-lg border font-semibold tabular-nums transition cursor-pointer ${
                selectedMonth === 'all'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              All Lost ({scopedLostHotels.length})
            </button>

            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonthKey)}
              className={`px-2.5 py-1 rounded-lg border font-semibold tabular-nums transition cursor-pointer ${
                selectedMonth === currentMonthKey
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {formatMonthKeyLabel(currentMonthKey)} ({currentMonthLostCount})
            </button>

            {!isMM && summary.byManager.length > 0 && (
              <>
                <span className="font-semibold text-slate-400 dark:text-slate-500 px-1">|</span>
                {summary.byManager.map(({ manager, count }) => (
                  <button
                    key={manager}
                    type="button"
                    onClick={() =>
                      setSelectedManager(selectedManager === manager ? 'all' : manager)
                    }
                    className={`px-2.5 py-1 rounded-lg border font-medium tabular-nums transition cursor-pointer ${
                      selectedManager === manager
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {manager} ({count})
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Scrollable Report Table */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50 dark:bg-slate-950/40">
          {filteredRecords.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                No lost hotels logged for {formatMonthKeyLabel(selectedMonth)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Whenever a property is removed from Contracted Properties with a mandatory explanation, it is recorded here for review and future contract recall.
              </p>
              {(selectedManager !== 'all' ||
                selectedCountry !== 'all' ||
                searchTerm.trim() !== '' ||
                selectedMonth !== 'all') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Show All Lost Hotels</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Property &amp; Code</th>
                      <th className="py-3 px-3">Destination</th>
                      <th className="py-3 px-3">Managed By</th>
                      <th className="py-3 px-3">Previous Contract</th>
                      <th className="py-3 px-4 min-w-[260px]">Removal Explanation</th>
                      <th className="py-3 px-3">Removed By &amp; Date</th>
                      {canRecall && <th className="py-3 px-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        data-testid="lost-hotel-row"
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition align-top"
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-mono tabular-nums text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {rec.hotelCode || 'NO CODE'}
                          </div>
                          <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                            {rec.hotelName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {rec.chain || 'Independent Hotel'} · {rec.starRating}★
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>{rec.city}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 pl-4.5">
                            {rec.country}
                            {rec.countryCode ? ` (${rec.countryCode})` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{rec.managedBy || 'Unassigned'}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                          <div>{rec.contractStartDate || '—'}</div>
                          <div className="text-slate-400">to {rec.contractEndDate || '—'}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-start gap-2 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-slate-800 dark:text-slate-200 leading-relaxed">
                            <MessageSquareWarning className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                            <span>{rec.removalReason}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {rec.removedBy}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {new Date(rec.removedAt).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                        </td>

                        {canRecall && (
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              data-testid="recall-lost-hotel-btn"
                              aria-label={`Recall ${rec.hotelName} to directory`}
                              onClick={() => openRecallDialog(rec)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-2xs transition cursor-pointer"
                              title={`Recall ${rec.hotelName} back into Contracted Properties`}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Recall</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Recall Hotel Confirmation & New Contract Dialog */}
        {recallingRecord && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recall-hotel-dialog-title"
            className="absolute inset-0 z-20 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white dark:bg-slate-900 border border-emerald-500/40 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-emerald-500/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="recall-hotel-dialog-title"
                      className="text-sm font-bold text-slate-900 dark:text-white"
                    >
                      Recall Hotel to Directory
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Restore property back into Contracted Properties for a new contract
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRecallingRecord(null)}
                  aria-label="Close recall hotel dialog"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {recallingRecord.hotelCode || 'NO CODE'} · {recallingRecord.city},{' '}
                    {recallingRecord.country}
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                    {recallingRecord.hotelName}
                  </div>
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 pt-1">
                    Previously lost: {recallingRecord.removalReason}
                  </div>
                </div>

                {recallError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                  >
                    {recallError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="recall-managed-by"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Assigned Market Manager
                    </label>
                    <select
                      id="recall-managed-by"
                      disabled={isMM}
                      value={isMM && currentUser?.name ? currentUser.name : recallManager}
                      onChange={(e) => setRecallManager(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-75 disabled:cursor-not-allowed"
                    >
                      {recallManager && !marketManagers.includes(recallManager) && (
                        <option value={recallManager}>{recallManager}</option>
                      )}
                      {marketManagers.map((mm) => (
                        <option key={mm} value={mm}>
                          {mm}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="recall-directory-status"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Directory Status on Recall
                    </label>
                    <select
                      id="recall-directory-status"
                      value={recallStatus || 'Active'}
                      onChange={(e) =>
                        setRecallStatus(e.target.value as HotelAccount['contractStatus'])
                      }
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="Active">Active</option>
                      <option value="Under Loading">Under Loading</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="recall-start-date"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      New Contract Start Date
                    </label>
                    <input
                      id="recall-start-date"
                      type="date"
                      value={recallStartDate}
                      onChange={(e) => setRecallStartDate(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="recall-end-date"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      New Contract End Date
                    </label>
                    <input
                      id="recall-end-date"
                      type="date"
                      value={recallEndDate}
                      onChange={(e) => setRecallEndDate(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="recall-note"
                    className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Recall / New Contract Note
                  </label>
                  <input
                    id="recall-note"
                    type="text"
                    value={recallNote}
                    onChange={(e) => setRecallNote(e.target.value)}
                    placeholder="e.g., Signed new 2027 annual contract"
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRecallingRecord(null)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>

                  {onRecallAndStartContract && (
                    <button
                      type="button"
                      data-testid="recall-and-send-contract-btn"
                      onClick={() => executeRecall(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Recall &amp; Send New Contract</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="confirm-recall-hotel-btn"
                    onClick={() => executeRecall(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Recall to Directory</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
