import type { LeaveApprovalStatus, LeaveRequest, TeamMember, TeamRole } from '../types/crm.ts';
import { buildCalendarMonthGrid } from './rolePermissions.ts';
import { formatLeaveDays, parseLeavePeriodDays } from './leaveBalanceUtils.ts';

export type CalendarDepartmentKey =
  | 'head'
  | 'sourcing_leadership'
  | 'market_manager'
  | 'sourcing_data_entry'
  | 'sourcing_qc';

export type CalendarDepartmentFilter = 'all' | CalendarDepartmentKey;

export type CalendarLeaveTypeFilter =
  | 'all'
  | 'annual_leave'
  | 'sick_leave'
  | 'short_permission';

export type CalendarSpanPosition = 'single' | 'start' | 'middle' | 'end';

export type ResourceGapLevel = 'normal' | 'caution' | 'critical';

export interface CalendarLeaveOccurrence {
  id: string;
  requestId?: string;
  source: 'request' | 'member_status';
  staffId: string;
  staffName: string;
  staffRole: TeamRole;
  departmentKey: CalendarDepartmentKey;
  departmentLabel: string;
  leaveType: LeaveRequest['leaveType'] | 'scheduled_leave';
  leavePeriod: string;
  parsedDays: number;
  startDate: string;
  endDate: string;
  spanPosition: CalendarSpanPosition;
  dayIndexInSpan: number;
  spanLengthDays: number;
  reason: string;
  approvalState: 'confirmed' | 'pending';
  rawStatus: LeaveApprovalStatus | string;
  requestRef?: LeaveRequest;
}

export interface DepartmentDayCoverage {
  departmentKey: CalendarDepartmentKey;
  departmentLabel: string;
  totalStaff: number;
  absentCount: number;
  confirmedAbsentCount: number;
  pendingAbsentCount: number;
  activeCount: number;
  coveragePercent: number;
  isGap: boolean;
}

export interface CalendarDaySummary {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  isWeekend: boolean;
  occurrences: CalendarLeaveOccurrence[];
  confirmedCount: number;
  pendingCount: number;
  consideredAbsentCount: number;
  totalScopedStaff: number;
  activeAvailableCount: number;
  coveragePercent: number;
  gapLevel: ResourceGapLevel;
  gapReasons: string[];
  departmentBreakdown: DepartmentDayCoverage[];
}

export interface FlaggedGapDaySummary {
  isoDate: string;
  day: number;
  absentCount: number;
  activeCount: number;
  coveragePercent: number;
  gapLevel: 'caution' | 'critical';
  summary: string;
}

