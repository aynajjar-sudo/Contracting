import type { OnMailHourlyAssignment, TeamRole } from '../types/crm';

export interface ShiftBounds {
  startMinutes: number;
  endMinutes: number;
  startTime: string;
  endTime: string;
  normalizedWindow: string;
}

export function timeStringToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes >= 60
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Parses a shift string such as "08:30 - 17:30" or "13:00 - 22:00 (Evening)".
 * Defaults to standard sourcing shift "08:30 - 17:30".
 */
export function parseShiftWindow(shiftWindow?: string): ShiftBounds {
  const match = /(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/.exec(shiftWindow || '');
  if (match) {
    const startMin = timeStringToMinutes(match[1]);
    const endMin = timeStringToMinutes(match[2]);
    if (startMin !== null && endMin !== null && endMin > startMin) {
      const startTime = minutesToTimeString(startMin);
      const endTime = minutesToTimeString(endMin);
      return {
        startMinutes: startMin,
        endMinutes: endMin,
        startTime,
        endTime,
        normalizedWindow: `${startTime} - ${endTime}`,
      };
    }
  }
  return {
    startMinutes: 8 * 60 + 30,
    endMinutes: 17 * 60 + 30,
    startTime: '08:30',
    endTime: '17:30',
    normalizedWindow: '08:30 - 17:30',
  };
}

/**
 * Generates selectable time boundaries strictly within the specialist's shift.
 * Defaults to 30-minute increments so supervisors can schedule whole shift-aligned
 * hours (08:30-10:30) or top-of-hour windows (09:00-12:00).
 */
export function getShiftTimeOptions(shiftWindow?: string, stepMinutes = 30): string[] {
  const bounds = parseShiftWindow(shiftWindow);
  const step = Math.max(15, stepMinutes);
  const options: string[] = [];
  for (let m = bounds.startMinutes; m <= bounds.endMinutes; m += step) {
    options.push(minutesToTimeString(m));
  }
  if (options[options.length - 1] !== bounds.endTime) {
    options.push(bounds.endTime);
  }
  return options;
}

/**
 * Returns default 2-hour On Mail window at the start of the specialist's shift.
 */
export function getDefaultHourlyWindowForShift(shiftWindow?: string): {
  startTime: string;
  endTime: string;
} {
  const bounds = parseShiftWindow(shiftWindow);
  const defaultEnd = Math.min(bounds.endMinutes, bounds.startMinutes + 120);
  return {
    startTime: bounds.startTime,
    endTime: minutesToTimeString(defaultEnd),
  };
}

export function formatSlotDuration(startTime: string, endTime: string): string {
  const startMin = timeStringToMinutes(startTime);
  const endMin = timeStringToMinutes(endTime);
  if (startMin === null || endMin === null || endMin <= startMin) return '0h';
  const diffMinutes = endMin - startMin;
  const hours = diffMinutes / 60;
  if (Number.isInteger(hours)) {
    return `${hours}h`;
  }
  return `${Number(hours.toFixed(1))}h`;
}

/**
 * Validates that [startTime, endTime] lies strictly within the specialist's shift
 * and has positive duration.
 */
export function validateOnMailHourlySlot(
  shiftWindow: string | undefined,
  startTime: string,
  endTime: string
): { valid: boolean; reason?: string; durationHours: number } {
  const bounds = parseShiftWindow(shiftWindow);
  const startMin = timeStringToMinutes(startTime);
  const endMin = timeStringToMinutes(endTime);

  if (startMin === null || endMin === null) {
    return { valid: false, reason: 'Please select valid start and end hours.', durationHours: 0 };
  }
  if (endMin <= startMin) {
    return { valid: false, reason: 'End hour must be after start hour.', durationHours: 0 };
  }
  if (startMin < bounds.startMinutes || endMin > bounds.endMinutes) {
    return {
      valid: false,
      reason: `Selected hours (${startTime} - ${endTime}) must fall inside the specialist's shift (${bounds.normalizedWindow}).`,
      durationHours: 0,
    };
  }
  return {
    valid: true,
    durationHours: Number(((endMin - startMin) / 60).toFixed(2)),
  };
}

export interface NewHourlyOnMailInput {
  id?: string;
  agentId: string;
  agentName: string;
  agentRole: TeamRole;
  shiftWindow: string;
  startTime: string;
  endTime: string;
  assignedBy: string;
  assignedAt?: string;
}

/**
 * Inserts a new hourly On Mail duty assignment into the timeline while trimming
 * any conflicting/overlapping slices from previously assigned intervals.
 * Preserves non-overlapping hour assignments for other specialists and merges
 * adjacent intervals owned by the same specialist.
 */
export function upsertHourlyOnMailAssignment(
  existing: OnMailHourlyAssignment[],
  nextSlot: NewHourlyOnMailInput
): OnMailHourlyAssignment[] {
  const nextStart = timeStringToMinutes(nextSlot.startTime);
  const nextEnd = timeStringToMinutes(nextSlot.endTime);
  if (nextStart === null || nextEnd === null || nextEnd <= nextStart) {
    return existing;
  }

  const nextList: OnMailHourlyAssignment[] = [];

  for (const slot of existing) {
    const slotStart = timeStringToMinutes(slot.startTime);
    const slotEnd = timeStringToMinutes(slot.endTime);
    if (slotStart === null || slotEnd === null || slotEnd <= slotStart) continue;

    // No overlap
    if (slotEnd <= nextStart || slotStart >= nextEnd) {
      nextList.push(slot);
      continue;
    }

    // Left remainder before nextStart
    if (slotStart < nextStart) {
      nextList.push({
        ...slot,
        id: `${slot.id}-pre`,
        endTime: minutesToTimeString(nextStart),
      });
    }

    // Right remainder after nextEnd
    if (slotEnd > nextEnd) {
      nextList.push({
        ...slot,
        id: `${slot.id}-post`,
        startTime: minutesToTimeString(nextEnd),
      });
    }
  }

  const inserted: OnMailHourlyAssignment = {
    id: nextSlot.id || `onmail-${nextSlot.agentId}-${nextSlot.startTime.replace(':', '')}-${nextSlot.endTime.replace(':', '')}`,
    agentId: nextSlot.agentId,
    agentName: nextSlot.agentName,
    agentRole: nextSlot.agentRole,
    shiftWindow: nextSlot.shiftWindow,
    startTime: minutesToTimeString(nextStart),
    endTime: minutesToTimeString(nextEnd),
    assignedBy: nextSlot.assignedBy,
    assignedAt: nextSlot.assignedAt || new Date().toISOString(),
  };

  nextList.push(inserted);

  nextList.sort((a, b) => {
    const aStart = timeStringToMinutes(a.startTime) ?? 0;
    const bStart = timeStringToMinutes(b.startTime) ?? 0;
    if (aStart !== bStart) return aStart - bStart;
    return a.agentName.localeCompare(b.agentName);
  });

  // Merge contiguous intervals for the exact same specialist
  const merged: OnMailHourlyAssignment[] = [];
  for (const item of nextList) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.agentId === item.agentId &&
      prev.endTime === item.startTime
    ) {
      prev.endTime = item.endTime;
      prev.assignedBy = item.assignedBy;
      prev.assignedAt = item.assignedAt;
    } else {
      merged.push({ ...item });
    }
  }

  return merged;
}

export function getAgentOnMailSlots(
  assignments: OnMailHourlyAssignment[] | undefined,
  agentId: string
): OnMailHourlyAssignment[] {
  if (!assignments || !agentId) return [];
  return assignments.filter((slot) => slot.agentId === agentId);
}

export function formatAgentOnMailWindows(
  assignments: OnMailHourlyAssignment[] | undefined,
  agentId: string
): string {
  const slots = getAgentOnMailSlots(assignments, agentId);
  if (slots.length === 0) return '';
  return slots.map((s) => `${s.startTime} - ${s.endTime}`).join(', ');
}
