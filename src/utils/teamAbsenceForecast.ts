import type { LeaveApprovalStatus, LeaveRequest, TeamMember, TeamRole } from '../types/crm.ts';
import {
  resolveCalendarDepartmentMeta,
  type CalendarDepartmentFilter,
  type CalendarDepartmentKey,
  type ResourceGapLevel,
} from './teamLeaveCalendar.ts';
import { parseLeavePeriodDays } from './leaveBalanceUtils.ts';

export type ForecastHorizonMode = '7d' | '4w';

export interface ForecastStaffEntry {
  staffId: string;
  staffName: string;
  staffRole: TeamRole;
  departmentKey: CalendarDepartmentKey;
  departmentLabel: string;
  leavePeriod: string;
  parsedDays: number;
  startDate: string;
  endDate: string;
  approvalState: 'confirmed' | 'pending';
  rawStatus: LeaveApprovalStatus | string;
}

export interface ForecastDepartmentImpact {
  departmentKey: CalendarDepartmentKey;
  departmentLabel: string;
  absentCount: number;
  totalStaff: number;
  coveragePercent: number;
}

export interface ForecastBarItem {
  id: string;
  shortLabel: string;
  subLabel: string;
  rangeLabel: string;
  startIso: string;
  endIso: string;
  isToday: boolean;
  isWeekend: boolean;
  confirmedCount: number;
  pendingCount: number;
  totalAbsentCount: number;
  confirmedPersonDays: number;
  pendingPersonDays: number;
  totalTeamSize: number;
  activeCapacityCount: number;
  coveragePercent: number;
  gapLevel: ResourceGapLevel;
  affectedDepartments: ForecastDepartmentImpact[];
  staffEntries: ForecastStaffEntry[];
}