export interface TeamLeaveCalendarModel {
  year: number;
  monthZeroIndexed: number;
  monthKey: string;
  monthLabel: string;
  days: CalendarDaySummary[];
  availableMonthKeys: string[];
  flaggedGapDays: FlaggedGapDaySummary[];
  totals: {
    scopedStaffCount: number;
    confirmedPersonDays: number;
    pendingPersonDays: number;
    criticalGapDays: number;
    cautionGapDays: number;
    lowestCoveragePercent: number;
    activeRequestsInMonth: number;
    pendingRequestsInMonth: number;
    approvedByTypeCount: {
      annual: number;
      sick: number;
      short: number;
    };
    peakGapDay: {
      isoDate: string;
      day: number;
      absentCount: number;
      activeCount: number;
      coveragePercent: number;
      gapLevel: ResourceGapLevel;
    } | null;
  };
  defaultSelectedIsoDate: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DEPARTMENT_ORDER: CalendarDepartmentKey[] = [
  'sourcing_data_entry',
  'sourcing_qc',
  'market_manager',
  'sourcing_leadership',
  'head',
];

export function resolveCalendarDepartmentMeta(role: TeamRole): {
  departmentKey: CalendarDepartmentKey;
  departmentLabel: string;
} {
  if (role === 'head_of_contracting') {
    return { departmentKey: 'head', departmentLabel: 'Head of Contracting' };
  }
  if (role === 'sourcing_leadership') {
    return { departmentKey: 'sourcing_leadership', departmentLabel: 'Sourcing Supervision' };
  }
  if (role === 'contracting') {
    return { departmentKey: 'market_manager', departmentLabel: 'Market Managers' };
  }
  if (role === 'sourcing_qc') {
    return { departmentKey: 'sourcing_qc', departmentLabel: 'Sourcing QC (L2)' };
  }
  return { departmentKey: 'sourcing_data_entry', departmentLabel: 'Sourcing Data Entry (L1)' };
}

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

function enumerateIsoDatesInRange(startIso: string, endIso: string, minIso: string, maxIso: string): string[] {
  const effectiveEnd = endIso >= startIso ? endIso : startIso;
  const clampedStart = startIso > minIso ? startIso : minIso;
  const clampedEnd = effectiveEnd < maxIso ? effectiveEnd : maxIso;
  if (clampedEnd < clampedStart) return [];

  const [sy, sm, sd] = clampedStart.split('-').map(Number);
  const [ey, em, ed] = clampedEnd.split('-').map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const endDt = new Date(Date.UTC(ey, em - 1, ed));

  const dates: string[] = [];
  let guard = 0;
  while (cursor.getTime() <= endDt.getTime() && guard < 60) {
    const yy = cursor.getUTCFullYear();
    const mm = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getUTCDate()).padStart(2, '0');
    dates.push(`${yy}-${mm}-${dd}`);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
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

export function formatMonthKey(year: number, monthZeroIndexed: number): string {
  const dt = new Date(year, monthZeroIndexed, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatShortLeaveDuration(parsedDays: number): string {
  if (parsedDays === 0.25) return '2h (¼d)';
  if (parsedDays === 0.5) return '4h (½d)';
  return `${formatLeaveDays(parsedDays)}d`;
}

function countCalendarDaysInclusive(startIso: string, endIso: string): number {
  const effectiveEnd = endIso >= startIso ? endIso : startIso;
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
}

function resolveSpanMetadata(
  isoDate: string,
  startIso: string,
  endIso: string
): {
  spanPosition: CalendarSpanPosition;
  dayIndexInSpan: number;
  spanLengthDays: number;
} {
  const effectiveEnd = endIso >= startIso ? endIso : startIso;
  const spanLengthDays = countCalendarDaysInclusive(startIso, effectiveEnd);
  if (spanLengthDays <= 1) {
    return { spanPosition: 'single', dayIndexInSpan: 1, spanLengthDays: 1 };
  }
  const dayIndexInSpan = countCalendarDaysInclusive(startIso, isoDate);
  if (isoDate <= startIso) {
    return { spanPosition: 'start', dayIndexInSpan: 1, spanLengthDays };
  }
  if (isoDate >= effectiveEnd) {
    return { spanPosition: 'end', dayIndexInSpan: spanLengthDays, spanLengthDays };
  }
  return { spanPosition: 'middle', dayIndexInSpan, spanLengthDays };
}

function matchesLeaveTypeFilter(
  leaveType: CalendarLeaveOccurrence['leaveType'],
  filter: CalendarLeaveTypeFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'annual_leave') {
    return leaveType === 'annual_leave' || leaveType === 'emergency_leave' || leaveType === 'scheduled_leave';
  }
  return leaveType === filter;
}

export interface BuildTeamLeaveCalendarOptions {
  year: number;
  monthZeroIndexed: number;
  departmentFilter?: CalendarDepartmentFilter;
  leaveTypeFilter?: CalendarLeaveTypeFilter;
  searchQuery?: string;
  includePending?: boolean;
  todayIso?: string;
}

/**
 * Builds a complete monthly team absence & resource-gap calendar model
 * from leave requests and active team member leave statuses.
 */
export function buildTeamLeaveCalendar(
  teamMembers: TeamMember[],
  leaveRequests: LeaveRequest[],
  options: BuildTeamLeaveCalendarOptions
): TeamLeaveCalendarModel {
  const departmentFilter = options.departmentFilter ?? 'all';
  const leaveTypeFilter = options.leaveTypeFilter ?? 'all';
  const normalizedQuery = (options.searchQuery ?? '').trim().toLowerCase();
  const includePending = options.includePending ?? true;

  // Normalize year/month overflow cleanly
  const normalizedDate = new Date(options.year, options.monthZeroIndexed, 1);
  const year = normalizedDate.getFullYear();
  const monthZeroIndexed = normalizedDate.getMonth();
  const monthKey = formatMonthKey(year, monthZeroIndexed);
  const monthLabel = `${MONTH_NAMES[monthZeroIndexed]} ${year}`;

  const gridCells = buildCalendarMonthGrid(year, monthZeroIndexed);
  const minGridIso = gridCells[0].isoDate;
  const maxGridIso = gridCells[gridCells.length - 1].isoDate;

  // Scoped members matching department filter
  const scopedMembers = (teamMembers || []).filter((m) => {
    const dept = resolveCalendarDepartmentMeta(m.role);
    return departmentFilter === 'all' || dept.departmentKey === departmentFilter;
  });

  const deptTotalsMap = new Map<CalendarDepartmentKey, { label: string; totalStaff: number }>();
  for (const member of scopedMembers) {
    const dept = resolveCalendarDepartmentMeta(member.role);
    const existing = deptTotalsMap.get(dept.departmentKey);
    if (existing) {
      existing.totalStaff += 1;
    } else {
      deptTotalsMap.set(dept.departmentKey, {
        label: dept.departmentLabel,
        totalStaff: 1,
      });
    }
  }

  // Track active months across all visible requests for quick month switching
  const monthSet = new Set<string>();
  const dayMap = new Map<string, CalendarLeaveOccurrence[]>();
  gridCells.forEach((c) => dayMap.set(c.isoDate, []));

  // Track which (staffKey, isoDate) already has a request occurrence to prevent double counting member_status
  const coveredStaffDates = new Set<string>();
  const activeRequestIdsInMonth = new Set<string>();
  const pendingRequestIdsInMonth = new Set<string>();

  const activeAnnualIds = new Set<string>();
  const activeSickIds = new Set<string>();
  const activeShortIds = new Set<string>();

  for (const req of leaveRequests || []) {
    const approvalState = mapApprovalState(req.status);
    if (!approvalState) continue; // Ignore rejected & recalled

    const dept = resolveCalendarDepartmentMeta(req.staffRole);
    if (departmentFilter !== 'all' && dept.departmentKey !== departmentFilter) {
      continue;
    }

    if (!matchesLeaveTypeFilter(req.leaveType, leaveTypeFilter)) {
      continue;
    }

    if (normalizedQuery) {
      const hay = `${req.staffName} ${dept.departmentLabel} ${req.leaveType} ${req.leavePeriod} ${req.reason} ${req.status}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) {
        continue;
      }
    }

    const startIso = normalizeIsoDate(req.startDate);
    if (!startIso) continue;
    const endIso = normalizeIsoDate(req.endDate) ?? startIso;
    const normalizedEnd = endIso >= startIso ? endIso : startIso;

    monthSet.add(startIso.slice(0, 7));
    monthSet.add(normalizedEnd.slice(0, 7));

    const parsedDays = parseLeavePeriodDays(req.leavePeriod, startIso, normalizedEnd);
    const occurrenceTemplate: Omit<
      CalendarLeaveOccurrence,
      'id' | 'spanPosition' | 'dayIndexInSpan' | 'spanLengthDays'
    > = {
      requestId: req.id,
      source: 'request',
      staffId: req.staffId,
      staffName: req.staffName,
      staffRole: req.staffRole,
      departmentKey: dept.departmentKey,
      departmentLabel: dept.departmentLabel,
      leaveType: req.leaveType,
      leavePeriod: req.leavePeriod,
      parsedDays,
      startDate: startIso,
      endDate: normalizedEnd,
      reason: req.reason,
      approvalState,
      rawStatus: req.status,
      requestRef: req,
    };

    const dates = enumerateIsoDatesInRange(startIso, normalizedEnd, minGridIso, maxGridIso);
    for (const iso of dates) {
      if (approvalState === 'pending' && !includePending) {
        // Still record month presence for availability badge, just don't add if excluded from simulation
        continue;
      }
      const list = dayMap.get(iso);
      if (list) {
        const spanMeta = resolveSpanMetadata(iso, startIso, normalizedEnd);
        list.push({
          ...occurrenceTemplate,
          ...spanMeta,
          id: `${req.id}_${iso}`,
        });
        coveredStaffDates.add(`${req.staffId}:${iso}`);
        coveredStaffDates.add(`${req.staffName}:${iso}`);

        if (iso.startsWith(monthKey)) {
          if (approvalState === 'confirmed') {
            activeRequestIdsInMonth.add(req.id);
            if (req.leaveType === 'sick_leave') {
              activeSickIds.add(req.id);
            } else if (req.leaveType === 'short_permission') {
              activeShortIds.add(req.id);
            } else {
              activeAnnualIds.add(req.id);
            }
          } else {
            pendingRequestIdsInMonth.add(req.id);
          }
        }
      }
    }
  }

  // Also project direct member leave statuses (e.g., Head or Supervision direct duty/leave edits)
  for (const member of scopedMembers) {
    if (!member.leaveStatus || member.leaveStatus === 'active_duty') continue;
    const startIso = normalizeIsoDate(member.leaveStartDate);
    if (!startIso) continue;
    const endIso = normalizeIsoDate(member.leaveEndDate) ?? startIso;
    const normalizedEnd = endIso >= startIso ? endIso : startIso;
    const dept = resolveCalendarDepartmentMeta(member.role);

    const resolvedLeaveType: CalendarLeaveOccurrence['leaveType'] =
      member.leaveStatus === 'on_sick_leave'
        ? 'sick_leave'
        : member.leaveStatus === 'short_leave'
        ? 'short_permission'
        : 'annual_leave';

    if (!matchesLeaveTypeFilter(resolvedLeaveType, leaveTypeFilter)) {
      continue;
    }

    if (normalizedQuery) {
      const hay = `${member.name} ${dept.departmentLabel} ${member.leaveStatus} ${member.leavePeriod || ''} ${member.leaveReason || ''}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) continue;
    }

    monthSet.add(startIso.slice(0, 7));
    monthSet.add(normalizedEnd.slice(0, 7));

    const periodText = member.leavePeriod || 'Full Day';
    const parsedDays = parseLeavePeriodDays(periodText, startIso, normalizedEnd);
    const dates = enumerateIsoDatesInRange(startIso, normalizedEnd, minGridIso, maxGridIso);

    for (const iso of dates) {
      if (
        coveredStaffDates.has(`${member.id}:${iso}`) ||
        coveredStaffDates.has(`${member.name}:${iso}`)
      ) {
        continue;
      }
      const list = dayMap.get(iso);
      if (list) {
        const spanMeta = resolveSpanMetadata(iso, startIso, normalizedEnd);
        list.push({
          id: `member_${member.id}_${iso}`,
          source: 'member_status',
          staffId: member.id,
          staffName: member.name,
          staffRole: member.role,
          departmentKey: dept.departmentKey,
          departmentLabel: dept.departmentLabel,
          leaveType: resolvedLeaveType,
          leavePeriod: periodText,
          parsedDays,
          startDate: startIso,
          endDate: normalizedEnd,
          ...spanMeta,
          reason: member.leaveReason || `Status: ${member.leaveStatus.replace(/_/g, ' ')}`,
          approvalState: 'confirmed',
          rawStatus: member.leaveStatus,
        });
        coveredStaffDates.add(`${member.id}:${iso}`);
        coveredStaffDates.add(`${member.name}:${iso}`);
      }
    }
  }

  let confirmedPersonDays = 0;
  let pendingPersonDays = 0;
  let criticalGapDays = 0;
  let cautionGapDays = 0;
  let peakGapDay: TeamLeaveCalendarModel['totals']['peakGapDay'] = null;

  const days: CalendarDaySummary[] = gridCells.map((cell) => {
    const rawOccurrences = dayMap.get(cell.isoDate) ?? [];
    const occurrences = [...rawOccurrences].sort((a, b) => {
      if (a.approvalState !== b.approvalState) {
        return a.approvalState === 'confirmed' ? -1 : 1;
      }
      const deptDiff =
        DEPARTMENT_ORDER.indexOf(a.departmentKey) - DEPARTMENT_ORDER.indexOf(b.departmentKey);
      if (deptDiff !== 0) return deptDiff;
      return a.staffName.localeCompare(b.staffName);
    });

    const confirmedIds = new Set<string>();
    const pendingIds = new Set<string>();
    const allIds = new Set<string>();

    const perDeptStats = new Map<
      CalendarDepartmentKey,
      { confirmed: Set<string>; pending: Set<string>; all: Set<string> }
    >();

    for (const occ of occurrences) {
      const key = occ.staffId || occ.staffName;
      allIds.add(key);
      if (occ.approvalState === 'confirmed') {
        confirmedIds.add(key);
      } else {
        pendingIds.add(key);
      }

      if (!perDeptStats.has(occ.departmentKey)) {
        perDeptStats.set(occ.departmentKey, {
          confirmed: new Set(),
          pending: new Set(),
          all: new Set(),
        });
      }
      const bucket = perDeptStats.get(occ.departmentKey)!;
      bucket.all.add(key);
      if (occ.approvalState === 'confirmed') {
        bucket.confirmed.add(key);
      } else {
        bucket.pending.add(key);
      }
    }

    const totalScopedStaff = scopedMembers.length;
    const confirmedCount = confirmedIds.size;
    const pendingCount = pendingIds.size;
    const consideredAbsentCount = allIds.size;
    const activeAvailableCount = Math.max(0, totalScopedStaff - consideredAbsentCount);
    const coveragePercent =
      totalScopedStaff > 0
        ? Math.round((activeAvailableCount / totalScopedStaff) * 100)
        : 100;

    const departmentBreakdown: DepartmentDayCoverage[] = DEPARTMENT_ORDER.filter((dk) =>
      deptTotalsMap.has(dk)
    ).map((dk) => {
      const meta = deptTotalsMap.get(dk)!;
      const stats = perDeptStats.get(dk);
      const absentCount = stats ? stats.all.size : 0;
      const confirmedAbsentCount = stats ? stats.confirmed.size : 0;
      const pendingAbsentCount = stats ? stats.pending.size : 0;
      const activeCount = Math.max(0, meta.totalStaff - absentCount);
      const deptCoveragePercent =
        meta.totalStaff > 0 ? Math.round((activeCount / meta.totalStaff) * 100) : 100;
      const isGap =
        absentCount >= 2 ||
        (meta.totalStaff <= 2 && absentCount >= 1) ||
        deptCoveragePercent < 80;

      return {
        departmentKey: dk,
        departmentLabel: meta.label,
        totalStaff: meta.totalStaff,
        absentCount,
        confirmedAbsentCount,
        pendingAbsentCount,
        activeCount,
        coveragePercent: deptCoveragePercent,
        isGap,
      };
    });

    const gapReasons: string[] = [];
    for (const d of departmentBreakdown) {
      if (d.absentCount === 0) continue;
      if (d.departmentKey === 'sourcing_leadership' && d.absentCount >= 2) {
        gapReasons.push('Both Sourcing Supervision leads scheduled off simultaneously');
      } else if (d.departmentKey === 'sourcing_leadership' && d.absentCount === 1) {
        gapReasons.push('Sourcing Supervision reduced to single lead (50% cover)');
      } else if (d.absentCount >= 2) {
        gapReasons.push(`${d.absentCount} ${d.departmentLabel} absent (${d.activeCount}/${d.totalStaff} active)`);
      } else if (d.totalStaff === 1 && d.absentCount >= 1) {
        gapReasons.push(`${d.departmentLabel} absent (backup needed)`);
      }
    }

    if (consideredAbsentCount >= 3 && gapReasons.length === 0) {
      gapReasons.push(`${consideredAbsentCount} team members absent across departments`);
    } else if (consideredAbsentCount === 2 && gapReasons.length === 0) {
      gapReasons.push('2 concurrent absences across team');
    }

    let gapLevel: ResourceGapLevel = 'normal';
    const hasCriticalDeptGap = departmentBreakdown.some(
      (d) =>
        d.absentCount >= 2 ||
        (d.totalStaff > 2 && d.coveragePercent < 70)
    );

    if (consideredAbsentCount >= 3 || hasCriticalDeptGap || coveragePercent < 75) {
      gapLevel = 'critical';
    } else if (
      consideredAbsentCount === 2 ||
      departmentBreakdown.some((d) => d.isGap) ||
      (consideredAbsentCount >= 1 && coveragePercent < 90)
    ) {
      gapLevel = 'caution';
    }

    const [cy, cm, cd] = cell.isoDate.split('-').map(Number);
    const dayOfWeek = new Date(Date.UTC(cy, cm - 1, cd)).getUTCDay();
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6; // Fri & Sat standard MENA weekend

    if (cell.inCurrentMonth) {
      confirmedPersonDays += confirmedCount;
      pendingPersonDays += pendingCount;
      if (gapLevel === 'critical') criticalGapDays += 1;
      else if (gapLevel === 'caution') cautionGapDays += 1;
    }

    return {
      isoDate: cell.isoDate,
      day: cell.day,
      inCurrentMonth: cell.inCurrentMonth,
      dayOfWeek,
      isWeekend,
      occurrences,
      confirmedCount,
      pendingCount,
      consideredAbsentCount,
      totalScopedStaff,
      activeAvailableCount,
      coveragePercent,
      gapLevel,
      gapReasons,
      departmentBreakdown,
    };
  });

  const inMonthDays = days.filter((d) => d.inCurrentMonth);
  const flaggedGapDays: FlaggedGapDaySummary[] = [];
  let lowestCoveragePercent = 100;

  for (const day of inMonthDays) {
    if (day.coveragePercent < lowestCoveragePercent) {
      lowestCoveragePercent = day.coveragePercent;
    }

    if (day.gapLevel === 'critical' || day.gapLevel === 'caution') {
      flaggedGapDays.push({
        isoDate: day.isoDate,
        day: day.day,
        absentCount: day.consideredAbsentCount,
        activeCount: day.activeAvailableCount,
        coveragePercent: day.coveragePercent,
        gapLevel: day.gapLevel,
        summary: day.gapReasons[0] ?? `${day.consideredAbsentCount} staff off`,
      });
    }

    if (
      day.consideredAbsentCount > 0 &&
      (!peakGapDay ||
        day.consideredAbsentCount > peakGapDay.absentCount ||
        (day.consideredAbsentCount === peakGapDay.absentCount && !day.isWeekend))
    ) {
      peakGapDay = {
        isoDate: day.isoDate,
        day: day.day,
        absentCount: day.consideredAbsentCount,
        activeCount: day.activeAvailableCount,
        coveragePercent: day.coveragePercent,
        gapLevel: day.gapLevel,
      };
    }
  }

  const todayMatch = options.todayIso
    ? inMonthDays.find((d) => d.isoDate === options.todayIso)
    : undefined;

  let defaultSelectedIsoDate = inMonthDays[0]?.isoDate ?? `${monthKey}-01`;
  if (todayMatch && todayMatch.consideredAbsentCount > 0) {
    defaultSelectedIsoDate = todayMatch.isoDate;
  } else if (peakGapDay) {
    defaultSelectedIsoDate = peakGapDay.isoDate;
  } else if (todayMatch) {
    defaultSelectedIsoDate = todayMatch.isoDate;
  }

  return {
    year,
    monthZeroIndexed,
    monthKey,
    monthLabel,
    days,
    availableMonthKeys: Array.from(monthSet).sort(),
    flaggedGapDays,
    totals: {
      scopedStaffCount: scopedMembers.length,
      confirmedPersonDays,
      pendingPersonDays,
      criticalGapDays,
      cautionGapDays,
      lowestCoveragePercent,
      activeRequestsInMonth: activeRequestIdsInMonth.size,
      pendingRequestsInMonth: pendingRequestIdsInMonth.size,
      approvedByTypeCount: {
        annual: activeAnnualIds.size,
        sick: activeSickIds.size,
        short: activeShortIds.size,
      },
      peakGapDay,
    },
    defaultSelectedIsoDate,
  };
}
