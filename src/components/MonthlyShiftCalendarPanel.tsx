import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  Sun,
  Moon,
  Coffee,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AttendanceRecord, LeaveRequest, TeamMember } from '../types/crm.ts';
import {
  buildMonthlyShiftCalendar,
  buildSelectedDayRosterSummary,
  DEFAULT_TODAY_ISO,
  formatReadableDate,
  getDefaultDateForMonth,
  isEligibleForSelectedDayRoster,
  MONTH_OPTIONS,
  parseMonthLabel,
  stepMonthLabel,
  type MonthlyShiftOverrides,
  type ShiftDayCode,
} from '../utils/monthlyShiftCalendar.ts';
import { StaffAvatar } from './StaffAvatar.tsx';

interface MonthlyShiftCalendarPanelProps {
  members: TeamMember[];
  leaveRequests: LeaveRequest[];
  monthlyShiftOverrides: MonthlyShiftOverrides;
  attendanceRecords?: AttendanceRecord[];
  selectedMonth: string;
  onSelectMonth: (nextMonth: string) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  canManageSchedules: boolean;
  selectedStaffIds: string[];
  onToggleSelectStaff?: (staffId: string) => void;
  onSelectAllVisible?: () => void;
  onApplyDateShift: (
    memberIds: string[],
    isoDates: string[],
    shiftCode: ShiftDayCode | null
  ) => void;
  accent?: 'gold' | 'emerald';
  title?: string;
  subtitle?: string;
  personalScope?: boolean;
}

const WEEKDAY_HEADERS = [
  { label: 'Sun', isWeekend: false },
  { label: 'Mon', isWeekend: false },
  { label: 'Tue', isWeekend: false },
  { label: 'Wed', isWeekend: false },
  { label: 'Thu', isWeekend: false },
  { label: 'Fri', isWeekend: true },
  { label: 'Sat', isWeekend: true },
];

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const SHIFT_CODE_OPTIONS: { value: ShiftDayCode; label: string }[] = [
  { value: '08:30 - 17:30', label: '08:30 - 17:30 (Morning)' },
  { value: '13:00 - 22:00', label: '13:00 - 22:00 (Evening)' },
  { value: 'Public Holiday Duty', label: 'Public Holiday Duty' },
  { value: 'Weekend Off', label: 'Weekend / Day Off' },
  { value: 'On Leave', label: 'On Leave' },
];