export interface TeamAbsenceForecastModel {
  todayIso: string;
  departmentFilter: CalendarDepartmentFilter;
  includePending: boolean;
  totalTeamSize: number;
  maxBarCount7d: number;
  maxBarCount4w: number;
  dailyBars: ForecastBarItem[];
  weeklyBars: ForecastBarItem[];
  defaultSelected7dId: string;
  defaultSelected4wId: string;
  summary: {
    upcomingConfirmedPersonDays7d: number;
    upcomingPendingPersonDays7d: number;
    upcomingConfirmedPersonDays28d: number;
    upcomingPendingPersonDays28d: number;
    distinctStaffAffected7d: number;
    distinctStaffAffected28d: number;
    peakDay7d: {
      id: string;
      label: string;
      absentCount: number;
      coveragePercent: number;
      gapLevel: ResourceGapLevel;
    } | null;
    lowestCoveragePercent7d: number;
    topImpactedDepartment7d: ForecastDepartmentImpact | null;
  };
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function normalizeIsoDate(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return trimmed;
}

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${MONTH_SHORT[m - 1]} ${d}`;
}

function getDayOfWeekUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function mapApprovalState(status: LeaveApprovalStatus): 'confirmed' | 'pending' | null {
  if (
    status === 'approved' ||
    status === 'recall_pending_sourcing_leadership' ||
    status === 'recall_pending_head_of_contracting'
  ) {
    return 'confirmed';
  }
  if (
    status === 'pending_sourcing_leadership' ||
    status === 'pending_head_of_contracting'
  ) {
    return 'pending';
  }
  return null;
}

function evaluateGapLevel(
  totalAbsentCount: number,
  totalTeamSize: number,
  affectedDepartments: ForecastDepartmentImpact[]
): ResourceGapLevel {
  const coveragePercent =
    totalTeamSize > 0 ? Math.round(((Math.max(0, totalTeamSize - totalAbsentCount)) / totalTeamSize) * 100) : 100;

  const hasCriticalDept = affectedDepartments.some(
    (d) =>
      d.absentCount >= 2 ||
      (d.departmentKey === 'sourcing_leadership' && d.absentCount >= 2) ||
      (d.totalStaff > 2 && d.coveragePercent < 70)
  );

  if (totalAbsentCount >= 3 || hasCriticalDept || coveragePercent < 75) {
    return 'critical';
  }

  const hasCautionDept = affectedDepartments.some(
    (d) => d.absentCount >= 1 && (d.totalStaff <= 2 || d.coveragePercent < 85)
  );

  if (totalAbsentCount === 2 || hasCautionDept || (totalAbsentCount >= 1 && coveragePercent < 90)) {
    return 'caution';
  }

  return 'normal';
}

export interface BuildTeamAbsenceForecastOptions {
  todayIso?: string;
  departmentFilter?: CalendarDepartmentFilter;
  includePending?: boolean;
}

/**
 * Builds a proactive 7-day daily and 4-week rolling absence forecast model
 * to support management resource distribution on the main dashboard.
 */
export function buildTeamAbsenceForecast(
  teamMembers: TeamMember[],
  leaveRequests: LeaveRequest[],
  options?: BuildTeamAbsenceForecastOptions
): TeamAbsenceForecastModel {
  const now = new Date();
  const fallbackToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const todayIso = normalizeIsoDate(options?.todayIso) ?? fallbackToday;
  const departmentFilter = options?.departmentFilter ?? 'all';
  const includePending = options?.includePending ?? true;

  const scopedMembers = (teamMembers || []).filter((m) => {
    const dept = resolveCalendarDepartmentMeta(m.role);
    return departmentFilter === 'all' || dept.departmentKey === departmentFilter;
  });

  const deptTotals = new Map<CalendarDepartmentKey, { label: string; totalStaff: number }>();
  for (const m of scopedMembers) {
    const dept = resolveCalendarDepartmentMeta(m.role);
    const prev = deptTotals.get(dept.departmentKey);
    if (prev) {
      prev.totalStaff += 1;
    } else {
      deptTotals.set(dept.departmentKey, { label: dept.departmentLabel, totalStaff: 1 });
    }
  }

  // Build 28 consecutive dates starting from todayIso
  const windowDates: string[] = [];
  for (let i = 0; i < 28; i += 1) {
    windowDates.push(addDaysIso(todayIso, i));
  }
  const minIso = windowDates[0];
  const maxIso = windowDates[windowDates.length - 1];

  const dayEntriesMap = new Map<string, Map<string, ForecastStaffEntry>>();
  for (const iso of windowDates) {
    dayEntriesMap.set(iso, new Map());
  }

  // First project formal LeaveRequests (confirmed prioritized over pending for the same staff/day)
  for (const req of leaveRequests || []) {
    const approvalState = mapApprovalState(req.status);
    if (!approvalState) continue;
    if (approvalState === 'pending' && !includePending) continue;

    const dept = resolveCalendarDepartmentMeta(req.staffRole);
    if (departmentFilter !== 'all' && dept.departmentKey !== departmentFilter) {
      continue;
    }

    const startIso = normalizeIsoDate(req.startDate);
    if (!startIso) continue;
    const rawEnd = normalizeIsoDate(req.endDate) ?? startIso;
    const endIso = rawEnd >= startIso ? rawEnd : startIso;

    if (endIso < minIso || startIso > maxIso) continue;

    const clampedStart = startIso > minIso ? startIso : minIso;
    const clampedEnd = endIso < maxIso ? endIso : maxIso;
    const parsedDays = parseLeavePeriodDays(req.leavePeriod, startIso, endIso);

    let cursor = clampedStart;
    let guard = 0;
    while (cursor <= clampedEnd && guard < 30) {
      const bucket = dayEntriesMap.get(cursor);
      if (bucket) {
        const staffKey = req.staffId || req.staffName;
        const existing = bucket.get(staffKey);
        if (!existing || (existing.approvalState === 'pending' && approvalState === 'confirmed')) {
          bucket.set(staffKey, {
            staffId: req.staffId,
            staffName: req.staffName,
            staffRole: req.staffRole,
            departmentKey: dept.departmentKey,
            departmentLabel: dept.departmentLabel,
            leavePeriod: req.leavePeriod,
            parsedDays,
            startDate: startIso,
            endDate: endIso,
            approvalState,
            rawStatus: req.status,
          });
        }
      }
      cursor = addDaysIso(cursor, 1);
      guard += 1;
    }
  }

  // Also project direct member leaveStatus dates if not already covered by a LeaveRequest
  for (const member of scopedMembers) {
    if (!member.leaveStatus || member.leaveStatus === 'active_duty') continue;
    const startIso = normalizeIsoDate(member.leaveStartDate);
    if (!startIso) continue;
    const rawEnd = normalizeIsoDate(member.leaveEndDate) ?? startIso;
    const endIso = rawEnd >= startIso ? rawEnd : startIso;

    if (endIso < minIso || startIso > maxIso) continue;

    const dept = resolveCalendarDepartmentMeta(member.role);
    const clampedStart = startIso > minIso ? startIso : minIso;
    const clampedEnd = endIso < maxIso ? endIso : maxIso;
    const periodText = member.leavePeriod || 'Full Day';
    const parsedDays = parseLeavePeriodDays(periodText, startIso, endIso);

    let cursor = clampedStart;
    let guard = 0;
    while (cursor <= clampedEnd && guard < 30) {
      const bucket = dayEntriesMap.get(cursor);
      if (bucket) {
        const staffKey = member.id || member.name;
        const hasMatch =
          bucket.has(staffKey) ||
          Array.from(bucket.values()).some((e) => e.staffName === member.name);
        if (!hasMatch) {
          bucket.set(staffKey, {
            staffId: member.id,
            staffName: member.name,
            staffRole: member.role,
            departmentKey: dept.departmentKey,
            departmentLabel: dept.departmentLabel,
            leavePeriod: periodText,
            parsedDays,
            startDate: startIso,
            endDate: endIso,
            approvalState: 'confirmed',
            rawStatus: member.leaveStatus,
          });
        }
      }
      cursor = addDaysIso(cursor, 1);
      guard += 1;
    }
  }

  const totalTeamSize = scopedMembers.length;

  // Build 28 daily records first, take first 7 for dailyBars
  const all28Days: ForecastBarItem[] = windowDates.map((iso, idx) => {
    const entries = Array.from(dayEntriesMap.get(iso)?.values() ?? []).sort((a, b) => {
      if (a.approvalState !== b.approvalState) {
        return a.approvalState === 'confirmed' ? -1 : 1;
      }
      return a.staffName.localeCompare(b.staffName);
    });

    const confirmedCount = entries.filter((e) => e.approvalState === 'confirmed').length;
    const pendingCount = entries.filter((e) => e.approvalState === 'pending').length;
    const totalAbsentCount = entries.length;
    const activeCapacityCount = Math.max(0, totalTeamSize - totalAbsentCount);
    const coveragePercent =
      totalTeamSize > 0 ? Math.round((activeCapacityCount / totalTeamSize) * 100) : 100;

    const deptAbsentCounts = new Map<CalendarDepartmentKey, number>();
    for (const e of entries) {
      deptAbsentCounts.set(e.departmentKey, (deptAbsentCounts.get(e.departmentKey) ?? 0) + 1);
    }
    const affectedDepartments: ForecastDepartmentImpact[] = Array.from(deptAbsentCounts.entries())
      .map(([deptKey, absentCount]) => {
        const meta = deptTotals.get(deptKey) ?? { label: deptKey, totalStaff: absentCount };
        const activeDept = Math.max(0, meta.totalStaff - absentCount);
        return {
          departmentKey: deptKey,
          departmentLabel: meta.label,
          absentCount,
          totalStaff: meta.totalStaff,
          coveragePercent: meta.totalStaff > 0 ? Math.round((activeDept / meta.totalStaff) * 100) : 100,
        };
      })
      .sort((a, b) => b.absentCount - a.absentCount);

    const dow = getDayOfWeekUtc(iso);
    const isWeekend = dow === 5 || dow === 6;
    const dayNum = Number(iso.slice(8, 10));

    return {
      id: iso,
      shortLabel: idx === 0 ? 'Today' : WEEKDAY_SHORT[dow],
      subLabel: `${MONTH_SHORT[Number(iso.slice(5, 7)) - 1]} ${dayNum}`,
      rangeLabel: `${WEEKDAY_SHORT[dow]}, ${formatShortDate(iso)}`,
      startIso: iso,
      endIso: iso,
      isToday: idx === 0,
      isWeekend,
      confirmedCount,
      pendingCount,
      totalAbsentCount,
      confirmedPersonDays: confirmedCount,
      pendingPersonDays: pendingCount,
      totalTeamSize,
      activeCapacityCount,
      coveragePercent,
      gapLevel: evaluateGapLevel(totalAbsentCount, totalTeamSize, affectedDepartments),
      affectedDepartments,
      staffEntries: entries,
    };
  });

  const dailyBars = all28Days.slice(0, 7);

  // Build 4 consecutive weekly buckets (days 0-6, 7-13, 14-20, 21-27)
  const weeklyBars: ForecastBarItem[] = [0, 1, 2, 3].map((wkIdx) => {
    const slice = all28Days.slice(wkIdx * 7, wkIdx * 7 + 7);
    const startIso = slice[0].startIso;
    const endIso = slice[slice.length - 1].endIso;

    // Peak day within the week determines concurrent staffing gap; also track distinct staff and person-days
    let peakDay = slice[0];
    let confirmedPersonDays = 0;
    let pendingPersonDays = 0;

    const distinctStaffMap = new Map<string, ForecastStaffEntry>();
    const peakDeptAbsent = new Map<CalendarDepartmentKey, number>();

    for (const d of slice) {
      confirmedPersonDays += d.confirmedCount;
      pendingPersonDays += d.pendingCount;
      if (
        d.totalAbsentCount > peakDay.totalAbsentCount ||
        (d.totalAbsentCount === peakDay.totalAbsentCount && d.confirmedCount > peakDay.confirmedCount)
      ) {
        peakDay = d;
      }
      for (const entry of d.staffEntries) {
        const key = entry.staffId || entry.staffName;
        const existing = distinctStaffMap.get(key);
        if (!existing || (existing.approvalState === 'pending' && entry.approvalState === 'confirmed')) {
          distinctStaffMap.set(key, entry);
        }
      }
      for (const dep of d.affectedDepartments) {
        const prevMax = peakDeptAbsent.get(dep.departmentKey) ?? 0;
        if (dep.absentCount > prevMax) {
          peakDeptAbsent.set(dep.departmentKey, dep.absentCount);
        }
      }
    }

    const distinctEntries = Array.from(distinctStaffMap.values()).sort((a, b) => {
      if (a.approvalState !== b.approvalState) {
        return a.approvalState === 'confirmed' ? -1 : 1;
      }
      return a.staffName.localeCompare(b.staffName);
    });

    const confirmedCount = distinctEntries.filter((e) => e.approvalState === 'confirmed').length;
    const pendingCount = distinctEntries.filter((e) => e.approvalState === 'pending').length;
    const totalAbsentCount = distinctEntries.length;

    const affectedDepartments: ForecastDepartmentImpact[] = Array.from(peakDeptAbsent.entries())
      .map(([deptKey, absentCount]) => {
        const meta = deptTotals.get(deptKey) ?? { label: deptKey, totalStaff: absentCount };
        const activeDept = Math.max(0, meta.totalStaff - absentCount);
        return {
          departmentKey: deptKey,
          departmentLabel: meta.label,
          absentCount,
          totalStaff: meta.totalStaff,
          coveragePercent: meta.totalStaff > 0 ? Math.round((activeDept / meta.totalStaff) * 100) : 100,
        };
      })
      .sort((a, b) => b.absentCount - a.absentCount);

    const activeCapacityCount = Math.max(0, totalTeamSize - peakDay.totalAbsentCount);
    const coveragePercent =
      totalTeamSize > 0 ? Math.round((activeCapacityCount / totalTeamSize) * 100) : 100;

    return {
      id: `week-${wkIdx + 1}`,
      shortLabel: wkIdx === 0 ? 'This Wk' : `Wk ${wkIdx + 1}`,
      subLabel: `${formatShortDate(startIso)}`,
      rangeLabel: `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`,
      startIso,
      endIso,
      isToday: wkIdx === 0,
      isWeekend: false,
      confirmedCount,
      pendingCount,
      totalAbsentCount,
      confirmedPersonDays,
      pendingPersonDays,
      totalTeamSize,
      activeCapacityCount,
      coveragePercent,
      gapLevel: peakDay.gapLevel,
      affectedDepartments,
      staffEntries: distinctEntries,
    };
  });

  const maxBarCount7d = Math.max(1, ...dailyBars.map((b) => b.totalAbsentCount));
  const maxBarCount4w = Math.max(1, ...weeklyBars.map((b) => b.totalAbsentCount));

  // Summary computations
  const upcomingConfirmedPersonDays7d = dailyBars.reduce((acc, d) => acc + d.confirmedPersonDays, 0);
  const upcomingPendingPersonDays7d = dailyBars.reduce((acc, d) => acc + d.pendingPersonDays, 0);
  const upcomingConfirmedPersonDays28d = all28Days.reduce((acc, d) => acc + d.confirmedPersonDays, 0);
  const upcomingPendingPersonDays28d = all28Days.reduce((acc, d) => acc + d.pendingPersonDays, 0);

  const staff7d = new Set<string>();
  dailyBars.forEach((d) => d.staffEntries.forEach((e) => staff7d.add(e.staffId || e.staffName)));
  const staff28d = new Set<string>();
  all28Days.forEach((d) => d.staffEntries.forEach((e) => staff28d.add(e.staffId || e.staffName)));

  let peakDayBar: ForecastBarItem | null = null;
  for (const d of dailyBars) {
    if (
      d.totalAbsentCount > 0 &&
      (!peakDayBar ||
        d.totalAbsentCount > peakDayBar.totalAbsentCount ||
        (d.totalAbsentCount === peakDayBar.totalAbsentCount && !d.isWeekend && peakDayBar.isWeekend))
    ) {
      peakDayBar = d;
    }
  }

  const lowestCoveragePercent7d = dailyBars.reduce(
    (min, d) => (d.coveragePercent < min ? d.coveragePercent : min),
    100
  );

  // Top impacted department in 7d by person-days
  const deptDays7d = new Map<CalendarDepartmentKey, number>();
  dailyBars.forEach((d) => {
    d.staffEntries.forEach((e) => {
      deptDays7d.set(e.departmentKey, (deptDays7d.get(e.departmentKey) ?? 0) + 1);
    });
  });
  let topImpactedDepartment7d: ForecastDepartmentImpact | null = null;
  for (const [deptKey, personDays] of deptDays7d.entries()) {
    const meta = deptTotals.get(deptKey) ?? { label: deptKey, totalStaff: 1 };
    const candidate: ForecastDepartmentImpact = {
      departmentKey: deptKey,
      departmentLabel: meta.label,
      absentCount: personDays,
      totalStaff: meta.totalStaff,
      coveragePercent: lowestCoveragePercent7d,
    };
    if (!topImpactedDepartment7d || candidate.absentCount > topImpactedDepartment7d.absentCount) {
      topImpactedDepartment7d = candidate;
    }
  }

  const defaultSelected7dId = peakDayBar?.id ?? dailyBars[0].id;
  const peakWeek =
    weeklyBars.find((w) => w.totalAbsentCount > 0) ?? weeklyBars[0];

  return {
    todayIso,
    departmentFilter,
    includePending,
    totalTeamSize,
    maxBarCount7d,
    maxBarCount4w,
    dailyBars,
    weeklyBars,
    defaultSelected7dId,
    defaultSelected4wId: peakWeek.id,
    summary: {
      upcomingConfirmedPersonDays7d,
      upcomingPendingPersonDays7d,
      upcomingConfirmedPersonDays28d,
      upcomingPendingPersonDays28d,
      distinctStaffAffected7d: staff7d.size,
      distinctStaffAffected28d: staff28d.size,
      peakDay7d: peakDayBar
        ? {
            id: peakDayBar.id,
            label: peakDayBar.rangeLabel,
            absentCount: peakDayBar.totalAbsentCount,
            coveragePercent: peakDayBar.coveragePercent,
            gapLevel: peakDayBar.gapLevel,
          }
        : null,
      lowestCoveragePercent7d,
      topImpactedDepartment7d,
    },
  };
}
