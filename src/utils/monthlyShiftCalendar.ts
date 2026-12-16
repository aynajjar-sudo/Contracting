import type { AttendanceRecord, LeaveRequest, TeamMember } from '../types/crm.ts';
import { buildCalendarMonthGrid } from './rolePermissions.ts';

export type ShiftDayCode =
  | '08:30 - 17:30'
  | '13:00 - 22:00'
  | 'Weekend Off'
  | 'Public Holiday Duty'
  | 'On Leave';

export type MonthlyShiftOverrides = Record<string, Record<string, ShiftDayCode>>;

export const MONTH_OPTIONS = [
  'November 2026',
  'December 2026',
  'January 2027',
  'February 2027',
] as const;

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

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const DEFAULT_TODAY_ISO = '2026-11-22';

export function parseMonthLabel(label: string): {
  year: number;
  monthZeroIndexed: number;
  monthKey: string;
  monthLabel: string;
} {
  const parts = (label || '').trim().split(/\s+/);
  if (parts.length === 2) {
    const monthIndex = MONTH_NAMES.findIndex(
      (m) => m.toLowerCase() === parts[0].toLowerCase()
    );
    const parsedYear = Number(parts[1]);
    if (monthIndex >= 0 && Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
      const monthKey = `${parsedYear}-${String(monthIndex + 1).padStart(2, '0')}`;
      return {
        year: parsedYear,
        monthZeroIndexed: monthIndex,
        monthKey,
        monthLabel: `${MONTH_NAMES[monthIndex]} ${parsedYear}`,
      };
    }
  }
  return {
    year: 2026,
    monthZeroIndexed: 10,
    monthKey: '2026-11',
    monthLabel: 'November 2026',
  };
}