export const MonthlyShiftCalendarPanel: React.FC<MonthlyShiftCalendarPanelProps> = ({
  members,
  leaveRequests,
  monthlyShiftOverrides,
  attendanceRecords = [],
  selectedMonth,
  onSelectMonth,
  selectedDate,
  onSelectDate,
  canManageSchedules,
  selectedStaffIds,
  onToggleSelectStaff,
  onSelectAllVisible,
  onApplyDateShift,
  accent = 'gold',
  title = 'Monthly Shift Schedule & Calendar',
  subtitle = 'Click any calendar date to inspect daily shift coverage or override individual shifts across the month.',
  personalScope = false,
}) => {
  const [dateFeedback, setDateFeedback] = useState<string | null>(null);
  const [inspectorFilter, setInspectorFilter] = useState<'all' | 'morning' | 'evening' | 'off_leave'>('all');

  const parsed = useMemo(() => parseMonthLabel(selectedMonth), [selectedMonth]);

  const model = useMemo(
    () =>
      buildMonthlyShiftCalendar({
        members,
        leaveRequests,
        monthlyShiftOverrides,
        attendanceRecords,
        year: parsed.year,
        monthZeroIndexed: parsed.monthZeroIndexed,
        todayIso: DEFAULT_TODAY_ISO,
      }),
    [members, leaveRequests, monthlyShiftOverrides, attendanceRecords, parsed.year, parsed.monthZeroIndexed]
  );

  const selectedCell = useMemo(() => {
    return (
      model.cells.find((c) => c.isoDate === selectedDate) ||
      model.inMonthDays.find((c) => c.isoDate === DEFAULT_TODAY_ISO) ||
      model.inMonthDays[0] ||
      model.cells[0]
    );
  }, [model.cells, model.inMonthDays, selectedDate]);

  const availableMonths = useMemo(() => {
    const base: string[] = [...MONTH_OPTIONS];
    if (!base.includes(model.monthLabel)) {
      base.push(model.monthLabel);
    }
    return base;
  }, [model.monthLabel]);

  const handleStepMonth = (delta: number) => {
    const nextMonth = stepMonthLabel(selectedMonth, delta);
    onSelectMonth(nextMonth);
    onSelectDate(getDefaultDateForMonth(nextMonth, DEFAULT_TODAY_ISO));
  };

  const handleSelectMonthDropdown = (nextMonth: string) => {
    onSelectMonth(nextMonth);
    onSelectDate(getDefaultDateForMonth(nextMonth, DEFAULT_TODAY_ISO));
  };

  const notifyDateChange = (msg: string) => {
    setDateFeedback(msg);
    setTimeout(() => setDateFeedback(null), 4500);
  };

  const selectedRoster = useMemo(
    () => buildSelectedDayRosterSummary(selectedCell, personalScope),
    [selectedCell, personalScope]
  );

  const rosterSelectedStaffIds = useMemo(() => {
    const eligibleIds = new Set(
      members.filter((m) => isEligibleForSelectedDayRoster(m)).map((m) => m.id)
    );
    return selectedStaffIds.filter((id) => eligibleIds.has(id));
  }, [members, selectedStaffIds]);

  const handleApplyForSelectedStaffOnDate = (shiftCode: ShiftDayCode | null) => {
    if (!canManageSchedules || !selectedCell || rosterSelectedStaffIds.length === 0) return;
    onApplyDateShift(rosterSelectedStaffIds, [selectedCell.isoDate], shiftCode);
    const label = shiftCode === null ? 'Reset to base monthly default' : shiftCode;
    notifyDateChange(
      `Updated ${selectedCell.isoDate} for ${rosterSelectedStaffIds.length} staff member${rosterSelectedStaffIds.length > 1 ? 's' : ''}: ${label}.`
    );
  };

  const handleSingleCellQuickCycle = (
    memberId: string,
    memberName: string,
    isoDate: string,
    currentCode: ShiftDayCode,
    isWeekend: boolean
  ) => {
    onSelectDate(isoDate);
    if (!canManageSchedules) return;

    let nextCode: ShiftDayCode;
    if (isWeekend) {
      nextCode = currentCode === 'Weekend Off' ? 'Public Holiday Duty' : 'Weekend Off';
    } else {
      nextCode = currentCode === '08:30 - 17:30' ? '13:00 - 22:00' : '08:30 - 17:30';
    }
    onApplyDateShift([memberId], [isoDate], nextCode);
    notifyDateChange(`${memberName} on ${isoDate} updated to ${nextCode}.`);
  };

  const allInspectorEntries = useMemo(() => {
    if (!selectedCell) return [];
    const combined = selectedRoster.allEntries;
    if (inspectorFilter === 'morning') {
      return combined.filter((e) => e.resolved.shiftCode === '08:30 - 17:30');
    }
    if (inspectorFilter === 'evening') {
      return combined.filter((e) => e.resolved.shiftCode === '13:00 - 22:00');
    }
    if (inspectorFilter === 'off_leave') {
      return combined.filter(
        (e) =>
          e.resolved.shiftCode === 'Weekend Off' ||
          e.resolved.shiftCode === 'On Leave' ||
          e.resolved.shiftCode === 'Public Holiday Duty'
      );
    }
    return combined;
  }, [selectedCell, selectedRoster, inspectorFilter]);

  const accentBorder = accent === 'emerald' ? 'border-emerald-500/40' : 'border-[#C59B27]/40';
  const accentText = accent === 'emerald' ? 'text-emerald-700 dark:text-emerald-300' : 'text-[#8c6910] dark:text-[#DFB746]';
  const accentBg = accent === 'emerald' ? 'bg-emerald-500' : 'bg-[#C59B27]';

  return (
    <div className="space-y-4">
      {/* Header & Month Navigation Strip */}
      <div className={`p-4 rounded-2xl bg-neutral-50 dark:bg-[#121215] border ${accentBorder} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                accent === 'emerald'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#C59B27]/15 border-[#C59B27]/40 text-[#8c6910] dark:text-[#DFB746]'
              }`}
            >
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-neutral-900 dark:text-white tracking-tight">{title}</h4>
              <p className="text-[11px] text-neutral-600 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
              <div className="text-[11px] text-neutral-600 dark:text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-bold text-neutral-900 dark:text-white">{model.workingDaysInMonth} Working Days</span>
                <span className="text-neutral-400 dark:text-slate-600">&middot;</span>
                <span>{model.standardMonthlyHours}h Monthly Standard / Member</span>
                <span className="text-neutral-400 dark:text-slate-600">&middot;</span>
                <span className={accentText}>{model.totals.staffCount} Active Roster Staff</span>
                {model.totals.totalOverrideCount > 0 && (
                  <>
                    <span className="text-neutral-400 dark:text-slate-600">&middot;</span>
                    <span className="text-cyan-700 dark:text-cyan-300 font-semibold">
                      {model.totals.totalOverrideCount} Custom Date Override{model.totals.totalOverrideCount === 1 ? '' : 's'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Month Stepper & Selector */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-black p-1.5 rounded-xl border border-neutral-300 dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              aria-label="Previous shift calendar month"
              className="p-1.5 rounded-lg text-neutral-600 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1e1e24] transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={model.monthLabel}
              onChange={(e) => handleSelectMonthDropdown(e.target.value)}
              aria-label="Select shift schedule month"
              className="bg-white dark:bg-black text-xs font-extrabold text-neutral-900 dark:text-white px-2.5 py-1 rounded-lg focus:outline-none cursor-pointer"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m} className="bg-white dark:bg-[#0C0C0E] text-neutral-900 dark:text-white">
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleStepMonth(1)}
              aria-label="Next shift calendar month"
              className="p-1.5 rounded-lg text-neutral-600 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1e1e24] transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Shift Legend */}
        <div className="pt-2.5 border-t border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/80 inline-block" />
              <span>Morning 08:30–17:30</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DFB746] inline-block" />
              <span>Evening 13:00–22:00</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500 dark:bg-cyan-400 inline-block" />
              <span>Holiday Duty</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 dark:bg-rose-400 inline-block" />
              <span>On Leave</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-neutral-400 dark:bg-zinc-600 inline-block" />
              <span>Fri/Sat Weekend Off</span>
            </span>
          </div>

          {dateFeedback && (
            <span className="text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">{dateFeedback}</span>
          )}
        </div>
      </div>

      {/* Main Calendar Grid + Selected Day Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: 7-Column Monthly Shift Calendar */}
        <div className="lg:col-span-7 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-2xl p-3.5 shadow-sm">
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd.label}
                className={`text-center py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                  wd.isWeekend
                    ? 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-500/20'
                    : 'bg-neutral-100 text-neutral-600 dark:bg-black/60 dark:text-slate-400'
                }`}
              >
                {wd.label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label={`${model.monthLabel} Shift Calendar`}>
            {model.cells.map((cell) => {
              const isSelected = selectedCell?.isoDate === cell.isoDate;
              const hasOverride = cell.overrideCount > 0;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  data-date={cell.isoDate}
                  onClick={() => onSelectDate(cell.isoDate)}
                  aria-label={`${formatReadableDate(cell.isoDate)}: ${cell.morningCount} morning, ${cell.eveningCount} evening, ${cell.leaveCount} on leave`}
                  aria-pressed={isSelected}
                  className={`min-h-[82px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? accent === 'emerald'
                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/50 dark:bg-emerald-950/50 dark:border-emerald-400 dark:ring-emerald-400/60 shadow-md'
                        : 'bg-amber-50 border-[#C59B27] ring-1 ring-[#C59B27]/50 dark:bg-[#211b0d] dark:border-[#DFB746] dark:ring-[#DFB746]/60 shadow-md'
                      : !cell.inCurrentMonth
                      ? 'bg-neutral-50 border-neutral-200 dark:bg-black/30 dark:border-[#1b1b20] opacity-40 hover:opacity-75'
                      : cell.isWeekend
                      ? 'bg-purple-50/50 border-purple-200 hover:border-purple-400 dark:bg-[#15121d] dark:border-purple-900/40 dark:hover:border-purple-500/50'
                      : 'bg-neutral-50/70 border-neutral-200 hover:border-neutral-400 dark:bg-black/70 dark:border-[#27272A] dark:hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-black tabular-nums ${
                        cell.isToday
                          ? `${accentBg} text-black px-1.5 py-0.5 rounded-md`
                          : cell.inCurrentMonth
                          ? 'text-neutral-900 dark:text-white'
                          : 'text-neutral-400 dark:text-slate-500'
                      }`}
                    >
                      {cell.day}
                    </span>

                    <div className="flex items-center gap-1">
                      {hasOverride && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"
                          title={`${cell.overrideCount} custom date override(s)`}
                        />
                      )}
                      {cell.isWeekend && cell.inCurrentMonth && (
                        <span className="text-[8px] font-bold uppercase text-purple-700 dark:text-purple-300">Off</span>
                      )}
                    </div>
                  </div>

                  {cell.inCurrentMonth ? (
                    <div className="space-y-0.5 mt-1 w-full">
                      {cell.morningCount > 0 && (
                        <div className="flex items-center justify-between text-[9px] font-bold px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/20">
                          <span>M</span>
                          <span className="font-mono">{cell.morningCount}</span>
                        </div>
                      )}
                      {cell.eveningCount > 0 && (
                        <div className="flex items-center justify-between text-[9px] font-bold px-1 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-[#DFB746] dark:border-[#C59B27]/25">
                          <span>E</span>
                          <span className="font-mono">{cell.eveningCount}</span>
                        </div>
                      )}
                      {cell.holidayDutyCount > 0 && (
                        <div className="flex items-center justify-between text-[9px] font-bold px-1 py-0.5 rounded bg-cyan-100 text-cyan-800 border border-cyan-300 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-500/30">
                          <span>HD</span>
                          <span className="font-mono">{cell.holidayDutyCount}</span>
                        </div>
                      )}
                      {cell.leaveCount > 0 && (
                        <div className="flex items-center justify-between text-[9px] font-bold px-1 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-500/30">
                          <span>LV</span>
                          <span className="font-mono">{cell.leaveCount}</span>
                        </div>
                      )}
                      {cell.isWeekend &&
                        cell.morningCount === 0 &&
                        cell.eveningCount === 0 &&
                        cell.holidayDutyCount === 0 && (
                          <div className="text-[9px] font-semibold text-purple-700/80 dark:text-purple-300/80 text-center py-1">
                            Rest Day
                          </div>
                        )}
                    </div>
                  ) : (
                    <span className="text-[9px] text-neutral-400 dark:text-slate-600 font-mono">
                      {cell.isoDate.slice(5)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Day Shift Coverage & Override Inspector */}
        <div className="lg:col-span-5 bg-[#121215] border border-[#27272A] rounded-2xl p-4 shadow-md flex flex-col justify-between gap-3">
          {selectedCell && (
            <>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#27272A]">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Selected Day Roster · {selectedCell.isoDate}
                    </div>
                    <h5 className="text-sm font-black text-white mt-0.5">
                      {formatReadableDate(selectedCell.isoDate)}
                    </h5>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                      <span className={selectedCell.isWeekend ? 'text-purple-300 font-semibold' : 'text-emerald-400 font-semibold'}>
                        {selectedCell.isWeekend ? 'Weekend (Friday / Saturday)' : 'Standard Working Day'}
                      </span>
                      <span>&middot;</span>
                      <span>{selectedRoster.activeDutyCount} Active on Duty</span>
                    </div>
                  </div>
                  <Calendar className={`w-5 h-5 shrink-0 ${accentText}`} />
                </div>

                {/* Day Coverage Summary Counters */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  <button
                    type="button"
                    onClick={() => setInspectorFilter((prev) => (prev === 'morning' ? 'all' : 'morning'))}
                    className={`p-2 rounded-xl border transition cursor-pointer ${
                      inspectorFilter === 'morning'
                        ? 'bg-emerald-950 border-emerald-400'
                        : 'bg-black/60 border-[#27272A] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] text-emerald-400 font-bold">
                      <Sun className="w-3 h-3" />
                      <span>Morning</span>
                    </div>
                    <div className="text-base font-black text-white mt-0.5">{selectedRoster.morningCount}</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectorFilter((prev) => (prev === 'evening' ? 'all' : 'evening'))}
                    className={`p-2 rounded-xl border transition cursor-pointer ${
                      inspectorFilter === 'evening'
                        ? 'bg-amber-950 border-[#DFB746]'
                        : 'bg-black/60 border-[#27272A] hover:border-[#C59B27]/40'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] text-[#DFB746] font-bold">
                      <Moon className="w-3 h-3" />
                      <span>Evening</span>
                    </div>
                    <div className="text-base font-black text-white mt-0.5">{selectedRoster.eveningCount}</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectorFilter((prev) => (prev === 'off_leave' ? 'all' : 'off_leave'))}
                    className={`p-2 rounded-xl border transition cursor-pointer ${
                      inspectorFilter === 'off_leave'
                        ? 'bg-rose-950 border-rose-400'
                        : 'bg-black/60 border-[#27272A] hover:border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] text-rose-300 font-bold">
                      <Coffee className="w-3 h-3" />
                      <span>Leave</span>
                    </div>
                    <div className="text-base font-black text-white mt-0.5">{selectedRoster.leaveCount}</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectorFilter('all')}
                    className={`p-2 rounded-xl border transition cursor-pointer ${
                      inspectorFilter === 'all'
                        ? 'bg-[#1b1b22] border-slate-500'
                        : 'bg-black/60 border-[#27272A] hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] text-slate-300 font-bold">
                      <Users className="w-3 h-3" />
                      <span>Off / All</span>
                    </div>
                    <div className="text-base font-black text-white mt-0.5">
                      {selectedRoster.offCount}
                      <span className="text-[10px] text-slate-400 font-semibold">/{selectedRoster.totalCount}</span>
                    </div>
                  </button>
                </div>

                {/* Quick Batch Override for Selected Staff on Selected Calendar Date */}
                {canManageSchedules && (
                  <div className="p-2.5 rounded-xl bg-black/80 border border-[#27272A] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-300 flex items-center gap-1.5">
                        <Sparkles className={`w-3.5 h-3.5 ${accentText}`} />
                        <span>Assign Date Shift ({selectedCell.isoDate})</span>
                      </span>
                      <span className="font-mono font-bold text-[#DFB746]">
                        {rosterSelectedStaffIds.length} Selected
                      </span>
                    </div>

                    {rosterSelectedStaffIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyForSelectedStaffOnDate('08:30 - 17:30')}
                          className="px-2 py-1 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold transition cursor-pointer"
                        >
                          Morning 08:30–17:30
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyForSelectedStaffOnDate('13:00 - 22:00')}
                          className="px-2 py-1 rounded-lg bg-amber-950 hover:bg-amber-900 border border-[#C59B27]/50 text-[#DFB746] text-[10px] font-bold transition cursor-pointer"
                        >
                          Evening 13:00–22:00
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyForSelectedStaffOnDate('Public Holiday Duty')}
                          className="px-2 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold transition cursor-pointer"
                        >
                          Holiday Duty
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyForSelectedStaffOnDate('Weekend Off')}
                          className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-slate-300 text-[10px] font-bold transition cursor-pointer"
                        >
                          Day Off
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyForSelectedStaffOnDate(null)}
                          className="px-2 py-1 rounded-lg bg-black hover:bg-zinc-900 border border-[#27272A] text-slate-400 hover:text-white text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-[10px] text-slate-400">
                        Use checkboxes below or in the batch bar to update multiple staff on this date, or change any single specialist right below.
                      </p>
                    )}
                  </div>
                )}

                {/* Selected Date Staff List */}
                <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1" data-testid="selected-day-roster-list">
                  {allInspectorEntries.length === 0 ? (
                    <div className="p-4 rounded-xl bg-black/50 border border-[#27272A] text-center text-[11px] text-slate-400">
                      {personalScope
                        ? 'No schedule entry matches this filter for the selected date.'
                        : 'No shift-rostered sourcing specialists match this filter. Head of Contracting, Market Managers, and Sourcing Supervision are excluded from Selected Day Roster.'}
                    </div>
                  ) : (
                    allInspectorEntries.map(({ member, resolved }) => (
                      <div
                        key={member.id}
                        className="p-2 rounded-xl bg-black/60 border border-[#27272A] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <StaffAvatar
                            name={member.name}
                            role={member.role}
                            staffColorHex={member.staffColorHex}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate flex items-center gap-1.5">
                              <span className="truncate">{member.name}</span>
                              {resolved.source === 'override' && (
                                <span className="text-[9px] text-cyan-300 font-bold uppercase shrink-0">
                                  Custom
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate capitalize">
                              {member.role.replace(/_/g, ' ')}
                            </div>
                          </div>
                        </div>

                        {canManageSchedules ? (
                          <select
                            value={resolved.shiftCode}
                            onChange={(e) => {
                              const nextVal = e.target.value as ShiftDayCode;
                              onApplyDateShift([member.id], [selectedCell.isoDate], nextVal);
                              notifyDateChange(`${member.name} on ${selectedCell.isoDate} set to ${nextVal}.`);
                            }}
                            aria-label={`Shift for ${member.name} on ${selectedCell.isoDate}`}
                            className={`text-[10px] font-bold rounded-lg px-2 py-1 border focus:outline-none cursor-pointer shrink-0 ${
                              resolved.shiftCode === '13:00 - 22:00'
                                ? 'bg-amber-950/70 border-[#C59B27]/50 text-[#DFB746]'
                                : resolved.shiftCode === '08:30 - 17:30'
                                ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                                : resolved.shiftCode === 'Public Holiday Duty'
                                ? 'bg-cyan-950/70 border-cyan-500/40 text-cyan-300'
                                : resolved.shiftCode === 'On Leave'
                                ? 'bg-rose-950/70 border-rose-500/40 text-rose-300'
                                : 'bg-zinc-900 border-zinc-700 text-slate-300'
                            }`}
                          >
                            {SHIFT_CODE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-[#0C0C0E] text-white">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                              resolved.shiftCode === '13:00 - 22:00'
                                ? 'bg-amber-950/60 border-[#C59B27]/40 text-[#DFB746]'
                                : resolved.shiftCode === '08:30 - 17:30'
                                ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
                                : resolved.shiftCode === 'Public Holiday Duty'
                                ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                                : resolved.shiftCode === 'On Leave'
                                ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                : 'bg-zinc-900 border-zinc-700 text-slate-400'
                            }`}
                          >
                            {resolved.shiftCode}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Full-Month Day-by-Day Shift Matrix (1..30/31 Days) */}
      <div className="bg-[#121215] border border-[#27272A] rounded-2xl overflow-hidden shadow-md">
        <div className="px-4 py-3 bg-black/60 border-b border-[#27272A] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Clock className={`w-3.5 h-3.5 ${accentText}`} />
              <span>{model.monthLabel} Full-Month Shift Matrix ({model.daysInMonth} Days)</span>
            </h5>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {canManageSchedules
                ? 'Click any date column header to inspect that day, or click any staff cell to toggle shift assignment.'
                : 'Read-only monthly shift coverage & monthly remaining hours across the full calendar month.'}
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-300">
            M = 08:30–17:30 &middot; E = 13:00–22:00 &middot; OFF = Weekend &middot; LV = Leave
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#18181B] text-slate-300 text-[10px] font-extrabold border-b border-[#27272A]">
              <tr>
                {canManageSchedules && onSelectAllVisible && (
                  <th className="py-2.5 px-2.5 text-center sticky left-0 z-20 bg-[#18181B] border-r border-[#27272A]">
                    <input
                      type="checkbox"
                      checked={members.length > 0 && selectedStaffIds.length === members.length}
                      onChange={onSelectAllVisible}
                      aria-label="Select all staff in monthly matrix"
                      className="rounded accent-[#C59B27] w-3.5 h-3.5 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-2.5 px-3 min-w-[180px] sticky left-0 z-10 bg-[#18181B] border-r border-[#27272A]">
                  Specialist / Manager
                </th>
                <th className="py-2.5 px-3 min-w-[140px] border-r border-[#27272A]">
                  Monthly Hours
                </th>
                {model.inMonthDays.map((dayCell) => {
                  const isSelectedCol = selectedCell?.isoDate === dayCell.isoDate;
                  return (
                    <th
                      key={dayCell.isoDate}
                      className={`py-1.5 px-1 text-center min-w-[30px] border-r border-[#27272A]/60 ${
                        isSelectedCol
                          ? 'bg-[#C59B27]/25 text-[#DFB746]'
                          : dayCell.isWeekend
                          ? 'bg-purple-950/30 text-purple-300'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectDate(dayCell.isoDate)}
                        title={`Inspect ${dayCell.isoDate}`}
                        className="w-full flex flex-col items-center leading-tight cursor-pointer hover:text-white"
                      >
                        <span className="text-[8px] opacity-75">
                          {WEEKDAY_INITIALS[dayCell.dayOfWeek]}
                        </span>
                        <span className="text-[10px] font-black tabular-nums">{dayCell.day}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A]">
              {model.staffSummaries.map((summary) => {
                const { member, dailyCells } = summary;
                const isSelectedRow = selectedStaffIds.includes(member.id);
                return (
                  <tr
                    key={member.id}
                    className={isSelectedRow ? 'bg-[#C59B27]/10' : 'hover:bg-black/40'}
                  >
                    {canManageSchedules && onToggleSelectStaff && (
                      <td className="py-2 px-2.5 text-center sticky left-0 z-20 bg-[#121215] border-r border-[#27272A]">
                        <input
                          type="checkbox"
                          checked={isSelectedRow}
                          onChange={() => onToggleSelectStaff(member.id)}
                          aria-label={`Select ${member.name}`}
                          className="rounded accent-[#C59B27] w-3.5 h-3.5 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="py-2 px-3 sticky left-0 z-10 bg-[#121215] border-r border-[#27272A]">
                      <div className="flex items-center gap-2 min-w-0">
                        <StaffAvatar
                          name={member.name}
                          role={member.role}
                          staffColorHex={member.staffColorHex}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-white text-[11px] truncate">{member.name}</div>
                          <div className="text-[9px] text-slate-400 truncate capitalize">
                            {member.role.replace(/_/g, ' ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2 px-3 border-r border-[#27272A] whitespace-nowrap">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-mono font-bold text-slate-300">
                          {summary.completedMonthlyHours}/{summary.scheduledMonthlyHours}h
                        </span>
                        <span className={summary.isCompleted ? 'text-emerald-400 font-bold' : 'text-[#DFB746] font-bold'}>
                          {summary.remainingMonthlyHours}h left
                        </span>
                      </div>
                      <div className="w-full bg-[#1e1e24] rounded-full h-1 mt-1 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            summary.isCompleted ? 'bg-emerald-400' : 'bg-gradient-to-r from-[#a9801a] to-[#dfb746]'
                          }`}
                          style={{ width: `${summary.percentComplete}%` }}
                        />
                      </div>
                    </td>

                    {dailyCells.map((day) => {
                      const isSelectedCol = selectedCell?.isoDate === day.isoDate;
                      const cellStyle =
                        day.shiftCode === '13:00 - 22:00'
                          ? 'bg-amber-950/60 text-[#DFB746] border-[#C59B27]/40'
                          : day.shiftCode === '08:30 - 17:30'
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                          : day.shiftCode === 'Public Holiday Duty'
                          ? 'bg-cyan-950/70 text-cyan-300 border-cyan-500/40'
                          : day.shiftCode === 'On Leave'
                          ? 'bg-rose-950/70 text-rose-300 border-rose-500/40'
                          : 'bg-zinc-900/80 text-zinc-500 border-zinc-800';

                      return (
                        <td
                          key={day.isoDate}
                          className={`p-0.5 text-center border-r border-[#27272A]/40 ${
                            isSelectedCol ? 'bg-[#C59B27]/15' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleSingleCellQuickCycle(
                                member.id,
                                member.name,
                                day.isoDate,
                                day.shiftCode,
                                day.isWeekend
                              )
                            }
                            title={`${member.name} · ${day.isoDate}: ${day.shiftCode}${canManageSchedules ? ' (click to toggle)' : ''}`}
                            className={`w-full py-1 rounded text-[9px] font-black border transition cursor-pointer ${cellStyle} ${
                              day.source === 'override' ? 'ring-1 ring-cyan-400/70' : ''
                            }`}
                          >
                            {day.shortLabel}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
