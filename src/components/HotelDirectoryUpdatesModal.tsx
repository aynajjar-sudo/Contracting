import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  X,
  Search,
  FileSpreadsheet,
  Calendar,
  MapPin,
  UserCheck,
  Building2,
  BookmarkCheck,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  PlusCircle,
  MinusCircle,
  ArrowRightLeft,
  ListChecks,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { exportToExcelFile } from '../utils/excelExport.ts';
import { getCurrentMonthKey } from '../utils/lostHotels.ts';
import {
  computeDirectoryComparisonReport,
  formatPeriodLabel,
  formatQuarterKeyLabel,
  getAvailableDirectoryMonths,
  getAvailableDirectoryQuarters,
  getAvailableDirectoryYears,
  getCurrentQuarterKey,
  type DirectoryTrendDirection,
  type DirectoryUpdateGranularity,
} from '../utils/hotelDirectoryUpdates.ts';
import {
  getVisibleHotelsForUser,
  getVisibleLostHotelsForUser,
  isMarketManagerOnly,
  isOwnHotelProperty,
} from '../utils/rolePermissions.ts';

interface HotelDirectoryUpdatesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModalSectionTab =
  | 'destinations'
  | 'managers'
  | 'added_list'
  | 'removed_list'
  | 'start_vs_end_lists';

type DirectoryListSide = 'end' | 'start';