export function formatMonthLabel(year: number, monthZeroIndexed: number): string {
  const dt = new Date(year, monthZeroIndexed, 1);
  return `${MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function stepMonthLabel(label: string, deltaMonths: number): string {
  const { year, monthZeroIndexed } = parseMonthLabel(label);
  const dt = new Date(year, monthZeroIndexed + deltaMonths, 1);
  return formatMonthLabel(dt.getFullYear(), dt.getMonth());
}

export function getDefaultDateForMonth(monthLabel: string, todayIso = DEFAULT_TODAY_ISO): string {
  const { monthKey } = parseMonthLabel(monthLabel);
  if (todayIso.startsWith(`${monthKey}-`)) {
    return todayIso;
  }
  return `${monthKey}-01`;
}

export function getDayOfWeekFromIso(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAY_NAMES[dt.getUTCDay()] ?? '';
  const monthName = MONTH_NAMES[dt.getUTCMonth()] ?? '';
  return `${weekday}, ${monthName} ${d}, ${y}`;
}

function normalizeIsoDate(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

export function getDefaultMemberShiftCode(member: Pick<TeamMember, 'dutyShift' | 'shiftStartTime'>): '08:30 - 17:30' | '13:00 - 22:00' {
  const isEvening =
    member.dutyShift?.includes('13:00') ||
    member.shiftStartTime === '01:00 PM' ||
    member.shiftStartTime === '13:00';
  return isEvening ? '13:00 - 22:00' : '08:30 - 17:30';
}

export function isMemberWeekendOnDate(
  member: Pick<TeamMember, 'weekendDays'>,
  isoDate: string
): boolean {
  const dayOfWeek = getDayOfWeekFromIso(isoDate);
  const weekdayName = WEEKDAY_NAMES[dayOfWeek];
  const configuredWeekends =
    member.weekendDays && member.weekendDays.length > 0
      ? member.weekendDays
      : ['Friday', 'Saturday'];
  return configuredWeekends.includes(weekdayName);
}

function doesLeaveCoverDate(
  req: Pick<LeaveRequest, 'staffId' | 'staffName' | 'status' | 'startDate' | 'endDate'>,
  member: Pick<TeamMember, 'id' | 'name'>,
  isoDate: string
): boolean {
  const isActiveApproval =
    req.status === 'approved' ||
    req.status === 'recall_pending_sourcing_leadership' ||
    req.status === 'recall_pending_head_of_contracting';
  if (!isActiveApproval) return false;
  const sameMember =
    (member.id && req.staffId === member.id) ||
    (member.name && req.staffName === member.name);
  if (!sameMember) return false;

  const start = normalizeIsoDate(req.startDate);
  if (!start) return false;
  const end = normalizeIsoDate(req.endDate) ?? start;
  const effectiveEnd = end >= start ? end : start;
  return isoDate >= start && isoDate <= effectiveEnd;
}

export interface ResolvedDayShift {
  isoDate: string;
  shiftCode: ShiftDayCode;
  shortLabel: 'M' | 'E' | 'OFF' | 'HD' | 'LV';
  source: 'override' | 'approved_leave' | 'weekend' | 'default_shift';
  isWorkingShift: boolean;
  isWeekend: boolean;
}

export function resolveMemberDayShift(
  member: TeamMember,
  isoDate: string,
  leaveRequests: LeaveRequest[],
  monthlyShiftOverrides: MonthlyShiftOverrides
): ResolvedDayShift {
  const isWeekend = isMemberWeekendOnDate(member, isoDate);
  const explicitOverride = monthlyShiftOverrides[member.id]?.[isoDate];

  const toShortLabel = (code: ShiftDayCode): ResolvedDayShift['shortLabel'] => {
    if (code === '13:00 - 22:00') return 'E';
    if (code === 'Weekend Off') return 'OFF';
    if (code === 'Public Holiday Duty') return 'HD';
    if (code === 'On Leave') return 'LV';
    return 'M';
  };

  if (explicitOverride) {
    return {
      isoDate,
      shiftCode: explicitOverride,
      shortLabel: toShortLabel(explicitOverride),
      source: 'override',
      isWorkingShift:
        explicitOverride === '08:30 - 17:30' ||
        explicitOverride === '13:00 - 22:00' ||
        explicitOverride === 'Public Holiday Duty',
      isWeekend,
    };
  }

  const hasApprovedRequestLeave = (leaveRequests || []).some((req) =>
    doesLeaveCoverDate(req, member, isoDate)
  );
  const memberStart = normalizeIsoDate(member.leaveStartDate);
  const memberEnd = normalizeIsoDate(member.leaveEndDate) ?? memberStart;
  const hasDirectLeave =
    Boolean(member.leaveStatus && member.leaveStatus !== 'active_duty') &&
    Boolean(memberStart) &&
    isoDate >= (memberStart as string) &&
    isoDate <= ((memberEnd && memberEnd >= (memberStart as string)) ? memberEnd : (memberStart as string));

  if (hasApprovedRequestLeave || hasDirectLeave) {
    return {
      isoDate,
      shiftCode: 'On Leave',
      shortLabel: 'LV',
      source: 'approved_leave',
      isWorkingShift: false,
      isWeekend,
    };
  }

  if (isWeekend) {
    return {
      isoDate,
      shiftCode: 'Weekend Off',
      shortLabel: 'OFF',
      source: 'weekend',
      isWorkingShift: false,
      isWeekend: true,
    };
  }

  const defaultCode = getDefaultMemberShiftCode(member);
  return {
    isoDate,
    shiftCode: defaultCode,
    shortLabel: toShortLabel(defaultCode),
    source: 'default_shift',
    isWorkingShift: true,
    isWeekend: false,
  };
}

export interface MonthlyRosterStaffEntry {
  member: TeamMember;
  resolved: ResolvedDayShift;
}

export interface MonthlyShiftCalendarCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
  dayOfWeek: number;
  isWeekend: boolean;
  isToday: boolean;
  morningMembers: MonthlyRosterStaffEntry[];
  eveningMembers: MonthlyRosterStaffEntry[];
  holidayDutyMembers: MonthlyRosterStaffEntry[];
  offMembers: MonthlyRosterStaffEntry[];
  leaveMembers: MonthlyRosterStaffEntry[];
  morningCount: number;
  eveningCount: number;
  holidayDutyCount: number;
  offCount: number;
  leaveCount: number;
  activeDutyCount: number;
  overrideCount: number;
}

export interface StaffMonthlyShiftSummary {
  member: TeamMember;
  defaultShiftCode: '08:30 - 17:30' | '13:00 - 22:00';
  morningDays: number;
  eveningDays: number;
  holidayDutyDays: number;
  offDays: number;
  leaveDays: number;
  overrideDays: number;
  scheduledWorkDays: number;
  scheduledMonthlyHours: number;
  completedMonthlyHours: number;
  remainingMonthlyHours: number;
  percentComplete: number;
  isCompleted: boolean;
  dailyCells: ResolvedDayShift[];
}

export interface MonthlyShiftCalendarModel {
  year: number;
  monthZeroIndexed: number;
  monthKey: string;
  monthLabel: string;
  daysInMonth: number;
  workingDaysInMonth: number;
  standardMonthlyHours: number;
  cells: MonthlyShiftCalendarCell[];
  inMonthDays: MonthlyShiftCalendarCell[];
  staffSummaries: StaffMonthlyShiftSummary[];
  totals: {
    staffCount: number;
    morningPrimaryCount: number;
    eveningPrimaryCount: number;
    totalScheduledMonthlyHours: number;
    totalCompletedMonthlyHours: number;
    totalRemainingMonthlyHours: number;
    overallCompletionPercent: number;
    totalLeavePersonDays: number;
    totalOverrideCount: number;
  };
}

export interface BuildMonthlyShiftCalendarInput {
  members: TeamMember[];
  leaveRequests: LeaveRequest[];
  monthlyShiftOverrides: MonthlyShiftOverrides;
  attendanceRecords?: AttendanceRecord[];
  year: number;
  monthZeroIndexed: number;
  todayIso?: string;
}

export function buildMonthlyShiftCalendar({
  members,
  leaveRequests,
  monthlyShiftOverrides,
  attendanceRecords = [],
  year,
  monthZeroIndexed,
  todayIso = DEFAULT_TODAY_ISO,
}: BuildMonthlyShiftCalendarInput): MonthlyShiftCalendarModel {
  const normalizedDate = new Date(year, monthZeroIndexed, 1);
  const normYear = normalizedDate.getFullYear();
  const normMonth = normalizedDate.getMonth();
  const monthKey = `${normYear}-${String(normMonth + 1).padStart(2, '0')}`;
  const monthLabel = `${MONTH_NAMES[normMonth]} ${normYear}`;
  const daysInMonth = new Date(normYear, normMonth + 1, 0).getDate();

  const rawGrid = buildCalendarMonthGrid(normYear, normMonth);
  const safeMembers = members || [];
  const safeLeaves = leaveRequests || [];
  const safeOverrides = monthlyShiftOverrides || {};
  const todayMonthKey = todayIso.slice(0, 7);

  // Map resolved shifts by (memberId, isoDate) across the 42-cell grid
  const memberDailyInMonthMap = new Map<string, ResolvedDayShift[]>();
  safeMembers.forEach((m) => memberDailyInMonthMap.set(m.id, []));

  let workingDaysInMonth = 0;

  const cells: MonthlyShiftCalendarCell[] = rawGrid.map((cell) => {
    const dayOfWeek = getDayOfWeekFromIso(cell.isoDate);
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
    if (cell.inCurrentMonth && !isWeekend) {
      workingDaysInMonth += 1;
    }

    const morningMembers: MonthlyRosterStaffEntry[] = [];
    const eveningMembers: MonthlyRosterStaffEntry[] = [];
    const holidayDutyMembers: MonthlyRosterStaffEntry[] = [];
    const offMembers: MonthlyRosterStaffEntry[] = [];
    const leaveMembers: MonthlyRosterStaffEntry[] = [];
    let overrideCount = 0;

    for (const member of safeMembers) {
      const resolved = resolveMemberDayShift(member, cell.isoDate, safeLeaves, safeOverrides);
      if (cell.inCurrentMonth) {
        memberDailyInMonthMap.get(member.id)?.push(resolved);
      }
      if (resolved.source === 'override') {
        overrideCount += 1;
      }

      const entry: MonthlyRosterStaffEntry = { member, resolved };
      if (resolved.shiftCode === '08:30 - 17:30') {
        morningMembers.push(entry);
      } else if (resolved.shiftCode === '13:00 - 22:00') {
        eveningMembers.push(entry);
      } else if (resolved.shiftCode === 'Public Holiday Duty') {
        holidayDutyMembers.push(entry);
      } else if (resolved.shiftCode === 'On Leave') {
        leaveMembers.push(entry);
      } else {
        offMembers.push(entry);
      }
    }

    return {
      isoDate: cell.isoDate,
      day: cell.day,
      inCurrentMonth: cell.inCurrentMonth,
      dayOfWeek,
      isWeekend,
      isToday: cell.isoDate === todayIso,
      morningMembers,
      eveningMembers,
      holidayDutyMembers,
      offMembers,
      leaveMembers,
      morningCount: morningMembers.length,
      eveningCount: eveningMembers.length,
      holidayDutyCount: holidayDutyMembers.length,
      offCount: offMembers.length,
      leaveCount: leaveMembers.length,
      activeDutyCount: morningMembers.length + eveningMembers.length + holidayDutyMembers.length,
      overrideCount,
    };
  });

  const inMonthDays = cells.filter((c) => c.inCurrentMonth);
  const standardMonthlyHours = workingDaysInMonth * 8;

  let totalScheduledMonthlyHours = 0;
  let totalCompletedMonthlyHours = 0;
  let totalRemainingMonthlyHours = 0;
  let totalLeavePersonDays = 0;
  let totalOverrideCount = 0;

  const staffSummaries: StaffMonthlyShiftSummary[] = safeMembers.map((member) => {
    const dailyCells = memberDailyInMonthMap.get(member.id) || [];
    let morningDays = 0;
    let eveningDays = 0;
    let holidayDutyDays = 0;
    let offDays = 0;
    let leaveDays = 0;
    let overrideDays = 0;
    let elapsedWorkingDaysBeforeToday = 0;
    let isWorkingToday = false;

    for (const day of dailyCells) {
      if (day.source === 'override') overrideDays += 1;
      if (day.shiftCode === '08:30 - 17:30') morningDays += 1;
      else if (day.shiftCode === '13:00 - 22:00') eveningDays += 1;
      else if (day.shiftCode === 'Public Holiday Duty') holidayDutyDays += 1;
      else if (day.shiftCode === 'On Leave') leaveDays += 1;
      else offDays += 1;

      if (day.isWorkingShift) {
        if (monthKey < todayMonthKey) {
          elapsedWorkingDaysBeforeToday += 1;
        } else if (monthKey === todayMonthKey) {
          if (day.isoDate < todayIso) {
            elapsedWorkingDaysBeforeToday += 1;
          } else if (day.isoDate === todayIso) {
            isWorkingToday = true;
          }
        }
      }
    }

    const scheduledWorkDays = morningDays + eveningDays + holidayDutyDays;
    const scheduledMonthlyHours = scheduledWorkDays * 8;

    const hasAttendanceInMonth = (attendanceRecords || []).some(
      (rec) =>
        (rec.memberId === member.id || rec.memberName === member.name) &&
        rec.status !== 'mobile_blocked' &&
        rec.date?.startsWith(monthKey)
    );

    let completedMonthlyHours = elapsedWorkingDaysBeforeToday * 8;
    if (monthKey === todayMonthKey && isWorkingToday && hasAttendanceInMonth) {
      completedMonthlyHours += 8;
    }
    completedMonthlyHours = Math.min(scheduledMonthlyHours, completedMonthlyHours);
    const remainingMonthlyHours = Math.max(0, scheduledMonthlyHours - completedMonthlyHours);
    const percentComplete =
      scheduledMonthlyHours > 0
        ? Math.round((completedMonthlyHours / scheduledMonthlyHours) * 100)
        : 100;

    totalScheduledMonthlyHours += scheduledMonthlyHours;
    totalCompletedMonthlyHours += completedMonthlyHours;
    totalRemainingMonthlyHours += remainingMonthlyHours;
    totalLeavePersonDays += leaveDays;
    totalOverrideCount += overrideDays;

    return {
      member,
      defaultShiftCode: getDefaultMemberShiftCode(member),
      morningDays,
      eveningDays,
      holidayDutyDays,
      offDays,
      leaveDays,
      overrideDays,
      scheduledWorkDays,
      scheduledMonthlyHours,
      completedMonthlyHours,
      remainingMonthlyHours,
      percentComplete,
      isCompleted: remainingMonthlyHours === 0,
      dailyCells,
    };
  });

  const morningPrimaryCount = safeMembers.filter(
    (m) => getDefaultMemberShiftCode(m) === '08:30 - 17:30'
  ).length;
  const eveningPrimaryCount = safeMembers.length - morningPrimaryCount;
  const overallCompletionPercent =
    totalScheduledMonthlyHours > 0
      ? Math.round((totalCompletedMonthlyHours / totalScheduledMonthlyHours) * 100)
      : 100;

  return {
    year: normYear,
    monthZeroIndexed: normMonth,
    monthKey,
    monthLabel,
    daysInMonth,
    workingDaysInMonth,
    standardMonthlyHours,
    cells,
    inMonthDays,
    staffSummaries,
    totals: {
      staffCount: safeMembers.length,
      morningPrimaryCount,
      eveningPrimaryCount,
      totalScheduledMonthlyHours,
      totalCompletedMonthlyHours,
      totalRemainingMonthlyHours,
      overallCompletionPercent,
      totalLeavePersonDays,
      totalOverrideCount,
    },
  };
}

export type MonthlyPlanPattern = 'morning' | 'evening' | 'rotational';

/**
 * Generates per-date shift assignments for every day in a target month
 * supporting Morning, Evening, or Rotational (Weeks 1/3/5 Morning, Weeks 2/4 Evening),
 * optionally scoped to specific week numbers (1..5).
 */
export function buildMonthlyShiftPlanDateMap(
  monthLabel: string,
  pattern: MonthlyPlanPattern,
  targetWeeks: number[] = [1, 2, 3, 4, 5]
): {
  monthKey: string;
  dateShifts: Record<string, ShiftDayCode>;
  defaultShiftStart: string;
  defaultShiftName: '08:30 - 17:30' | '13:00 - 22:00';
} {
  const { year, monthZeroIndexed, monthKey } = parseMonthLabel(monthLabel);
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const effectiveWeeks = targetWeeks.includes(4) && !targetWeeks.includes(5)
    ? [...targetWeeks, 5]
    : targetWeeks;

  const dateShifts: Record<string, ShiftDayCode> = {};

  for (let d = 1; d <= daysInMonth; d++) {
    const isoDate = `${monthKey}-${String(d).padStart(2, '0')}`;
    const dayOfWeek = getDayOfWeekFromIso(isoDate);
    const weekNumber = Math.ceil(d / 7); // 1..5

    if (dayOfWeek === 5 || dayOfWeek === 6) {
      dateShifts[isoDate] = 'Weekend Off';
      continue;
    }

    if (!effectiveWeeks.includes(weekNumber)) {
      continue;
    }

    if (pattern === 'evening') {
      dateShifts[isoDate] = '13:00 - 22:00';
    } else if (pattern === 'rotational') {
      const isEvenWeek = weekNumber === 2 || weekNumber === 4;
      dateShifts[isoDate] = isEvenWeek ? '13:00 - 22:00' : '08:30 - 17:30';
    } else {
      dateShifts[isoDate] = '08:30 - 17:30';
    }
  }

  const isPrimaryEvening = pattern === 'evening';
  return {
    monthKey,
    dateShifts,
    defaultShiftStart: isPrimaryEvening ? '01:00 PM' : '08:30 AM',
    defaultShiftName: isPrimaryEvening ? '13:00 - 22:00' : '08:30 - 17:30',
  };
}

export interface SelectedDayRosterSummary {
  morningMembers: MonthlyRosterStaffEntry[];
  eveningMembers: MonthlyRosterStaffEntry[];
  holidayDutyMembers: MonthlyRosterStaffEntry[];
  leaveMembers: MonthlyRosterStaffEntry[];
  offMembers: MonthlyRosterStaffEntry[];
  allEntries: MonthlyRosterStaffEntry[];
  morningCount: number;
  eveningCount: number;
  holidayDutyCount: number;
  leaveCount: number;
  offCount: number;
  activeDutyCount: number;
  totalCount: number;
}

/**
 * Selected Day Roster tracks shift-scheduled operational specialists
 * (excludes Head of Contracting, Market Managers, and Sourcing Supervision).
 */
export function isEligibleForSelectedDayRoster(
  member: Pick<TeamMember, 'role'>
): boolean {
  const role = String(member.role || '');
  return (
    role !== 'head_of_contracting' &&
    role !== 'contracting' &&
    role !== 'sourcing_leadership' &&
    !role.includes('market_manager')
  );
}

export function buildSelectedDayRosterSummary(
  cell: MonthlyShiftCalendarCell | undefined,
  includeAllMembers: boolean = false
): SelectedDayRosterSummary {
  if (!cell) {
    return {
      morningMembers: [],
      eveningMembers: [],
      holidayDutyMembers: [],
      leaveMembers: [],
      offMembers: [],
      allEntries: [],
      morningCount: 0,
      eveningCount: 0,
      holidayDutyCount: 0,
      leaveCount: 0,
      offCount: 0,
      activeDutyCount: 0,
      totalCount: 0,
    };
  }

  const filterEntry = (e: MonthlyRosterStaffEntry) =>
    includeAllMembers || isEligibleForSelectedDayRoster(e.member);

  const morningMembers = cell.morningMembers.filter(filterEntry);
  const eveningMembers = cell.eveningMembers.filter(filterEntry);
  const holidayDutyMembers = cell.holidayDutyMembers.filter(filterEntry);
  const leaveMembers = cell.leaveMembers.filter(filterEntry);
  const offMembers = cell.offMembers.filter(filterEntry);
  const allEntries = [
    ...morningMembers,
    ...eveningMembers,
    ...holidayDutyMembers,
    ...leaveMembers,
    ...offMembers,
  ];

  return {
    morningMembers,
    eveningMembers,
    holidayDutyMembers,
    leaveMembers,
    offMembers,
    allEntries,
    morningCount: morningMembers.length,
    eveningCount: eveningMembers.length,
    holidayDutyCount: holidayDutyMembers.length,
    leaveCount: leaveMembers.length,
    offCount: offMembers.length,
    activeDutyCount:
      morningMembers.length + eveningMembers.length + holidayDutyMembers.length,
    totalCount: allEntries.length,
  };
}

