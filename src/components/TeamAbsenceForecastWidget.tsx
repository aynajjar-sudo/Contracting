import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CalendarRange, ArrowUpRight, Users } from 'lucide-react';
import type { LeaveRequest, TeamMember } from '../types/crm.ts';
import {
  buildTeamAbsenceForecast,
  type ForecastBarItem,
  type ForecastHorizonMode,
} from '../utils/teamAbsenceForecast.ts';
import type { CalendarDepartmentFilter } from '../utils/teamLeaveCalendar.ts';

interface TeamAbsenceForecastWidgetProps {
  teamMembers: TeamMember[];
  leaveRequests: LeaveRequest[];
  todayIso?: string;
  onOpenCalendarView?: () => void;
}

const DEPARTMENT_OPTIONS: { value: CalendarDepartmentFilter; label: string }[] = [
  { value: 'all', label: 'All Teams' },
  { value: 'sourcing_data_entry', label: 'Data Entry (L1)' },
  { value: 'sourcing_qc', label: 'Quality Control (L2)' },
  { value: 'market_manager', label: 'Market Managers' },
  { value: 'sourcing_leadership', label: 'Sourcing Supervision' },
];

export const TeamAbsenceForecastWidget: React.FC<TeamAbsenceForecastWidgetProps> = ({
  teamMembers,
  leaveRequests,
  todayIso,
  onOpenCalendarView,
}) => {
  const [horizon, setHorizon] = useState<ForecastHorizonMode>('7d');
  const [departmentFilter, setDepartmentFilter] = useState<CalendarDepartmentFilter>('all');
  const [includePending, setIncludePending] = useState<boolean>(true);
  const [selectedBarId, setSelectedBarId] = useState<string>('');

  const forecast = useMemo(
    () =>
      buildTeamAbsenceForecast(teamMembers, leaveRequests, {
        todayIso,
        departmentFilter,
        includePending,
      }),
    [teamMembers, leaveRequests, todayIso, departmentFilter, includePending]
  );

  const activeBars = horizon === '7d' ? forecast.dailyBars : forecast.weeklyBars;
  const maxCount = horizon === '7d' ? forecast.maxBarCount7d : forecast.maxBarCount4w;
  const defaultId = horizon === '7d' ? forecast.defaultSelected7dId : forecast.defaultSelected4wId;

  useEffect(() => {
    setSelectedBarId((prev) => {
      if (prev && activeBars.some((b) => b.id === prev)) {
        return prev;
      }
      return defaultId;
    });
  }, [activeBars, defaultId]);

  const selectedBar: ForecastBarItem = useMemo(() => {
    return activeBars.find((b) => b.id === selectedBarId) ?? activeBars[0];
  }, [activeBars, selectedBarId]);

  const personDaysConfirmed =
    horizon === '7d'
      ? forecast.summary.upcomingConfirmedPersonDays7d
      : forecast.summary.upcomingConfirmedPersonDays28d;
  const personDaysPending =
    horizon === '7d'
      ? forecast.summary.upcomingPendingPersonDays7d
      : forecast.summary.upcomingPendingPersonDays28d;
  const staffAffected =
    horizon === '7d'
      ? forecast.summary.distinctStaffAffected7d
      : forecast.summary.distinctStaffAffected28d;

  const getGapBadgeMeta = (gapLevel: ForecastBarItem['gapLevel'], absentCount: number) => {
    if (absentCount === 0) {
      return {
        label: 'Full Cover',
        className:
          'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
      };
    }
    if (gapLevel === 'critical') {
      return {
        label: 'Critical Gap',
        className: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/35',
      };
    }
    if (gapLevel === 'caution') {
      return {
        label: 'Tight Cover',
        className: 'text-amber-700 dark:text-[#dfb746] bg-[#c59b27]/15 border-[#c59b27]/40',
      };
    }
    return {
      label: 'Manageable',
      className: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30',
    };
  };

  const selectedGapMeta = getGapBadgeMeta(selectedBar.gapLevel, selectedBar.totalAbsentCount);

  return (
    <section
      data-testid="team-absence-forecast-widget"
      aria-label="Team Absence Forecast"
      className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 shadow-xs space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-black border border-[#c59b27]/40 text-[#dfb746] shrink-0">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2 flex-wrap">
              <span>Team Absence Forecast</span>
              <span className="text-[11px] font-bold normal-case tracking-normal text-neutral-500 dark:text-neutral-400 tabular-nums">
                &middot; {horizon === '7d' ? 'Next 7 Days' : 'Next 4 Weeks'} ({forecast.totalTeamSize} Staff)
              </span>
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Upcoming scheduled &amp; pending leaves to guide proactive workload &amp; shift distribution.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="forecast-dept-filter">
            Filter forecast by department
          </label>
          <select
            id="forecast-dept-filter"
            aria-label="Filter forecast by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value as CalendarDepartmentFilter)}
            className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 focus:outline-hidden cursor-pointer"
          >
            {DEPARTMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIncludePending((v) => !v)}
            aria-pressed={includePending}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition whitespace-nowrap shrink-0 cursor-pointer ${
              includePending
                ? 'bg-[#c59b27]/15 text-amber-800 dark:text-[#dfb746] border-[#c59b27]/40'
                : 'bg-neutral-50 dark:bg-black text-neutral-500 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-white'
            }`}
            title="Toggle pending approval leave requests in forecast bars"
          >
            {includePending ? 'Pending: Included' : 'Approved Only'}
          </button>

          <div
            className="inline-flex rounded-xl bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-neutral-800 text-[11px]"
            role="group"
            aria-label="Forecast Horizon"
          >
            <button
              type="button"
              onClick={() => setHorizon('7d')}
              className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                horizon === '7d'
                  ? 'bg-[#c59b27] text-black font-black shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
              }`}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => setHorizon('4w')}
              className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                horizon === '4w'
                  ? 'bg-[#c59b27] text-black font-black shadow-xs'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
              }`}
            >
              4 Weeks
            </button>
          </div>

          {onOpenCalendarView && (
            <button
              type="button"
              onClick={onOpenCalendarView}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black hover:bg-[#c59b27] text-[#dfb746] hover:text-black border border-[#c59b27]/40 text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
              title="Open full monthly Team Leave Calendar"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Calendar View</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Compact Weekly Bar Chart + Proactive Distribution Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Compact Bar Chart Panel */}
        <div className="lg:col-span-7 bg-neutral-50/70 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800/90 rounded-xl p-3.5 flex flex-col justify-between">
          {/* Compact KPI Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-200 dark:border-neutral-800/80 text-[11px]">
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <div>
                <span className="text-neutral-500 dark:text-neutral-400">Staff Off: </span>
                <strong className="text-neutral-900 dark:text-white font-black">{staffAffected}</strong>
              </div>
              <div>
                <span className="text-neutral-500 dark:text-neutral-400">Confirmed: </span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-black">
                  {personDaysConfirmed}d
                </strong>
              </div>
              {includePending && (
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400">Pending: </span>
                  <strong className="text-amber-600 dark:text-[#dfb746] font-black">
                    {personDaysPending}d
                  </strong>
                </div>
              )}
            </div>

            {forecast.summary.peakDay7d ? (
              <span className="text-[11px] text-neutral-600 dark:text-neutral-300 tabular-nums">
                Peak Day: <strong className="text-neutral-900 dark:text-white">{forecast.summary.peakDay7d.label}</strong> ({forecast.summary.peakDay7d.absentCount} off &middot; {forecast.summary.peakDay7d.coveragePercent}% cap)
              </span>
            ) : (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                100% staffing capacity next 7 days
              </span>
            )}
          </div>

          {/* Vertical Bar Chart */}
          <div
            className="pt-4 pb-1"
            data-testid="team-absence-forecast-bars"
            role="listbox"
            aria-label="Upcoming team leave bar chart"
          >
            <div className="relative h-32 flex items-end gap-2 sm:gap-3 px-1 border-b border-neutral-300 dark:border-neutral-700/80">
              {/* Subtle Horizontal Reference Guidelines */}
              <div className="absolute inset-x-0 bottom-1/2 border-t border-dashed border-neutral-200 dark:border-neutral-800 pointer-events-none" />
              <div className="absolute inset-x-0 top-2 border-t border-dashed border-neutral-200 dark:border-neutral-800 pointer-events-none" />

              {activeBars.map((bar) => {
                const isSelected = bar.id === selectedBar.id;
                const totalHeightPct =
                  bar.totalAbsentCount > 0
                    ? Math.max(18, Math.round((bar.totalAbsentCount / maxCount) * 86))
                    : 6;
                const confirmedSharePct =
                  bar.totalAbsentCount > 0
                    ? Math.round((bar.confirmedCount / bar.totalAbsentCount) * 100)
                    : 0;
                const pendingSharePct =
                  bar.totalAbsentCount > 0 ? 100 - confirmedSharePct : 0;

                return (
                  <button
                    key={bar.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-testid={`forecast-bar-${bar.id}`}
                    onClick={() => setSelectedBarId(bar.id)}
                    onMouseEnter={() => setSelectedBarId(bar.id)}
                    className={`relative z-10 group flex-1 h-full flex flex-col justify-end items-center rounded-t-lg pt-1 pb-0.5 px-1 transition cursor-pointer focus:outline-hidden ${
                      isSelected
                        ? 'bg-[#c59b27]/10 ring-1 ring-[#c59b27]/60'
                        : 'hover:bg-neutral-200/50 dark:hover:bg-neutral-900/60'
                    }`}
                  >
                    {/* Count Label Above Bar */}
                    <span
                      className={`text-[11px] font-black tabular-nums mb-1 transition ${
                        bar.totalAbsentCount > 0
                          ? isSelected
                            ? 'text-neutral-900 dark:text-[#dfb746]'
                            : 'text-neutral-700 dark:text-neutral-200'
                          : 'text-neutral-400 dark:text-neutral-600 font-semibold'
                      }`}
                    >
                      {bar.totalAbsentCount}
                    </span>

                    {/* Bar Column */}
                    <div
                      className={`w-full max-w-[34px] rounded-t-md overflow-hidden flex flex-col justify-end transition-all duration-200 ${
                        bar.totalAbsentCount === 0
                          ? 'bg-neutral-200 dark:bg-neutral-800/70'
                          : 'border border-black/10 dark:border-white/10'
                      }`}
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      {bar.pendingCount > 0 && (
                        <div
                          className="w-full bg-[#c59b27] dark:bg-[#dfb746]"
                          style={{ height: `${pendingSharePct}%` }}
                          title={`${bar.pendingCount} pending approval`}
                        />
                      )}
                      {bar.confirmedCount > 0 && (
                        <div
                          className="w-full bg-emerald-600 dark:bg-emerald-500"
                          style={{ height: `${confirmedSharePct}%` }}
                          title={`${bar.confirmedCount} confirmed approved`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* X-Axis Labels */}
            <div className="flex items-start gap-2 sm:gap-3 px-1 pt-1.5">
              {activeBars.map((bar) => {
                const isSelected = bar.id === selectedBar.id;
                return (
                  <button
                    key={`${bar.id}-label`}
                    type="button"
                    onClick={() => setSelectedBarId(bar.id)}
                    className="flex-1 text-center cursor-pointer focus:outline-hidden"
                  >
                    <div
                      className={`text-[11px] font-bold leading-tight ${
                        isSelected
                          ? 'text-neutral-900 dark:text-[#dfb746]'
                          : bar.isWeekend
                          ? 'text-neutral-400 dark:text-neutral-500'
                          : 'text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {bar.shortLabel}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-500 tabular-nums leading-tight">
                      {bar.subLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[10px] text-neutral-500 dark:text-neutral-400">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
                <span>Confirmed Approved</span>
              </span>
              {includePending && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#c59b27] dark:bg-[#dfb746] inline-block" />
                  <span>Pending Review</span>
                </span>
              )}
            </div>
            <span className="tabular-nums">Click or hover any bar to inspect coverage</span>
          </div>
        </div>

        {/* Selected Period Distribution Inspector */}
        <div
          data-testid="team-absence-forecast-inspector"
          className="lg:col-span-5 bg-neutral-50/70 dark:bg-black/60 border border-neutral-200 dark:border-neutral-800/90 rounded-xl p-3.5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  {horizon === '7d' ? 'Selected Day Coverage' : 'Weekly Window Coverage'}
                </div>
                <div className="text-sm font-black text-neutral-900 dark:text-white mt-0.5">
                  {selectedBar.rangeLabel}
                </div>
              </div>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border whitespace-nowrap shrink-0 ${selectedGapMeta.className}`}
              >
                {selectedGapMeta.label}
              </span>
            </div>

            {/* Active Capacity Bar */}
            <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 rounded-lg p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-semibold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#c59b27]" />
                  <span>
                    {selectedBar.activeCapacityCount} / {selectedBar.totalTeamSize} Active
                  </span>
                </span>
                <span className="font-black text-neutral-900 dark:text-white">
                  {selectedBar.coveragePercent}% Capacity
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    selectedBar.gapLevel === 'critical'
                      ? 'bg-rose-500'
                      : selectedBar.gapLevel === 'caution'
                      ? 'bg-[#c59b27]'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${selectedBar.coveragePercent}%` }}
                />
              </div>
            </div>

            {/* Affected Staff & Departments */}
            {selectedBar.staffEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-[#111113]/60 px-3 py-4 text-center text-[11px] text-neutral-500 dark:text-neutral-400">
                No leaves scheduled for <strong className="text-neutral-800 dark:text-neutral-200">{selectedBar.rangeLabel}</strong> &middot; Full team available for ticket distribution.
              </div>
            ) : (
              <div className="space-y-2">
                {selectedBar.affectedDepartments.length > 0 && (
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-semibold flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                    <span className="uppercase tracking-wider">Impacted:</span>
                    {selectedBar.affectedDepartments.map((dept) => (
                      <span key={dept.departmentKey} className="text-neutral-800 dark:text-neutral-200">
                        {dept.departmentLabel} ({dept.absentCount}/{dept.totalStaff} off)
                      </span>
                    ))}
                  </div>
                )}

                <div className="max-h-28 overflow-y-auto space-y-1.5 pr-0.5">
                  {selectedBar.staffEntries.map((entry) => (
                    <div
                      key={`${entry.staffId}-${entry.startDate}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-neutral-200 dark:border-neutral-800 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-neutral-900 dark:text-white truncate">
                          {entry.staffName}
                        </div>
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                          {entry.departmentLabel} &middot; {entry.leavePeriod}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold whitespace-nowrap shrink-0 ${
                          entry.approvalState === 'confirmed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-[#dfb746]'
                        }`}
                      >
                        {entry.approvalState === 'confirmed' ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {horizon === '4w' && (selectedBar.confirmedPersonDays > 0 || selectedBar.pendingPersonDays > 0) && (
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 text-[10px] text-neutral-500 dark:text-neutral-400 flex items-center justify-between tabular-nums">
              <span>Weekly Leave Load</span>
              <span>
                <strong className="text-neutral-800 dark:text-neutral-200">
                  {selectedBar.confirmedPersonDays + selectedBar.pendingPersonDays} person-days
                </strong>{' '}
                ({selectedBar.confirmedPersonDays} approved / {selectedBar.pendingPersonDays} pending)
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