function getTrendBadgeClasses(trend: DirectoryTrendDirection): string {
  switch (trend) {
    case 'increased':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80';
    case 'decreased':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80';
    case 'unchanged':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function renderTrendLabel(trend: DirectoryTrendDirection): string {
  switch (trend) {
    case 'increased':
      return 'Increased';
    case 'decreased':
      return 'Decreased';
    case 'unchanged':
    default:
      return 'Unchanged';
  }
}

function formatSignedDelta(delta: number): string {
  if (delta > 0) return `+${delta.toLocaleString()}`;
  if (delta < 0) return delta.toLocaleString();
  return '0';
}

export const HotelDirectoryUpdatesModal: React.FC<HotelDirectoryUpdatesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    hotels,
    lostHotels,
    hotelDirectoryUpdates,
    hotelYearSnapshots,
    currentUser,
    captureHotelYearBaseline,
    canCaptureHotelYearBaseline,
  } = useCRM();

  const isMM = isMarketManagerOnly(currentUser);
  const scopedHotels = useMemo(
    () => getVisibleHotelsForUser(hotels, currentUser),
    [hotels, currentUser]
  );
  const scopedLostHotels = useMemo(
    () => getVisibleLostHotelsForUser(lostHotels, currentUser),
    [lostHotels, currentUser]
  );
  const scopedUpdates = useMemo(
    () =>
      isMM
        ? hotelDirectoryUpdates.filter((u) => isOwnHotelProperty(currentUser, u))
        : hotelDirectoryUpdates,
    [isMM, hotelDirectoryUpdates, currentUser]
  );
  const scopedYearSnapshots = useMemo(
    () =>
      isMM
        ? hotelYearSnapshots.map((snap) => ({
            ...snap,
            hotels: snap.hotels.filter((h) => isOwnHotelProperty(currentUser, h)),
          }))
        : hotelYearSnapshots,
    [isMM, hotelYearSnapshots, currentUser]
  );

  const currentYear = new Date().getFullYear();
  const currentMonthKey = getCurrentMonthKey();
  const currentQuarterKey = getCurrentQuarterKey();

  const [granularity, setGranularity] =
    useState<DirectoryUpdateGranularity>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [selectedQuarter, setSelectedQuarter] = useState<string>(currentQuarterKey);
  const [preferNextYearSnapshot, setPreferNextYearSnapshot] =
    useState<boolean>(false);

  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [managerFilter, setManagerFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeTab, setActiveTab] = useState<ModalSectionTab>('destinations');
  const [listSide, setListSide] = useState<DirectoryListSide>('end');
  const [listPage, setListPage] = useState<number>(1);
  const [addedListPage, setAddedListPage] = useState<number>(1);
  const [expandedCountries, setExpandedCountries] = useState<Record<string, boolean>>({});
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const availableYears = useMemo(
    () =>
      getAvailableDirectoryYears(
        scopedUpdates,
        scopedLostHotels,
        scopedYearSnapshots
      ),
    [scopedUpdates, scopedLostHotels, scopedYearSnapshots]
  );

  const availableMonths = useMemo(
    () =>
      getAvailableDirectoryMonths(
        scopedUpdates,
        scopedLostHotels,
        selectedYear
      ),
    [scopedUpdates, scopedLostHotels, selectedYear]
  );

  const availableQuarters = useMemo(
    () => getAvailableDirectoryQuarters(selectedYear),
    [selectedYear]
  );

  const activePeriodKey = useMemo(() => {
    if (granularity === 'monthly') {
      return availableMonths.includes(selectedMonth)
        ? selectedMonth
        : availableMonths[0] || `${selectedYear}-12`;
    }
    if (granularity === 'quarterly') {
      return availableQuarters.includes(selectedQuarter)
        ? selectedQuarter
        : `${selectedYear}-Q4`;
    }
    return String(selectedYear);
  }, [
    granularity,
    availableMonths,
    selectedMonth,
    availableQuarters,
    selectedQuarter,
    selectedYear,
  ]);

  const report = useMemo(
    () =>
      computeDirectoryComparisonReport({
        currentHotels: scopedHotels,
        lostHotels: scopedLostHotels,
        updates: scopedUpdates,
        yearSnapshots: scopedYearSnapshots,
        granularity,
        periodKey: activePeriodKey,
        selectedYear,
        countryFilter,
        cityFilter,
        managerFilter: isMM ? 'all' : managerFilter,
        searchQuery,
        preferNextYearSnapshot,
      }),
    [
      scopedHotels,
      scopedLostHotels,
      scopedUpdates,
      scopedYearSnapshots,
      granularity,
      activePeriodKey,
      selectedYear,
      countryFilter,
      cityFilter,
      isMM,
      managerFilter,
      searchQuery,
      preferNextYearSnapshot,
    ]
  );

  const filterCountries = useMemo(() => {
    const set = new Set<string>();
    scopedHotels.forEach((h) => h.country && set.add(h.country));
    report.startOfYearList.forEach((h) => h.country && set.add(h.country));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedHotels, report.startOfYearList]);

  const filterCities = useMemo(() => {
    const set = new Set<string>();
    scopedHotels.forEach((h) => {
      if (
        countryFilter === 'all' ||
        h.country.toLowerCase() === countryFilter.toLowerCase()
      ) {
        if (h.city) set.add(h.city);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedHotels, countryFilter]);

  const filterManagers = useMemo(() => {
    const set = new Set<string>();
    scopedHotels.forEach((h) => {
      const m = (h.managedBy || h.recommendedMarketManager || '').trim();
      if (m) set.add(m);
    });
    scopedUpdates.forEach((u) => u.managedBy && set.add(u.managedBy));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedHotels, scopedUpdates]);

  if (!isOpen) return null;

  const canLockBaseline = canCaptureHotelYearBaseline();
  const isPeriodScoped =
    granularity === 'monthly' || granularity === 'quarterly';

  const handleYearChange = (nextYear: number) => {
    setSelectedYear(nextYear);
    const nextMonths = getAvailableDirectoryMonths(
      scopedUpdates,
      scopedLostHotels,
      nextYear
    );
    setSelectedMonth(nextMonths[0] || `${nextYear}-12`);
    setSelectedQuarter(
      nextYear === currentYear ? currentQuarterKey : `${nextYear}-Q4`
    );
  };

  const handleResetFilters = () => {
    setCountryFilter('all');
    setCityFilter('all');
    setManagerFilter('all');
    setSearchQuery('');
  };

  const handleSaveNextYearBaseline = () => {
    const targetYear = selectedYear + 1;
    const res = captureHotelYearBaseline(
      targetYear,
      `Beginning of ${targetYear} Directory (Jan 1, ${targetYear})`
    );
    if (res.success && res.snapshot) {
      setPreferNextYearSnapshot(true);
      setBannerMessage({
        type: 'success',
        text: `Saved ${res.snapshot.label} with ${res.snapshot.hotels.length.toLocaleString()} properties for End-of-${selectedYear} / Start-of-${targetYear} comparison.`,
      });
    } else {
      setBannerMessage({
        type: 'error',
        text: res.error || 'Unable to capture year baseline snapshot.',
      });
    }
    window.setTimeout(() => setBannerMessage(null), 5000);
  };

  const handleDrillToDirectoryList = (
    targetCountry: string,
    targetCity?: string,
    targetManager?: string
  ) => {
    if (targetCountry) setCountryFilter(targetCountry);
    setCityFilter(targetCity || 'all');
    if (targetManager) setManagerFilter(targetManager);
    setListSide('end');
    setActiveTab('start_vs_end_lists');
  };

  const handleExportActiveExcel = () => {
    const safePeriod = activePeriodKey.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (activeTab === 'managers') {
      const headers = [
        'Market Manager',
        `Start of ${selectedYear} (Jan 1)`,
        `Added (${report.periodLabel})`,
        `Removed (${report.periodLabel})`,
        `Period Net Change`,
        `Current / End Count`,
        `Net vs Start of ${selectedYear}`,
        `Growth %`,
        `Status`,
      ];
      const rows = report.byManager.map((m) => [
        m.manager,
        m.yearStartCount,
        m.addedInPeriod,
        m.removedInPeriod,
        m.periodNetDelta,
        report.isCurrentOrLivePeriod ? m.endCount : m.periodEndCount,
        m.vsYearStartDelta,
        `${m.vsYearStartPercent}%`,
        renderTrendLabel(isPeriodScoped ? m.periodTrend : m.yoyTrend),
      ]);
      exportToExcelFile(
        `Hotel_Directory_By_Market_Manager_${safePeriod}`,
        headers,
        rows
      );
      setBannerMessage({
        type: 'success',
        text: `Exported ${rows.length} Market Manager comparison rows to Excel.`,
      });
    } else if (activeTab === 'added_list') {
      const headers = [
        'Date Added',
        'Month',
        'Quarter',
        'Hotel Code',
        'Hotel Name',
        'Chain',
        'Star Rating',
        'Country',
        'City',
        'Market Manager',
        'Contract Type',
        'Contract Start',
        'Contract End',
        'Source / Recorded By',
      ];
      const rows = report.newlyAddedInPeriod.map((u) => [
        u.eventAt.slice(0, 10),
        u.monthKey,
        u.quarterKey,
        u.hotelCode || '',
        u.hotelName,
        u.chain || 'Independent Hotel',
        u.starRating,
        u.country,
        u.city,
        u.managedBy,
        u.contractType || 'New',
        u.contractStartDate || '',
        u.contractEndDate || '',
        `${u.recordedBy} (${u.source})`,
      ]);
      exportToExcelFile(`Newly_Added_Hotels_${safePeriod}`, headers, rows);
      setBannerMessage({
        type: 'success',
        text: `Exported ${rows.length} newly added hotels to Excel.`,
      });
    } else if (activeTab === 'removed_list') {
      const headers = [
        'Removal Date',
        'Month',
        'Quarter',
        'Hotel Code',
        'Hotel Name',
        'Country',
        'City',
        'Market Manager',
        'Removed By',
        'Removal Reason',
      ];
      const rows = report.removedInPeriod.map((u) => [
        u.eventAt.slice(0, 10),
        u.monthKey,
        u.quarterKey,
        u.hotelCode || '',
        u.hotelName,
        u.country,
        u.city,
        u.managedBy,
        u.recordedBy,
        u.reason || '',
      ]);
      exportToExcelFile(`Removed_Hotels_${safePeriod}`, headers, rows);
      setBannerMessage({
        type: 'success',
        text: `Exported ${rows.length} removed hotels to Excel.`,
      });
    } else if (activeTab === 'start_vs_end_lists') {
      const headers = [
        'List Snapshot',
        'Status vs Year Start',
        'Hotel Code',
        'Hotel Name',
        'Chain',
        'Star Rating',
        'Country',
        'City',
        'Market Manager',
        'Contract Status',
        'Contract Type',
        'Contract Start',
        'Contract End',
      ];
      const list =
        listSide === 'start'
          ? report.startOfYearList.map((h) => ({
              snapshot: `Start of ${selectedYear} (Jan 1)`,
              tag: 'Baseline Property',
              ...h,
            }))
          : report.endOfYearList.map((h) => ({
              snapshot: `End of ${selectedYear} / Start of ${selectedYear + 1}`,
              tag: h.isNewSinceYearStart
                ? `Newly Added (${h.addedAtInYear?.slice(0, 10) || selectedYear})`
                : 'Carried Over from Jan 1',
              ...h,
            }));
      const rows = list.map((h) => [
        h.snapshot,
        h.tag,
        h.hotelCode || '',
        h.hotelName,
        h.chain || 'Independent Hotel',
        h.starRating,
        h.country,
        h.city,
        h.managedBy,
        h.contractStatus || 'Active',
        h.contractType || '',
        h.contractStartDate || '',
        h.contractEndDate || '',
      ]);
      exportToExcelFile(
        `Hotel_Directory_${listSide === 'start' ? `Start_${selectedYear}` : `End_${selectedYear}_NextYear_${selectedYear + 1}`}`,
        headers,
        rows
      );
      setBannerMessage({
        type: 'success',
        text: `Exported ${rows.length} directory properties to Excel.`,
      });
    } else {
      // Destination comparison
      const headers = [
        'Country / Destination',
        'Region',
        `Start of ${selectedYear} (Jan 1)`,
        ...(isPeriodScoped ? [`Start of ${report.periodLabel}`] : []),
        `Added (${report.periodLabel})`,
        `Removed (${report.periodLabel})`,
        `Period Net Change`,
        `End / Current Count`,
        `Net vs Start of ${selectedYear}`,
        `Growth %`,
        `Direction`,
      ];
      const rows = report.byDestination.map((d) => [
        d.country,
        d.region,
        d.yearStartCount,
        ...(isPeriodScoped ? [d.periodStartCount] : []),
        d.addedInPeriod,
        d.removedInPeriod,
        d.periodNetDelta,
        report.isCurrentOrLivePeriod ? d.endCount : d.periodEndCount,
        d.vsYearStartDelta,
        `${d.vsYearStartPercent}%`,
        renderTrendLabel(isPeriodScoped ? d.periodTrend : d.yoyTrend),
      ]);
      exportToExcelFile(
        `Hotel_Directory_Destination_Comparison_${safePeriod}`,
        headers,
        rows
      );
      setBannerMessage({
        type: 'success',
        text: `Exported ${rows.length} destination comparison rows to Excel.`,
      });
    }
    window.setTimeout(() => setBannerMessage(null), 4000);
  };

  const hasFilters =
    countryFilter !== 'all' ||
    cityFilter !== 'all' ||
    managerFilter !== 'all' ||
    searchQuery.trim() !== '';

  const effectiveEndSummaryCount = report.isCurrentOrLivePeriod
    ? report.summary.endCount
    : report.summary.periodEndCount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="directory-updates-title"
      data-testid="hotel-directory-updates-modal"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-7xl max-h-[93vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="shrink-0 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="directory-updates-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  Directory Updates &amp; Year-over-Year Comparison
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 tabular-nums whitespace-nowrap">
                  {report.periodLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Baseline: {report.startSnapshotLabel} → Target: {report.endTargetLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canLockBaseline && (
              <button
                type="button"
                onClick={handleSaveNextYearBaseline}
                data-testid="save-next-year-baseline-btn"
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                title={`Save current ${hotels.length} properties as the Beginning of ${selectedYear + 1} (Jan 1) Baseline Snapshot`}
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>
                  {report.hasNextYearSnapshot
                    ? `Update ${selectedYear + 1} Start Snapshot`
                    : `Save ${selectedYear + 1} Start Snapshot`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportActiveExcel}
              data-testid="export-directory-updates-btn"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Directory Updates & Comparison"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Banner */}
        {bannerMessage && (
          <div
            className={`shrink-0 px-6 py-2.5 border-b flex items-center gap-2 text-xs font-semibold ${
              bannerMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMessage.text}</span>
          </div>
        )}

        {/* Controls & Summary Strip */}
        <div className="shrink-0 px-6 py-4 border-b border-slate-200 dark:border-slate-800 space-y-4 bg-white dark:bg-slate-900">
          {/* Granularity + Period Selectors */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Comparison Period Granularity"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              {(
                [
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'quarterly', label: 'Quarterly' },
                  { id: 'yearly', label: 'Yearly' },
                  { id: 'yoy_comparison', label: 'Start vs. End of Year' },
                ] as { id: DirectoryUpdateGranularity; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={granularity === tab.id}
                  data-testid={`granularity-tab-${tab.id}`}
                  onClick={() => setGranularity(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    granularity === tab.id
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <select
                  aria-label="Select Comparison Year"
                  data-testid="directory-year-select"
                  value={selectedYear}
                  onChange={(e) => handleYearChange(Number(e.target.value))}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      Year {yr}
                    </option>
                  ))}
                </select>
              </div>

              {granularity === 'monthly' && (
                <select
                  aria-label="Select Month"
                  data-testid="directory-month-select"
                  value={activePeriodKey}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  {availableMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatPeriodLabel('monthly', mk, selectedYear)}
                    </option>
                  ))}
                </select>
              )}

              {granularity === 'quarterly' && (
                <select
                  aria-label="Select Quarter"
                  data-testid="directory-quarter-select"
                  value={activePeriodKey}
                  onChange={(e) => setSelectedQuarter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  {availableQuarters.map((qk) => (
                    <option key={qk} value={qk}>
                      {formatQuarterKeyLabel(qk)}
                    </option>
                  ))}
                </select>
              )}

              {report.hasNextYearSnapshot && (
                <button
                  type="button"
                  onClick={() =>
                    setPreferNextYearSnapshot((prev) => !prev)
                  }
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    report.endTargetIsSavedSnapshot
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {report.endTargetIsSavedSnapshot
                    ? `Comparing vs. Saved ${selectedYear + 1} Snapshot`
                    : `Use Saved ${selectedYear + 1} Snapshot`}
                </button>
              )}
            </div>
          </div>

          {/* 4 Single-Elevation KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Beginning of {selectedYear} (Jan 1)
              </span>
              <span
                data-testid="summary-year-start-count"
                className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block"
              >
                {report.summary.yearStartCount.toLocaleString()}
              </span>
              {isPeriodScoped && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 block">
                  Period Start: {report.summary.periodStartCount.toLocaleString()}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Newly Added ({report.periodLabel})
              </span>
              <span
                data-testid="summary-added-count"
                className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block"
              >
                +{report.summary.addedInPeriod.toLocaleString()}
              </span>
              {report.summary.restoredInPeriod > 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 block">
                  Restored: +{report.summary.restoredInPeriod}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Removed / Lost ({report.periodLabel})
              </span>
              <span
                data-testid="summary-removed-count"
                className="text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5 block"
              >
                -{report.summary.removedInPeriod.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 block">
                Period Net: {formatSignedDelta(report.summary.periodNetDelta)}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                {report.endTargetIsSavedSnapshot
                  ? `Saved ${selectedYear + 1} Start Directory`
                  : report.isCurrentOrLivePeriod
                  ? `Current / End of ${selectedYear}`
                  : `End of ${report.periodLabel}`}
              </span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span
                  data-testid="summary-end-count"
                  className="text-xl font-bold text-slate-900 dark:text-white tabular-nums"
                >
                  {effectiveEndSummaryCount.toLocaleString()}
                </span>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    report.summary.vsYearStartDelta > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : report.summary.vsYearStartDelta < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatSignedDelta(report.summary.vsYearStartDelta)} (
                  {report.summary.vsYearStartDelta > 0 ? '+' : ''}
                  {report.summary.vsYearStartPercent}%)
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 block">
                Destinations: {report.summary.destinationsIncreased} ↑ ·{' '}
                {report.summary.destinationsDecreased} ↓ ·{' '}
                {report.summary.destinationsUnchanged} =
              </span>
            </div>
          </div>

          {/* Filters Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-3">
              <select
                aria-label="Filter by Destination Country"
                value={countryFilter}
                onChange={(e) => {
                  setCountryFilter(e.target.value);
                  setCityFilter('all');
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All Destinations ({filterCountries.length})</option>
                {filterCountries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                aria-label="Filter by City"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All Cities ({filterCities.length})</option>
                {filterCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            {!isMM && (
              <div className="sm:col-span-3">
                <select
                  aria-label="Filter by Market Manager"
                  value={managerFilter}
                  onChange={(e) => setManagerFilter(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <option value="all">All Market Managers</option>
                  {filterManagers.map((mgr) => (
                    <option key={mgr} value={mgr}>
                      {mgr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className={
                isMM
                  ? hasFilters
                    ? 'sm:col-span-6 relative'
                    : 'sm:col-span-7 relative'
                  : hasFilters
                  ? 'sm:col-span-3 relative'
                  : 'sm:col-span-4 relative'
              }
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search hotel directory updates"
                placeholder="Search property, code, city, manager..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-7 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasFilters && (
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="w-full flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
                  title="Reset Filters"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>

          {/* Section Sub-Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              [
                {
                  id: 'destinations',
                  label: `By Destination (${report.byDestination.length})`,
                  icon: MapPin,
                },
                {
                  id: 'managers',
                  label: `By Market Manager (${report.byManager.length})`,
                  icon: UserCheck,
                },
                {
                  id: 'added_list',
                  label: `New Added Hotels (${report.newlyAddedInPeriod.length})`,
                  icon: PlusCircle,
                },
                {
                  id: 'removed_list',
                  label: `Removed Hotels (${report.removedInPeriod.length})`,
                  icon: MinusCircle,
                },
                {
                  id: 'start_vs_end_lists',
                  label: `Start vs. End Directory Lists`,
                  icon: ListChecks,
                },
              ] as {
                id: ModalSectionTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }[]
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`section-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 bg-slate-50/50 dark:bg-slate-950/40">
          {/* TAB 1: BY DESTINATION */}
          {activeTab === 'destinations' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              {report.byDestination.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Building2 className="w-9 h-9 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    No destination data matches the current filters
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Destination (Country / Cities)</th>
                        <th className="py-3 px-3 text-right">Jan 1 {selectedYear}</th>
                        {isPeriodScoped && (
                          <th className="py-3 px-3 text-right">Period Start</th>
                        )}
                        <th className="py-3 px-3 text-right">Added (+)</th>
                        <th className="py-3 px-3 text-right">Removed (-)</th>
                        <th className="py-3 px-3 text-right">End / Current</th>
                        <th className="py-3 px-3 text-right">
                          {isPeriodScoped ? 'Period Net' : 'Net vs Jan 1'}
                        </th>
                        <th className="py-3 px-3 text-right">vs Jan 1</th>
                        <th className="py-3 px-3">Direction</th>
                        <th className="py-3 px-4 text-right">List</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {report.byDestination.map((dest) => {
                        const isExpanded = Boolean(expandedCountries[dest.country]);
                        const activeTrend = isPeriodScoped
                          ? dest.periodTrend
                          : dest.yoyTrend;
                        const displayedEnd = report.isCurrentOrLivePeriod
                          ? dest.endCount
                          : dest.periodEndCount;

                        return (
                          <React.Fragment key={dest.country}>
                            <tr
                              data-testid="destination-comparison-row"
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                            >
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCountries((prev) => ({
                                      ...prev,
                                      [dest.country]: !prev[dest.country],
                                    }))
                                  }
                                  className="flex items-center gap-2 text-left font-bold text-slate-900 dark:text-white cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span>{dest.country}</span>
                                  {dest.countryCode && (
                                    <span className="font-mono text-[10px] text-slate-400">
                                      ({dest.countryCode})
                                    </span>
                                  )}
                                  <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                                    · {dest.cities.length}{' '}
                                    {dest.cities.length === 1 ? 'city' : 'cities'}
                                  </span>
                                </button>
                              </td>

                              <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {dest.yearStartCount.toLocaleString()}
                              </td>

                              {isPeriodScoped && (
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                  {dest.periodStartCount.toLocaleString()}
                                </td>
                              )}

                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                                {dest.addedInPeriod > 0
                                  ? `+${dest.addedInPeriod}`
                                  : '0'}
                              </td>

                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                                {dest.removedInPeriod > 0
                                  ? `-${dest.removedInPeriod}`
                                  : '0'}
                              </td>

                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                                {displayedEnd.toLocaleString()}
                              </td>

                              <td
                                className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                                  (isPeriodScoped
                                    ? dest.periodNetDelta
                                    : dest.vsYearStartDelta) > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : (isPeriodScoped
                                        ? dest.periodNetDelta
                                        : dest.vsYearStartDelta) < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {formatSignedDelta(
                                  isPeriodScoped
                                    ? dest.periodNetDelta
                                    : dest.vsYearStartDelta
                                )}
                              </td>

                              <td
                                className={`py-3 px-3 text-right font-mono tabular-nums text-[11px] ${
                                  dest.vsYearStartDelta > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : dest.vsYearStartDelta < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {formatSignedDelta(dest.vsYearStartDelta)} (
                                {dest.vsYearStartDelta > 0 ? '+' : ''}
                                {dest.vsYearStartPercent}%)
                              </td>

                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getTrendBadgeClasses(
                                    activeTrend
                                  )}`}
                                >
                                  {activeTrend === 'increased' ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : activeTrend === 'decreased' ? (
                                    <TrendingDown className="w-3 h-3" />
                                  ) : (
                                    <Minus className="w-3 h-3" />
                                  )}
                                  <span>{renderTrendLabel(activeTrend)}</span>
                                </span>
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDrillToDirectoryList(dest.country)
                                  }
                                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                >
                                  View Hotels
                                </button>
                              </td>
                            </tr>

                            {isExpanded &&
                              dest.cities.map((city) => {
                                const cityTrend = isPeriodScoped
                                  ? city.periodTrend
                                  : city.yoyTrend;
                                const cityEnd = report.isCurrentOrLivePeriod
                                  ? city.endCount
                                  : city.periodEndCount;

                                return (
                                  <tr
                                    key={`${dest.country}-${city.city}`}
                                    className="bg-slate-50/70 dark:bg-slate-800/30 text-[11px]"
                                  >
                                    <td className="py-2.5 pl-10 pr-4 text-slate-700 dark:text-slate-300 font-medium">
                                      <div className="flex items-center gap-1.5">
                                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                        <span>{city.city}</span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                      {city.yearStartCount}
                                    </td>
                                    {isPeriodScoped && (
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                        {city.periodStartCount}
                                      </td>
                                    )}
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                                      {city.addedInPeriod > 0
                                        ? `+${city.addedInPeriod}`
                                        : '0'}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
                                      {city.removedInPeriod > 0
                                        ? `-${city.removedInPeriod}`
                                        : '0'}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                                      {cityEnd}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                                      {formatSignedDelta(
                                        isPeriodScoped
                                          ? city.periodNetDelta
                                          : city.vsYearStartDelta
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                      {formatSignedDelta(city.vsYearStartDelta)}
                                    </td>
                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${getTrendBadgeClasses(
                                          cityTrend
                                        )}`}
                                      >
                                        {renderTrendLabel(cityTrend)}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDrillToDirectoryList(
                                            dest.country,
                                            city.city
                                          )
                                        }
                                        className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                      >
                                        Hotels
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BY MARKET MANAGER */}
          {activeTab === 'managers' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Market Manager</th>
                      <th className="py-3 px-3 text-right">Jan 1 {selectedYear}</th>
                      {isPeriodScoped && (
                        <th className="py-3 px-3 text-right">Period Start</th>
                      )}
                      <th className="py-3 px-3 text-right">Added (+)</th>
                      <th className="py-3 px-3 text-right">Removed (-)</th>
                      <th className="py-3 px-3 text-right">End / Current</th>
                      <th className="py-3 px-3 text-right">
                        {isPeriodScoped ? 'Period Net' : 'Net vs Jan 1'}
                      </th>
                      <th className="py-3 px-3 text-right">vs Jan 1</th>
                      <th className="py-3 px-3">Direction</th>
                      <th className="py-3 px-4 text-right">Portfolio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.byManager.map((mgr) => {
                      const activeTrend = isPeriodScoped
                        ? mgr.periodTrend
                        : mgr.yoyTrend;
                      const displayedEnd = report.isCurrentOrLivePeriod
                        ? mgr.endCount
                        : mgr.periodEndCount;

                      return (
                        <tr
                          key={mgr.manager}
                          data-testid="manager-comparison-row"
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                        >
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <UserCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span>{mgr.manager}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {mgr.yearStartCount.toLocaleString()}
                          </td>
                          {isPeriodScoped && (
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {mgr.periodStartCount.toLocaleString()}
                            </td>
                          )}
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            {mgr.addedInPeriod > 0 ? `+${mgr.addedInPeriod}` : '0'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                            {mgr.removedInPeriod > 0
                              ? `-${mgr.removedInPeriod}`
                              : '0'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {displayedEnd.toLocaleString()}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                              (isPeriodScoped
                                ? mgr.periodNetDelta
                                : mgr.vsYearStartDelta) > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : (isPeriodScoped
                                    ? mgr.periodNetDelta
                                    : mgr.vsYearStartDelta) < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {formatSignedDelta(
                              isPeriodScoped
                                ? mgr.periodNetDelta
                                : mgr.vsYearStartDelta
                            )}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums text-[11px] ${
                              mgr.vsYearStartDelta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : mgr.vsYearStartDelta < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {formatSignedDelta(mgr.vsYearStartDelta)} (
                            {mgr.vsYearStartDelta > 0 ? '+' : ''}
                            {mgr.vsYearStartPercent}%)
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getTrendBadgeClasses(
                                activeTrend
                              )}`}
                            >
                              {activeTrend === 'increased' ? (
                                <TrendingUp className="w-3 h-3" />
                              ) : activeTrend === 'decreased' ? (
                                <TrendingDown className="w-3 h-3" />
                              ) : (
                                <Minus className="w-3 h-3" />
                              )}
                              <span>{renderTrendLabel(activeTrend)}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                handleDrillToDirectoryList(
                                  countryFilter,
                                  cityFilter,
                                  mgr.manager
                                )
                              }
                              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              View Hotels
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: NEWLY ADDED HOTELS */}
          {activeTab === 'added_list' && (() => {
            const addedPageSize = 100;
            const totalAddedPages = Math.max(
              1,
              Math.ceil(report.newlyAddedInPeriod.length / addedPageSize)
            );
            const safeAddedPage = Math.min(addedListPage, totalAddedPages);
            const pagedAddedRows = report.newlyAddedInPeriod.slice(
              (safeAddedPage - 1) * addedPageSize,
              safeAddedPage * addedPageSize
            );
            return (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                {report.newlyAddedInPeriod.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <PlusCircle className="w-9 h-9 text-slate-400 mx-auto" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      No newly added hotels logged for {report.periodLabel}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Any hotel added via “Add Property” or new hotel contracting appears here automatically across Monthly, Quarterly, and Yearly reports.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th className="py-3 px-4">Date Added</th>
                            <th className="py-3 px-3">Property &amp; Code</th>
                            <th className="py-3 px-3">Destination</th>
                            <th className="py-3 px-3">Market Manager</th>
                            <th className="py-3 px-3">Contract Window</th>
                            <th className="py-3 px-4">Recorded By &amp; Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {pagedAddedRows.map((item) => (
                            <tr
                              key={item.id}
                              data-testid="newly-added-hotel-row"
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                            >
                              <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                <div>{item.eventAt.slice(0, 10)}</div>
                                <div className="text-[10px] text-slate-400">
                                  {item.quarterKey}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.hotelCode || 'NEW'}
                                </div>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {item.hotelName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.chain || 'Independent Hotel'} · {item.starRating}★
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  {item.city}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.country}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                                {item.managedBy}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                                {item.contractStartDate || '—'} →{' '}
                                {item.contractEndDate || '—'}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  {item.recordedBy}
                                </div>
                                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                  {item.source === 'catalog_2026'
                                    ? '2026 New Contract Catalog'
                                    : item.source === 'contract_auto_add'
                                    ? 'Added via Contract Workflow'
                                    : item.source === 'manual_add'
                                    ? 'Added in Hotels Directory'
                                    : item.source}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {totalAddedPages > 1 && (
                      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900">
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          Page {safeAddedPage} of {totalAddedPages} (
                          {report.newlyAddedInPeriod.length.toLocaleString()} added properties)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={safeAddedPage <= 1}
                            onClick={() =>
                              setAddedListPage((p) => Math.max(1, p - 1))
                            }
                            className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Previous
                          </button>
                          <button
                            type="button"
                            disabled={safeAddedPage >= totalAddedPages}
                            onClick={() =>
                              setAddedListPage((p) =>
                                Math.min(totalAddedPages, p + 1)
                              )
                            }
                            className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* TAB 4: REMOVED HOTELS */}
          {activeTab === 'removed_list' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              {report.removedInPeriod.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <MinusCircle className="w-9 h-9 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    No removed hotels logged for {report.periodLabel}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    All property removals recorded in Hotels &amp; Properties appear here and reduce destination and Market Manager net counts.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Removal Date</th>
                        <th className="py-3 px-3">Property &amp; Code</th>
                        <th className="py-3 px-3">Destination</th>
                        <th className="py-3 px-3">Market Manager</th>
                        <th className="py-3 px-4">Removal Reason</th>
                        <th className="py-3 px-3">Removed By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {report.removedInPeriod.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                        >
                          <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {item.eventAt.slice(0, 10)}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {item.hotelCode || 'NO CODE'}
                            </div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {item.hotelName}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.city}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.country}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                            {item.managedBy}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                            {item.reason || '—'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                            {item.recordedBy}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: START OF YEAR VS END OF YEAR / NEXT YEAR LISTS */}
          {activeTab === 'start_vs_end_lists' && (() => {
            const activeSnapshotList =
              listSide === 'end' ? report.endOfYearList : report.startOfYearList;
            const pageSize = 100;
            const totalListPages = Math.max(
              1,
              Math.ceil(activeSnapshotList.length / pageSize)
            );
            const safeListPage = Math.min(listPage, totalListPages);
            const pagedSnapshotRows = activeSnapshotList.slice(
              (safeListPage - 1) * pageSize,
              safeListPage * pageSize
            );

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      data-testid="list-side-end-btn"
                      onClick={() => {
                        setListSide('end');
                        setListPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap tabular-nums cursor-pointer ${
                        listSide === 'end'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      End of {selectedYear} / Start of {selectedYear + 1} (
                      {report.endOfYearList.length.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      data-testid="list-side-start-btn"
                      onClick={() => {
                        setListSide('start');
                        setListPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap tabular-nums cursor-pointer ${
                        listSide === 'start'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Beginning of {selectedYear} — Jan 1 (
                      {report.startOfYearList.length.toLocaleString()})
                    </button>
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {listSide === 'end' ? (
                      <span>
                        Showing{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {report.endOfYearList.length.toLocaleString()}
                        </strong>{' '}
                        properties (
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {report.endOfYearList
                            .filter((h) => h.isNewSinceYearStart)
                            .length.toLocaleString()}
                        </strong>{' '}
                        newly added since Jan 1, {selectedYear})
                      </span>
                    ) : (
                      <span>
                        Showing exact Jan 1, {selectedYear} baseline of{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {report.startOfYearList.length.toLocaleString()}
                        </strong>{' '}
                        properties
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4">Code &amp; Property</th>
                          <th className="py-3 px-3">Destination</th>
                          <th className="py-3 px-3">Market Manager</th>
                          <th className="py-3 px-3">Contract Window</th>
                          <th className="py-3 px-3">Directory Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pagedSnapshotRows.map((h) => {
                          const isNew =
                            'isNewSinceYearStart' in h && h.isNewSinceYearStart;
                          return (
                            <tr
                              key={`${listSide}-${h.hotelId}`}
                              data-testid="directory-snapshot-hotel-row"
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                            >
                              <td className="py-2.5 px-4">
                                <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {h.hotelCode || 'NEW'}
                                </div>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {h.hotelName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {h.chain || 'Independent Hotel'} · {h.starRating}★
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  {h.city}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {h.country}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                                {h.managedBy}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                                {h.contractStartDate || '—'} →{' '}
                                {h.contractEndDate || '—'}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {listSide === 'start' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Jan 1 {selectedYear} Baseline
                                  </span>
                                ) : isNew ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    Newly Added in {selectedYear}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                    Carried Over from Jan 1
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {totalListPages > 1 && (
                    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900">
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Page {safeListPage} of {totalListPages} (
                        {activeSnapshotList.length.toLocaleString()} properties)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeListPage <= 1}
                          onClick={() =>
                            setListPage((p) => Math.max(1, p - 1))
                          }
                          className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={safeListPage >= totalListPages}
                          onClick={() =>
                            setListPage((p) =>
                              Math.min(totalListPages, p + 1)
                            )
                          }
                          className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
