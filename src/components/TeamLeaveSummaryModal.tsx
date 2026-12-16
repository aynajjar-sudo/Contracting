import React, { useMemo, useState } from 'react';
import {
  X,
  Download,
  Search,
  CalendarDays,
  Check,
  RotateCcw,
  Lock,
  Users,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ShieldCheck,
  CalendarRange,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import {
  buildTeamLeaveSummaryReport,
  formatLeaveDays,
  type TeamLeaveSummaryMemberRow,
} from '../utils/leaveBalanceUtils.ts';
import {
  buildTeamLeaveCalendar,
  formatShortLeaveDuration,
  type CalendarDaySummary,
  type CalendarLeaveOccurrence,
  type CalendarLeaveTypeFilter,
} from '../utils/teamLeaveCalendar.ts';
import {
  canApproveOrRejectLeaveRecall,
  canApproveOrRejectLeaveRequest,
  canViewTeamLeaveSummary,
} from '../utils/rolePermissions.ts';
import type { LeaveApprovalStatus } from '../types/crm.ts';

interface TeamLeaveSummaryModalProps {
  isOpen?: boolean;
  onClose: () => void;
  initialViewMode?: SummaryViewMode;
}

type SummaryViewMode = 'balances' | 'ledger' | 'calendar';
type DepartmentFilter =
  | 'all'
  | 'market_manager'
  | 'sourcing_leadership'
  | 'sourcing_data_entry'
  | 'sourcing_qc'
  | 'head';
type RequestStatusFilter =
  | 'all'
  | 'pending_approval'
  | 'approved'
  | 'recall_pending'
  | 'recalled'
  | 'rejected';

const getLeaveStatusDisplay = (status: LeaveApprovalStatus): { label: string; className: string } => {
  switch (status) {
    case 'approved':
      return {
        label: 'Approved',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-600/40',
      };
    case 'pending_sourcing_leadership':
      return {
        label: 'Pending Sourcing Supervision',
        className: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-[#DFB746] dark:border-[#C59B27]/40',
      };
    case 'pending_head_of_contracting':
      return {
        label: 'Pending Head Approval',
        className: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-[#DFB746] dark:border-[#C59B27]/40',
      };
    case 'recall_pending_sourcing_leadership':
      return {
        label: 'Recall Pending (Supervision)',
        className: 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-500/40',
      };
    case 'recall_pending_head_of_contracting':
      return {
        label: 'Recall Pending (Head)',
        className: 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-500/40',
      };
    case 'recalled':
      return {
        label: 'Recalled · Balance Restored',
        className: 'bg-neutral-100 text-emerald-700 border-emerald-300 dark:bg-neutral-900 dark:text-emerald-300 dark:border-emerald-500/40',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        className: 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-600/40',
      };
  }
};

const getDutyStatusStyle = (leaveStatus: string): string => {
  if (leaveStatus === 'yearly_vacation' || leaveStatus === 'on_annual_leave') {
    return 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/40';
  }
  if (leaveStatus === 'on_sick_leave') {
    return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/40';
  }
  if (leaveStatus === 'short_leave') {
    return 'bg-[#C59B27]/15 text-[#8c6910] dark:text-[#DFB746] border-[#C59B27]/40';
  }
  return 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/30';
};

export const TeamLeaveSummaryModal: React.FC<TeamLeaveSummaryModalProps> = ({
  isOpen = true,
  onClose,
  initialViewMode = 'balances',
}) => {
  const {
    currentUser,
    teamMembers,
    leaveRequests,
    approveLeaveRequest,
    rejectLeaveRequest,
    approveLeaveRecall,
    rejectLeaveRecall,
  } = useCRM();

  const nowDate = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () =>
      `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(
        nowDate.getDate()
      ).padStart(2, '0')}`,
    [nowDate]
  );

  const [viewMode, setViewMode] = useState<SummaryViewMode>(initialViewMode);

  React.useEffect(() => {
    if (isOpen) {
      setViewMode(initialViewMode);
    }
  }, [isOpen, initialViewMode]);
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentFilter>('all');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState<CalendarLeaveTypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<RequestStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [calendarYear, setCalendarYear] = useState<number>(() => nowDate.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(() => nowDate.getMonth());
  const [includePendingInCalendar, setIncludePendingInCalendar] = useState<boolean>(false);
  const [highlightGapsOnly, setHighlightGapsOnly] = useState<boolean>(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  const hasAccess = canViewTeamLeaveSummary(currentUser);
  const report = useMemo(
    () => buildTeamLeaveSummaryReport(teamMembers, leaveRequests),
    [teamMembers, leaveRequests]
  );

  const calendarModel = useMemo(
    () =>
      buildTeamLeaveCalendar(teamMembers, leaveRequests, {
        year: calendarYear,
        monthZeroIndexed: calendarMonth,
        departmentFilter,
        leaveTypeFilter,
        searchQuery,
        includePending: includePendingInCalendar,
        todayIso,
      }),
    [
      teamMembers,
      leaveRequests,
      calendarYear,
      calendarMonth,
      departmentFilter,
      leaveTypeFilter,
      searchQuery,
      includePendingInCalendar,
      todayIso,
    ]
  );

  const activeCalendarDay: CalendarDaySummary | undefined = useMemo(() => {
    if (selectedCalendarDate) {
      const exact = calendarModel.days.find((d) => d.isoDate === selectedCalendarDate);
      if (exact) return exact;
    }
    return (
      calendarModel.days.find((d) => d.isoDate === calendarModel.defaultSelectedIsoDate) ??
      calendarModel.days.find((d) => d.inCurrentMonth) ??
      calendarModel.days[0]
    );
  }, [calendarModel, selectedCalendarDate]);

  const handleShiftCalendarMonth = (delta: number) => {
    const next = new Date(calendarYear, calendarMonth + delta, 1);
    setCalendarYear(next.getFullYear());
    setCalendarMonth(next.getMonth());
    setSelectedCalendarDate(null);
  };

  const handleJumpCalendarMonthKey = (monthKey: string) => {
    const [yStr, mStr] = monthKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      setCalendarYear(y);
      setCalendarMonth(m);
      setSelectedCalendarDate(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRows = useMemo(() => {
    return report.rows.filter((row) => {
      if (departmentFilter !== 'all' && row.departmentKey !== departmentFilter) return false;
      if (normalizedQuery) {
        const hay = `${row.name} ${row.departmentLabel} ${row.title} ${row.leaveStatus}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [report.rows, departmentFilter, normalizedQuery]);

  const filteredLedger = useMemo(() => {
    return report.ledger.filter((entry) => {
      const req = entry.request;
      if (departmentFilter !== 'all') {
        const mappedDept: TeamLeaveSummaryMemberRow['departmentKey'] =
          req.staffRole === 'head_of_contracting'
            ? 'head'
            : req.staffRole === 'sourcing_leadership'
            ? 'sourcing_leadership'
            : req.staffRole === 'contracting'
            ? 'market_manager'
            : req.staffRole === 'sourcing_qc'
            ? 'sourcing_qc'
            : 'sourcing_data_entry';
        if (mappedDept !== departmentFilter) return false;
      }

      if (statusFilter === 'pending_approval') {
        if (
          req.status !== 'pending_sourcing_leadership' &&
          req.status !== 'pending_head_of_contracting'
        ) {
          return false;
        }
      } else if (statusFilter === 'approved') {
        if (req.status !== 'approved') return false;
      } else if (statusFilter === 'recall_pending') {
        if (
          req.status !== 'recall_pending_sourcing_leadership' &&
          req.status !== 'recall_pending_head_of_contracting'
        ) {
          return false;
        }
      } else if (statusFilter === 'recalled') {
        if (req.status !== 'recalled') return false;
      } else if (statusFilter === 'rejected') {
        if (req.status !== 'rejected') return false;
      }

      if (normalizedQuery) {
        const hay = `${req.staffName} ${entry.departmentLabel} ${req.leaveType} ${req.leavePeriod} ${req.reason} ${req.recallReason || ''} ${req.status}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [report.ledger, departmentFilter, statusFilter, normalizedQuery]);

  if (!isOpen) return null;

  const handleExportSummaryCSV = () => {
    const headers = [
      'Section',
      'Staff Name',
      'Department',
      'Current Duty / Leave Status',
      'Annual Allowance (Days)',
      'Used Days',
      'Remaining Balance (Days)',
      'Short Permissions (Hours)',
      'Sick Leave (Days)',
      'Approved Requests',
      'Pending Requests',
      'Recall Pending',
      'Recalled Requests',
      'Leave Period / Impact',
      'Request Dates',
      'Request Status & Reviewer Notes',
    ];

    const rows: (string | number)[][] = [];

    report.rows.forEach((r) => {
      rows.push([
        'Staff Balance Summary',
        r.name,
        r.departmentLabel,
        r.leaveStatus.replace(/_/g, ' '),
        formatLeaveDays(r.totalDays),
        formatLeaveDays(r.usedDays),
        formatLeaveDays(r.remainingDays),
        formatLeaveDays(r.shortHours),
        formatLeaveDays(r.sickDays),
        r.approvedCount,
        r.pendingCount,
        r.recallPendingCount,
        r.recalledCount,
        r.latestRequest ? r.latestRequest.leavePeriod : '—',
        r.latestRequest ? `${r.latestRequest.startDate} to ${r.latestRequest.endDate}` : '—',
        r.latestRequest ? r.latestRequest.status.replace(/_/g, ' ') : 'No requests',
      ]);
    });

    report.ledger.forEach((e) => {
      rows.push([
        'Leave Request Ledger',
        e.request.staffName,
        e.departmentLabel,
        e.request.leaveType.replace(/_/g, ' '),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        `${e.request.leavePeriod} | ${e.impactSummary}`,
        `${e.request.startDate} to ${e.request.endDate}`,
        `${e.request.status.replace(/_/g, ' ')} | ${e.request.recallReviewedBy || e.request.reviewedBy || e.approverAuthorityLabel}`,
      ]);
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `NOW_Head_Team_Leave_Summary_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-neutral-900/50 dark:bg-black/85 backdrop-blur-md">
      <div
        className="bg-white dark:bg-[#0C0C0E] border border-[#C59B27]/40 rounded-2xl w-full max-w-7xl max-h-[92vh] flex flex-col overflow-hidden text-neutral-900 dark:text-slate-100 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-leave-summary-title"
        data-testid="team-leave-summary-modal"
      >
        {/* Top Bar Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C59B27]/15 border border-[#C59B27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746] shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="team-leave-summary-title"
                  className="text-base font-extrabold tracking-tight text-neutral-900 dark:text-white"
                >
                  Team Leave Summary Report
                </h2>
                <span className="text-xs text-neutral-400 dark:text-neutral-500" aria-hidden="true">&middot;</span>
                <span className="text-xs font-semibold text-[#8c6910] dark:text-[#DFB746]">
                  Head of Contracting Oversight
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Aggregated leave balances, active duty status, monthly coverage calendar, and recall approvals across all {report.totals.staffCount} staff members.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasAccess && (
              <button
                type="button"
                onClick={handleExportSummaryCSV}
                className="px-3.5 py-2 rounded-lg bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Team Leave Summary"
              className="p-2 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!hasAccess ? (
          <div className="p-10 text-center space-y-3">
            <Lock className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto" />
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">Head of Contracting Access Only</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
              The Team Leave Summary report is restricted exclusively to the Head of Contracting (Amer Alnajjar).
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-neutral-50 dark:bg-[#09090B]">
            {/* Executive Summary KPI Strip (shown on Balances & Ledger; Calendar uses its dedicated Monthly Coverage Strip to preserve full-month viewport fit) */}
            {viewMode !== 'calendar' && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] divide-y md:divide-y-0 md:divide-x divide-neutral-200 dark:divide-neutral-800 overflow-hidden shadow-2xs">
              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Team Allowance
                </span>
                <div className="text-lg font-black text-neutral-900 dark:text-white tabular-nums mt-0.5">
                  {formatLeaveDays(report.totals.totalAllowanceDays)}{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Days</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {report.totals.staffCount} Staff Members
                </span>
              </div>

              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Total Used Days
                </span>
                <div className="text-lg font-black text-[#8c6910] dark:text-[#DFB746] tabular-nums mt-0.5">
                  {formatLeaveDays(report.totals.totalUsedDays)}{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Days</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {report.totals.approvedCount} Approved Leaves
                </span>
              </div>

              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Remaining Balance
                </span>
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {formatLeaveDays(report.totals.totalRemainingDays)}{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Days</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {report.totals.activeDutyStaffCount} Active &bull; {report.totals.onLeaveStaffCount} On Leave
                </span>
              </div>

              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Permissions &amp; Sick
                </span>
                <div className="text-lg font-black text-neutral-900 dark:text-white tabular-nums mt-0.5">
                  {formatLeaveDays(report.totals.totalShortHours)}h{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    / {formatLeaveDays(report.totals.totalSickDays)}d Sick
                  </span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Quarter &amp; Half-Day Grants</span>
              </div>

              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Pending Queue
                </span>
                <div className="text-lg font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {report.totals.pendingApprovalCount}{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    Leave &bull; {report.totals.recallPendingCount} Recall
                  </span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Awaiting Manager Action</span>
              </div>

              <div className="p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                  Recalled &amp; Restored
                </span>
                <div className="text-lg font-black text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
                  +{formatLeaveDays(report.totals.totalRestoredDays)}{' '}
                  <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Days</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {report.totals.recalledCount} Recalled Request(s)
                </span>
              </div>
            </div>
            )}

            {actionNotice && (
              <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between">
                <span>{actionNotice}</span>
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="text-xs text-emerald-700 dark:text-emerald-300 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Controls Bar: Sub-Views + Department Filter + Status/Type Filter + Search */}
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="inline-flex flex-wrap rounded-lg bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-neutral-800 text-xs gap-1">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'balances'}
                    onClick={() => setViewMode('balances')}
                    className={`px-2.5 py-1.5 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'balances'
                        ? 'bg-[#C59B27] text-black font-black'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Staff Balances ({filteredRows.length})</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'ledger'}
                    onClick={() => setViewMode('ledger')}
                    className={`px-2.5 py-1.5 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'ledger'
                        ? 'bg-[#C59B27] text-black font-black'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Requests &amp; Recalls ({filteredLedger.length})</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'calendar'}
                    onClick={() => setViewMode('calendar')}
                    data-testid="team-leave-calendar-tab"
                    className={`px-2.5 py-1.5 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'calendar'
                        ? 'bg-[#C59B27] text-black font-black'
                        : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>Calendar View</span>
                  </button>
                </div>

                <select
                  aria-label="Filter summary by department"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value as DepartmentFilter)}
                  className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none cursor-pointer"
                >
                  <option value="all">All Departments ({report.totals.staffCount})</option>
                  <option value="market_manager">Market Managers</option>
                  <option value="sourcing_leadership">Sourcing Supervision</option>
                  <option value="sourcing_data_entry">Sourcing Data Entry (L1)</option>
                  <option value="sourcing_qc">Sourcing QC (L2)</option>
                  <option value="head">Head of Contracting</option>
                </select>

                {viewMode === 'calendar' && (
                  <select
                    aria-label="Filter calendar by leave type"
                    value={leaveTypeFilter}
                    onChange={(e) => setLeaveTypeFilter(e.target.value as CalendarLeaveTypeFilter)}
                    className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Leave Types</option>
                    <option value="annual_leave">Annual / Emergency Leave</option>
                    <option value="sick_leave">Sick Leave</option>
                    <option value="short_permission">Short Permission</option>
                  </select>
                )}

                {viewMode === 'ledger' && (
                  <select
                    aria-label="Filter leave requests by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as RequestStatusFilter)}
                    className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Request Statuses ({report.totals.totalRequestsCount})</option>
                    <option value="pending_approval">Pending Approval ({report.totals.pendingApprovalCount})</option>
                    <option value="approved">Approved ({report.totals.approvedCount})</option>
                    <option value="recall_pending">Recall Pending Approval ({report.totals.recallPendingCount})</option>
                    <option value="recalled">Recalled / Restored ({report.totals.recalledCount})</option>
                    <option value="rejected">Rejected ({report.totals.rejectedCount})</option>
                  </select>
                )}
              </div>

              <div className="relative w-full sm:w-52 shrink-0">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search staff or reason..."
                  aria-label="Search team leave summary"
                  className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:border-[#C59B27] focus:outline-none"
                />
              </div>
            </div>

            {/* VIEW 1: AGGREGATED STAFF BALANCES & STATUS TABLE */}
            {viewMode === 'balances' && (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-100 dark:bg-black text-[10px] uppercase tracking-wider font-extrabold text-neutral-600 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                        <th className="py-2.5 px-3">Staff Member</th>
                        <th className="py-2.5 px-2">Department</th>
                        <th className="py-2.5 px-2">Duty / Leave Status</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Allowance</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Used</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Remaining</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Short Hrs</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Sick Days</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Req (A/P/R)</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">Latest Leave Window</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/80">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                            No team members match the current department or search filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => (
                          <tr key={row.memberId} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <StaffAvatar name={row.name} role={row.role} size="sm" />
                                <div className="min-w-0">
                                  <div className="font-bold text-neutral-900 dark:text-white truncate">{row.name}</div>
                                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono truncate">
                                    {row.dutyShift}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-neutral-700 dark:text-neutral-300 font-medium whitespace-nowrap">
                              {row.departmentLabel}
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border capitalize ${getDutyStatusStyle(
                                  row.leaveStatus
                                )}`}
                              >
                                {row.leaveStatus.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                              {formatLeaveDays(row.totalDays)}d
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#8c6910] dark:text-[#DFB746]">
                              {formatLeaveDays(row.usedDays)}d
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                <span className="font-mono tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400">
                                  {formatLeaveDays(row.remainingDays)}d
                                </span>
                                <div className="w-10 bg-neutral-200 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden hidden sm:block">
                                  <div
                                    className="h-full bg-emerald-500"
                                    style={{ width: `${row.percentRemaining}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                              {formatLeaveDays(row.shortHours)}h
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                              {formatLeaveDays(row.sickDays)}d
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">{row.approvedCount}</span>
                              <span className="text-neutral-400 dark:text-neutral-600 mx-0.5">/</span>
                              <span className="text-amber-600 dark:text-amber-400 font-bold">
                                {row.pendingCount + row.recallPendingCount}
                              </span>
                              <span className="text-neutral-400 dark:text-neutral-600 mx-0.5">/</span>
                              <span className="text-sky-700 dark:text-sky-400 font-bold">{row.recalledCount}</span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                              {row.latestRequest ? (
                                <div>
                                  <span className="font-semibold text-neutral-900 dark:text-white">
                                    {row.latestRequest.leavePeriod}
                                  </span>
                                  <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                                    {row.latestRequest.startDate}
                                    {row.latestRequest.endDate !== row.latestRequest.startDate
                                      ? ` → ${row.latestRequest.endDate}`
                                      : ''}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-neutral-400 dark:text-neutral-500">No requests</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 2: ALL LEAVE REQUESTS & RECALL LEDGER TABLE */}
            {viewMode === 'ledger' && (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-100 dark:bg-black text-[10px] uppercase tracking-wider font-extrabold text-neutral-600 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                        <th className="py-2.5 px-3">Staff Member</th>
                        <th className="py-2.5 px-2.5">Leave Type &amp; Period</th>
                        <th className="py-2.5 px-2.5 whitespace-nowrap">Dates</th>
                        <th className="py-2.5 px-2.5">Balance Impact</th>
                        <th className="py-2.5 px-2.5">Status</th>
                        <th className="py-2.5 px-2.5">Approval &amp; Recall Notes</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Head Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/80">
                      {filteredLedger.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                            No leave requests match the selected department, status, or search filters.
                          </td>
                        </tr>
                      ) : (
                        filteredLedger.map((entry) => {
                          const req = entry.request;
                          const badge = getLeaveStatusDisplay(req.status);
                          const canHeadApproveLeave = canApproveOrRejectLeaveRequest(currentUser, req);
                          const canHeadApproveRecall = canApproveOrRejectLeaveRecall(currentUser, req);

                          return (
                            <tr key={req.id} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                              <td className="py-2.5 px-3">
                                <div className="font-bold text-neutral-900 dark:text-white">{req.staffName}</div>
                                <div className="text-[10px] text-neutral-500 dark:text-neutral-400">{entry.departmentLabel}</div>
                              </td>
                              <td className="py-2.5 px-2.5">
                                <div className="font-semibold text-neutral-800 dark:text-neutral-200 capitalize">
                                  {req.leaveType.replace(/_/g, ' ')}
                                </div>
                                <div className="text-[11px] font-mono text-[#8c6910] dark:text-[#DFB746] tabular-nums">
                                  {req.leavePeriod}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono tabular-nums text-[11px] text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                                {req.startDate}
                                {req.endDate !== req.startDate && (
                                  <span className="block text-neutral-500 dark:text-neutral-400">→ {req.endDate}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-2.5 text-[11px] font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                                {entry.impactSummary}
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 text-[11px] text-neutral-700 dark:text-neutral-300 max-w-[240px]">
                                <div className="truncate" title={req.reason}>
                                  {req.reason}
                                </div>
                                {req.recallReason && (
                                  <div className="text-[10px] text-sky-700 dark:text-sky-300 truncate" title={req.recallReason}>
                                    Recall: {req.recallReason}
                                  </div>
                                )}
                                {(req.recallReviewedBy || req.reviewedBy) && (
                                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                    By: {req.recallReviewedBy || req.reviewedBy}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                {canHeadApproveLeave ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        approveLeaveRequest(req.id, currentUser.name);
                                        setActionNotice(
                                          `Approved ${req.staffName}'s ${req.leavePeriod} leave and updated remaining balance.`
                                        );
                                      }}
                                      className="px-2 py-1 rounded bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Approve</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        rejectLeaveRequest(req.id, currentUser.name);
                                        setActionNotice(`Rejected ${req.staffName}'s leave request.`);
                                      }}
                                      className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/70 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-200 font-bold text-[10px] cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : canHeadApproveRecall ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = approveLeaveRecall(req.id, currentUser.name);
                                        if (res.success) {
                                          setActionNotice(
                                            `Recall approved for ${req.staffName}. Deducted leave returned to balance.`
                                          );
                                        }
                                      }}
                                      className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Approve Recall</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        rejectLeaveRecall(req.id, currentUser.name);
                                        setActionNotice(
                                          `Recall declined for ${req.staffName}. Original leave remains active.`
                                        );
                                      }}
                                      className="px-2 py-1 rounded bg-neutral-200 hover:bg-neutral-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-rose-700 dark:text-rose-300 font-bold text-[10px] cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-neutral-500">
                                    {entry.approverAuthorityLabel}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 3: TEAM LEAVE CALENDAR & RESOURCE GAP VISUALIZATION */}
            {viewMode === 'calendar' && (
              <div className="space-y-2.5" data-testid="team-leave-calendar-view">
                {/* Calendar Month Navigation, Gap Spotlight Toggle & Leave-Type Legend */}
                <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-lg bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleShiftCalendarMonth(-1)}
                        aria-label="Previous month"
                        className="px-2 py-1 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span
                        className="px-2.5 py-1 text-xs font-extrabold text-neutral-900 dark:text-white min-w-[124px] text-center tabular-nums"
                        data-testid="calendar-month-label"
                      >
                        {calendarModel.monthLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleShiftCalendarMonth(1)}
                        aria-label="Next month"
                        className="px-2 py-1 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCalendarYear(nowDate.getFullYear());
                        setCalendarMonth(nowDate.getMonth());
                        setSelectedCalendarDate(todayIso);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 hover:border-[#C59B27] text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:text-[#8c6910] dark:hover:text-[#DFB746] transition whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Today
                    </button>

                    {calendarModel.availableMonthKeys.length > 0 && (
                      <div className="hidden md:flex items-center gap-1 pl-2 border-l border-neutral-200 dark:border-neutral-800">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-500 mr-1">
                          Scheduled:
                        </span>
                        {calendarModel.availableMonthKeys.slice(0, 4).map((mk) => (
                          <button
                            key={mk}
                            type="button"
                            onClick={() => handleJumpCalendarMonthKey(mk)}
                            className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums transition whitespace-nowrap shrink-0 cursor-pointer ${
                              calendarModel.monthKey === mk
                                ? 'bg-amber-50 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/50 font-bold'
                                : 'bg-neutral-50 dark:bg-black text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-white'
                            }`}
                          >
                            {mk}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setHighlightGapsOnly((v) => !v)}
                      aria-pressed={highlightGapsOnly}
                      data-testid="highlight-gaps-toggle"
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                        highlightGapsOnly
                          ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-500/60'
                          : 'bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:border-amber-500/50 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {highlightGapsOnly ? 'Showing Gap Days Spotlight' : 'Highlight Coverage Gaps'}
                    </button>

                    <label className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-200 font-semibold cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={includePendingInCalendar}
                        onChange={(e) => setIncludePendingInCalendar(e.target.checked)}
                        className="accent-[#C59B27] w-3.5 h-3.5 rounded cursor-pointer"
                      />
                      <span>Overlay Pending</span>
                    </label>

                    <div className="hidden xl:flex flex-wrap items-center gap-2.5 text-[11px] text-neutral-600 dark:text-neutral-300 border-l border-neutral-200 dark:border-neutral-800 pl-3">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/80 border border-emerald-400" />
                        <span>Annual</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/80 border border-rose-400" />
                        <span>Sick</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-sky-500/80 border border-sky-400" />
                        <span>Short</span>
                      </span>
                      {includePendingInCalendar && (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#C59B27]/40 border border-dashed border-[#8c6910] dark:border-[#DFB746]" />
                          <span>Pending</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <span className="px-1 py-0 rounded-xs bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/50 text-[9px] font-bold">
                          LOW
                        </span>
                        <span>Caution</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="px-1 py-0 rounded-xs bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/50 text-[9px] font-bold">
                          GAP
                        </span>
                        <span>Critical</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Month Resource Coverage Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800 overflow-hidden">
                  <div className="px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                      Approved Leaves ({calendarModel.monthLabel})
                    </span>
                    <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      {calendarModel.totals.confirmedPersonDays}{' '}
                      <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        Staff-Days · {calendarModel.totals.activeRequestsInMonth} Request(s)
                      </span>
                    </div>
                  </div>

                  <div className="px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                      Approved Mix (Requests)
                    </span>
                    <div className="text-xs font-bold text-neutral-900 dark:text-white tabular-nums mt-1 flex items-center gap-2">
                      <span className="text-emerald-700 dark:text-emerald-300">{calendarModel.totals.approvedByTypeCount.annual} Annual</span>
                      <span className="text-neutral-400 dark:text-neutral-600">/</span>
                      <span className="text-rose-700 dark:text-rose-300">{calendarModel.totals.approvedByTypeCount.sick} Sick</span>
                      <span className="text-neutral-400 dark:text-neutral-600">/</span>
                      <span className="text-sky-700 dark:text-sky-300">{calendarModel.totals.approvedByTypeCount.short} Short</span>
                    </div>
                  </div>

                  <div className="px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                      Coverage Gap Days
                    </span>
                    <div className="text-sm font-black tabular-nums mt-0.5 flex items-baseline gap-2">
                      <span
                        className={
                          calendarModel.totals.criticalGapDays > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : calendarModel.totals.cautionGapDays > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {calendarModel.totals.criticalGapDays} Critical
                      </span>
                      <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        · {calendarModel.totals.cautionGapDays} Caution · Floor {calendarModel.totals.lowestCoveragePercent}%
                      </span>
                    </div>
                  </div>

                  <div className="px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                      Peak Concurrent Absence
                    </span>
                    {calendarModel.totals.peakGapDay ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCalendarDate(calendarModel.totals.peakGapDay!.isoDate)
                        }
                        className="text-left group cursor-pointer mt-0.5"
                      >
                        <div className="text-sm font-black text-neutral-900 dark:text-white group-hover:text-[#8c6910] dark:group-hover:text-[#DFB746] transition tabular-nums">
                          {calendarModel.totals.peakGapDay.absentCount} Off{' '}
                          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                            on {calendarModel.totals.peakGapDay.isoDate} (
                            {calendarModel.totals.peakGapDay.coveragePercent}% Active)
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                        100% Full Team Coverage
                      </div>
                    )}
                  </div>
                </div>

                {/* Flagged Coverage Risk Dates Quick-Jump Bar */}
                {calendarModel.flaggedGapDays.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 text-[11px]"
                    data-testid="flagged-gap-days-bar"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Coverage Risk Dates ({calendarModel.flaggedGapDays.length}):</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {calendarModel.flaggedGapDays.map((gap) => {
                        const isFocused = activeCalendarDay?.isoDate === gap.isoDate;
                        const shortDate = new Date(`${gap.isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          timeZone: 'UTC',
                        });
                        return (
                          <button
                            key={gap.isoDate}
                            type="button"
                            onClick={() => setSelectedCalendarDate(gap.isoDate)}
                            data-testid={`gap-jump-${gap.isoDate}`}
                            title={gap.summary}
                            className={`px-2 py-0.5 rounded-md border font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                              isFocused
                                ? 'bg-[#C59B27] text-black border-[#DFB746]'
                                : gap.gapLevel === 'critical'
                                ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-500/50 hover:bg-rose-100 dark:hover:bg-rose-950'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-500/45 hover:bg-amber-100 dark:hover:bg-amber-950'
                            }`}
                          >
                            <span>{shortDate}</span>
                            <span className="opacity-80 font-mono text-[10px]">
                              {gap.gapLevel === 'critical' ? 'GAP' : 'LOW'} {gap.absentCount} off ({gap.coveragePercent}%)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Split Workspace: Monthly Calendar Grid (8 cols) + Selected Day Resource Coverage Inspector (4 cols) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                  {/* Left 8 cols: Monthly 7-column Custom CSS Grid */}
                  <div className="xl:col-span-8 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] overflow-hidden">
                    <div className="grid grid-cols-7 bg-neutral-100 dark:bg-black border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-extrabold uppercase tracking-wider">
                      {[
                        { label: 'Sun', wknd: false },
                        { label: 'Mon', wknd: false },
                        { label: 'Tue', wknd: false },
                        { label: 'Wed', wknd: false },
                        { label: 'Thu', wknd: false },
                        { label: 'Fri', wknd: true },
                        { label: 'Sat', wknd: true },
                      ].map((d) => (
                        <div
                          key={d.label}
                          className={`py-1.5 px-2 text-center border-r last:border-r-0 border-neutral-200 dark:border-neutral-800/80 ${
                            d.wknd ? 'text-neutral-500' : 'text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {d.label}
                          {d.wknd && (
                            <span className="hidden sm:inline text-[9px] text-neutral-400 dark:text-neutral-600 ml-1">
                              Wknd
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    <div
                      className="grid grid-cols-7 divide-x divide-y divide-neutral-200 dark:divide-neutral-800/90"
                      data-testid="team-leave-calendar-grid"
                    >
                      {calendarModel.days.map((day) => {
                        const isSelected = activeCalendarDay?.isoDate === day.isoDate;
                        const isToday = day.isoDate === todayIso;
                        const visibleOccurrences = day.occurrences.slice(0, 2);
                        const overflowCount = day.occurrences.length - visibleOccurrences.length;
                        const isDimmedByGapFilter =
                          highlightGapsOnly && day.gapLevel === 'normal' && !isSelected;

                        const cellToneClass = isSelected
                          ? 'bg-amber-50/90 dark:bg-[#1a160c] ring-1 ring-inset ring-[#C59B27]'
                          : !day.inCurrentMonth
                          ? 'bg-neutral-50 dark:bg-[#08080A] opacity-40'
                          : isDimmedByGapFilter
                          ? 'bg-neutral-100 dark:bg-[#0A0A0C] opacity-40 hover:opacity-80'
                          : day.gapLevel === 'critical'
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          : day.gapLevel === 'caution'
                          ? 'bg-amber-50/60 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/35'
                          : day.isWeekend
                          ? 'bg-neutral-50/80 dark:bg-[#0B0B0D] hover:bg-neutral-100 dark:hover:bg-neutral-900/70'
                          : 'bg-white dark:bg-[#0F0F12] hover:bg-neutral-50 dark:hover:bg-neutral-900/80';

                        const getOccurrenceVisual = (occ: CalendarLeaveOccurrence) => {
                          const spanRadius =
                            occ.spanPosition === 'start'
                              ? 'rounded-l-md rounded-r-none border-l-2'
                              : occ.spanPosition === 'middle'
                              ? 'rounded-none border-x-0'
                              : occ.spanPosition === 'end'
                              ? 'rounded-r-md rounded-l-none border-r-2'
                              : 'rounded';

                          if (occ.approvalState === 'pending') {
                            return {
                              className: `${spanRadius} bg-amber-50 dark:bg-[#C59B27]/15 text-[#8c6910] dark:text-[#DFB746] border border-dashed border-[#C59B27]/60`,
                              badge:
                                occ.spanLengthDays > 1
                                  ? `${occ.dayIndexInSpan}/${occ.spanLengthDays}`
                                  : formatShortLeaveDuration(occ.parsedDays).replace(/\s*\(.*\)/, ''),
                            };
                          }

                          if (occ.leaveType === 'sick_leave') {
                            return {
                              className: `${spanRadius} bg-rose-50 dark:bg-rose-950/85 text-rose-700 dark:text-rose-200 border border-rose-300 dark:border-rose-500/45`,
                              badge:
                                occ.spanLengthDays > 1
                                  ? `Sick ${occ.dayIndexInSpan}/${occ.spanLengthDays}`
                                  : 'Sick',
                            };
                          }

                          if (occ.leaveType === 'short_permission') {
                            return {
                              className: `${spanRadius} bg-sky-50 dark:bg-sky-950/85 text-sky-700 dark:text-sky-200 border border-sky-300 dark:border-sky-500/45`,
                              badge: occ.parsedDays === 0.25 ? '2h' : occ.parsedDays === 0.5 ? '4h' : 'Short',
                            };
                          }

                          return {
                            className: `${spanRadius} bg-emerald-50 dark:bg-emerald-950/85 text-emerald-700 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/45`,
                            badge:
                              occ.spanLengthDays > 1
                                ? `${occ.dayIndexInSpan}/${occ.spanLengthDays}`
                                : formatShortLeaveDuration(occ.parsedDays).replace(/\s*\(.*\)/, ''),
                          };
                        };

                        return (
                          <button
                            key={day.isoDate}
                            type="button"
                            onClick={() => setSelectedCalendarDate(day.isoDate)}
                            data-testid="calendar-day-cell"
                            data-iso-date={day.isoDate}
                            data-gap-level={day.gapLevel}
                            className={`min-h-[72px] sm:min-h-[76px] p-1 text-left flex flex-col justify-between transition cursor-pointer ${cellToneClass}`}
                          >
                            <div className="space-y-0.5 w-full">
                              {/* Top Row: Day number + Gap Alert Tag */}
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded ${
                                    isToday
                                      ? 'bg-[#C59B27] text-black'
                                      : day.inCurrentMonth
                                      ? 'text-neutral-800 dark:text-neutral-200'
                                      : 'text-neutral-400 dark:text-neutral-500'
                                  }`}
                                >
                                  {day.day}
                                </span>

                                {day.gapLevel === 'critical' ? (
                                  <span className="text-[9px] font-black uppercase tracking-wide px-1 py-0.5 rounded bg-rose-50 dark:bg-rose-950/90 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/50 tabular-nums">
                                    GAP {day.consideredAbsentCount}
                                  </span>
                                ) : day.gapLevel === 'caution' ? (
                                  <span className="text-[9px] font-black uppercase tracking-wide px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-950/90 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/50 tabular-nums">
                                    LOW {day.consideredAbsentCount}
                                  </span>
                                ) : day.consideredAbsentCount > 0 ? (
                                  <span className="text-[9px] font-bold text-neutral-500 dark:text-neutral-400 tabular-nums">
                                    {day.consideredAbsentCount} off
                                  </span>
                                ) : null}
                              </div>

                              {/* Absent / Pending Staff Bars (max 2 + overflow counter) */}
                              <div className="space-y-0.5">
                                {visibleOccurrences.map((occ) => {
                                  const visual = getOccurrenceVisual(occ);
                                  const firstName = occ.staffName.split(' ')[0];
                                  return (
                                    <div
                                      key={occ.id}
                                      title={`${occ.staffName} (${occ.departmentLabel}) · ${occ.leaveType.replace(/_/g, ' ')} · ${occ.leavePeriod} · ${
                                        occ.approvalState === 'confirmed'
                                          ? 'Approved'
                                          : 'Pending Approval'
                                      }`}
                                      className={`px-1.5 py-0.5 text-[10px] leading-tight font-semibold flex items-center justify-between gap-1 ${visual.className}`}
                                    >
                                      <span className="truncate min-w-0">{firstName}</span>
                                      <span className="text-[9px] font-mono opacity-85 shrink-0 tabular-nums">
                                        {visual.badge}
                                      </span>
                                    </div>
                                  );
                                })}

                                {overflowCount > 0 && (
                                  <div className="text-[10px] font-bold text-[#8c6910] dark:text-[#DFB746] pl-0.5 tabular-nums">
                                    +{overflowCount} more off
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Bottom Coverage Hairline + Ratio */}
                            <div className="pt-1 mt-1 space-y-0.5 w-full">
                              <div className="h-1 w-full rounded-full bg-neutral-200 dark:bg-neutral-900 overflow-hidden">
                                <div
                                  className={`h-full ${
                                    day.gapLevel === 'critical'
                                      ? 'bg-rose-500'
                                      : day.gapLevel === 'caution'
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-500/70'
                                  }`}
                                  style={{ width: `${day.coveragePercent}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[9px] tabular-nums w-full">
                                <span
                                  className={
                                    day.gapLevel === 'critical'
                                      ? 'text-rose-700 dark:text-rose-300 font-bold'
                                      : day.gapLevel === 'caution'
                                      ? 'text-amber-700 dark:text-amber-300 font-bold'
                                      : 'text-neutral-500'
                                  }
                                >
                                  {day.activeAvailableCount}/{day.totalScopedStaff}
                                </span>
                                <span className="text-neutral-500 font-mono">
                                  {day.coveragePercent}%
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right 4 cols: Selected Day Resource Coverage & Absence Inspector */}
                  <div
                    className="xl:col-span-4 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-[#111113] p-4 space-y-4"
                    data-testid="calendar-day-inspector"
                  >
                    {activeCalendarDay && (
                      <>
                        {/* Selected Date Heading */}
                        <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                          <div>
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8c6910] dark:text-[#DFB746]">
                              Daily Resource &amp; Coverage Inspector
                            </div>
                            <h3 className="text-sm font-black text-neutral-900 dark:text-white mt-0.5 tabular-nums">
                              {new Date(`${activeCalendarDay.isoDate}T12:00:00Z`).toLocaleDateString(
                                'en-US',
                                {
                                  weekday: 'long',
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                  timeZone: 'UTC',
                                }
                              )}
                            </h3>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                              {activeCalendarDay.isWeekend
                                ? 'Weekend Window (Fri/Sat) · '
                                : 'Standard Working Day · '}
                              {activeCalendarDay.activeAvailableCount} of{' '}
                              {activeCalendarDay.totalScopedStaff} Staff On Duty (
                              {activeCalendarDay.coveragePercent}%)
                            </p>
                          </div>

                          <span
                            className={`px-2 py-1 rounded text-[10px] font-black uppercase border whitespace-nowrap shrink-0 ${
                              activeCalendarDay.gapLevel === 'critical'
                                ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/50'
                                : activeCalendarDay.gapLevel === 'caution'
                                ? 'bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/50'
                                : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                            }`}
                          >
                            {activeCalendarDay.gapLevel === 'critical'
                              ? 'Critical Gap'
                              : activeCalendarDay.gapLevel === 'caution'
                              ? 'Caution Overlap'
                              : 'Healthy Cover'}
                          </span>
                        </div>

                        {/* Resource Gap Warning Reasons */}
                        {activeCalendarDay.gapReasons.length > 0 && (
                          <div
                            className={`p-3 rounded-lg border text-xs space-y-1 ${
                              activeCalendarDay.gapLevel === 'critical'
                                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-600/50 text-rose-800 dark:text-rose-200'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-600/40 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            <div className="font-extrabold flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Potential Resource Gap Identified</span>
                            </div>
                            <ul className="space-y-0.5 text-[11px] list-disc list-inside opacity-95">
                              {activeCalendarDay.gapReasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Department Capacity Breakdown */}
                        <div className="space-y-2">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            Department Staffing Capacity
                          </div>
                          <div className="space-y-2">
                            {activeCalendarDay.departmentBreakdown.map((dept) => (
                              <div
                                key={dept.departmentKey}
                                className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                                    {dept.departmentLabel}
                                  </span>
                                  <span className="font-mono tabular-nums text-[11px]">
                                    <span
                                      className={
                                        dept.isGap
                                          ? 'text-amber-700 dark:text-amber-300 font-extrabold'
                                          : 'text-emerald-700 dark:text-emerald-400 font-bold'
                                      }
                                    >
                                      {dept.activeCount}/{dept.totalStaff} Active
                                    </span>
                                    {dept.absentCount > 0 && (
                                      <span className="text-neutral-500 dark:text-neutral-400">
                                        {' '}
                                        · {dept.absentCount} Off
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-neutral-200 dark:bg-neutral-900 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full transition-all ${
                                      dept.coveragePercent < 75
                                        ? 'bg-rose-500'
                                        : dept.isGap
                                        ? 'bg-amber-400'
                                        : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${dept.coveragePercent}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Staff Scheduled Off / Pending List */}
                        <div className="space-y-2">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                            <span>
                              Absences on Date ({activeCalendarDay.occurrences.length})
                            </span>
                            {activeCalendarDay.pendingCount > 0 && (
                              <span className="text-[#8c6910] dark:text-[#DFB746]">
                                {activeCalendarDay.pendingCount} Pending Decision
                              </span>
                            )}
                          </div>

                          {activeCalendarDay.occurrences.length === 0 ? (
                            <div className="p-4 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-center space-y-1">
                              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
                              <div className="text-xs font-bold text-neutral-900 dark:text-white">
                                No Absences Scheduled
                              </div>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                All scoped staff are available on duty for this date.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
                              {activeCalendarDay.occurrences.map((occ) => {
                                const req = occ.requestRef;
                                const canHeadActLeave =
                                  req && canApproveOrRejectLeaveRequest(currentUser, req);
                                const canHeadActRecall =
                                  req && canApproveOrRejectLeaveRecall(currentUser, req);

                                return (
                                  <div
                                    key={occ.id}
                                    className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <StaffAvatar
                                          name={occ.staffName}
                                          role={occ.staffRole}
                                          size="sm"
                                        />
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                            {occ.staffName}
                                          </div>
                                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                                            {occ.departmentLabel} ·{' '}
                                            <span className="capitalize">
                                              {occ.leaveType.replace(/_/g, ' ')}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                          occ.approvalState === 'confirmed'
                                            ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                                            : 'bg-amber-50 dark:bg-amber-950/70 text-[#8c6910] dark:text-[#DFB746] border-dashed border-[#C59B27]/50'
                                        }`}
                                      >
                                        {occ.approvalState === 'confirmed'
                                          ? 'Confirmed'
                                          : 'Pending Approval'}
                                      </span>
                                    </div>

                                    <div className="text-[11px] text-neutral-700 dark:text-neutral-300 space-y-0.5">
                                      <div className="font-mono text-[#8c6910] dark:text-[#DFB746] text-[10px] tabular-nums">
                                        {occ.leavePeriod} · {occ.startDate}
                                        {occ.endDate !== occ.startDate ? ` → ${occ.endDate}` : ''}
                                      </div>
                                      <div className="text-neutral-500 dark:text-neutral-400 text-[11px]">
                                        {occ.reason}
                                      </div>
                                    </div>

                                    {req && (canHeadActLeave || canHeadActRecall) && (
                                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-end gap-1.5">
                                        {canHeadActLeave && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                approveLeaveRequest(req.id, currentUser.name);
                                                setActionNotice(
                                                  `Approved ${req.staffName}'s ${req.leavePeriod} leave and updated remaining balance.`
                                                );
                                              }}
                                              className="px-2 py-1 rounded bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                            >
                                              <Check className="w-3 h-3" />
                                              <span>Approve</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                rejectLeaveRequest(req.id, currentUser.name);
                                                setActionNotice(
                                                  `Rejected ${req.staffName}'s leave request.`
                                                );
                                              }}
                                              className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-200 font-bold text-[10px] cursor-pointer"
                                            >
                                              Reject
                                            </button>
                                          </>
                                        )}

                                        {canHeadActRecall && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const res = approveLeaveRecall(
                                                  req.id,
                                                  currentUser.name
                                                );
                                                if (res.success) {
                                                  setActionNotice(
                                                    `Recall approved for ${req.staffName}. Deducted leave returned to balance.`
                                                  );
                                                }
                                              }}
                                              className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                              <span>Approve Recall</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                rejectLeaveRecall(req.id, currentUser.name);
                                                setActionNotice(
                                                  `Recall declined for ${req.staffName}. Original leave remains active.`
                                                );
                                              }}
                                              className="px-2 py-1 rounded bg-neutral-100 dark:bg-zinc-800 hover:bg-neutral-200 dark:hover:bg-zinc-700 text-rose-700 dark:text-rose-300 font-bold text-[10px] cursor-pointer border border-neutral-300 dark:border-transparent"
                                            >
                                              Decline
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
