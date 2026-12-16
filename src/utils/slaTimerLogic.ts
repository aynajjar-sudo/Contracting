/**
 * Real-Time Ticket SLA Timer & Visual Alerting Logic
 * 
 * Rules:
 * - Green (< 80%): Normal active progress, comfortably within SLA limit.
 * - Yellow (>= 80% and < 100%): Warning alert - Ticket is approaching the assigned SLA limit.
 * - Red (>= 100%): Critical alert - Ticket has breached the SLA limit.
 * 
 * Scaled against the official 30-minute to 9-hour SLA progression:
 * 1 point  -> <= 30 mins (0.5 hr)
 * 2 points -> <= 1 hr (60 mins)
 * 3 points -> <= 2 hrs (120 mins)
 * 4 points -> <= 3 hrs (180 mins)
 * 5 points -> <= 4 hrs (240 mins)
 * 6 points -> <= 5 hrs (300 mins)
 * 7 points -> <= 6 hrs (360 mins)
 * 8 points -> <= 7 hrs (420 mins)
 * 9 points -> <= 8 hrs (480 mins)
 * 10 points -> <= 9 hrs (540 mins)
 */

import type {
  ContractPromotionItem,
  PipelineStage,
  TicketSlaPauseReason,
  TicketSlaTimerState,
} from '../types/crm.ts';
import { calculateExpectedTurnaroundHours, normalizeDifficulty } from './crmLogic.ts';

export type SlaAlertStatus = 'normal' | 'warning' | 'breached';

/**
 * Staff Duty Break Time Quota:
 * Sourcing team members can pause the timer during break time unlimited times,
 * but the total cumulative paused time must not exceed 1 hour (3600 seconds) within their duty.
 */
export const MAX_DUTY_BREAK_SECONDS = 3600; // 1 hour = 60 minutes = 3600 seconds

export interface BreakPauseState {
  isPaused: boolean;
  totalBreakSeconds: number;
  remainingBreakSeconds: number;
  pauseCount: number;
  isQuotaExhausted: boolean;
  lastPausedAt?: number;
}

/**
 * Computes remaining break quota and exhaustion status
 */
export function computeBreakQuota(totalBreakSeconds: number, isCurrentlyPaused: boolean = false, pauseCount: number = 0): BreakPauseState {
  const safeBreakSec = Math.max(0, Math.floor(totalBreakSeconds));
  const remainingBreakSeconds = Math.max(0, MAX_DUTY_BREAK_SECONDS - safeBreakSec);
  const isQuotaExhausted = remainingBreakSeconds <= 0;

  return {
    isPaused: isCurrentlyPaused && !isQuotaExhausted,
    totalBreakSeconds: Math.min(MAX_DUTY_BREAK_SECONDS, safeBreakSec),
    remainingBreakSeconds,
    pauseCount,
    isQuotaExhausted
  };
}

export interface SlaTimerTheme {
  bgCard: string;
  bgTimer: string;
  borderTimer: string;
  textTimer: string;
  badgeClass: string;
  barColor: string;
  ringClass: string;
  glowClass: string;
  pulse: boolean;
}

export interface SlaTimerDetails {
  elapsedSeconds: number;
  elapsedMinutes: number;
  slaLimitMinutes: number;
  slaLimitHours: number;
  percentage: number;
  status: SlaAlertStatus;
  remainingSeconds: number;
  overdueSeconds: number;
  formattedElapsed: string;
  formattedRemaining: string;
  formattedCountdown: string;
  remainingBarPercent: number;
  statusLabel: string;
  theme: SlaTimerTheme;
  breakState?: BreakPauseState;
}

/**
 * Returns true when a contract/promotion is currently inside an active Sourcing processing stage
 */
export function isTicketInSourcingProcessing(stage: PipelineStage): boolean {
  return (
    stage === 'assigned_to_sourcing' ||
    stage === 'sourcing_data_entry' ||
    stage === 'assigned_to_qc' ||
    stage === 'sourcing_qc' ||
    stage === 'revision_needed' ||
    stage === 'missing_points'
  );
}

/**
 * Returns total allowed SLA in minutes for a ticket based on difficulty (1-10) or explicit expectedTurnaroundHours
 */
export function getTicketSlaLimitMinutes(difficultyScore?: number, expectedTurnaroundHours?: number): number {
  if (expectedTurnaroundHours && expectedTurnaroundHours > 0) {
    return Math.round(expectedTurnaroundHours * 60);
  }
  const diff = normalizeDifficulty(difficultyScore || 5);
  const hours = calculateExpectedTurnaroundHours(diff);
  return Math.round(hours * 60);
}

/**
 * Formats seconds into human readable HH:MM:SS or MM:SS
 */
export function formatDurationHMS(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const seconds = safeSec % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');

  if (hours > 0) {
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Formats seconds into fixed digital HH:MM:SS clock for compact row countdown timers
 */
export function formatCountdownClock(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const seconds = safeSec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Calculates live SLA progress percentage, alert status, and visual styling theme
 */
export function calculateSlaProgress(elapsedSeconds: number, slaLimitMinutes: number): SlaTimerDetails {
  const safeElapsedSec = Math.max(0, Math.floor(elapsedSeconds));
  const safeLimitMin = Math.max(1, slaLimitMinutes);
  const totalLimitSec = safeLimitMin * 60;

  const percentage = Math.min(250, (safeElapsedSec / totalLimitSec) * 100);
  const roundedPct = Math.round(percentage * 10) / 10;

  let status: SlaAlertStatus = 'normal';
  if (percentage >= 100) {
    status = 'breached';
  } else if (percentage >= 80) {
    status = 'warning';
  }

  const remainingSeconds = Math.max(0, totalLimitSec - safeElapsedSec);
  const overdueSeconds = Math.max(0, safeElapsedSec - totalLimitSec);
  const remainingBarPercent = Math.max(
    0,
    Math.min(100, Math.round((remainingSeconds / totalLimitSec) * 1000) / 10)
  );

  // Formatting strings
  const formattedElapsed = formatDurationHMS(safeElapsedSec);
  const formattedCountdown =
    status === 'breached'
      ? `+${formatCountdownClock(overdueSeconds)}`
      : formatCountdownClock(remainingSeconds);
  let formattedRemaining: string;
  let statusLabel: string;

  if (status === 'breached') {
    formattedRemaining = `+${formatDurationHMS(overdueSeconds)} Overdue`;
    statusLabel = 'SLA Breached (100%+)';
  } else if (status === 'warning') {
    formattedRemaining = `${formatDurationHMS(remainingSeconds)} Left`;
    statusLabel = 'Approaching Limit (≥80%)';
  } else {
    formattedRemaining = `${formatDurationHMS(remainingSeconds)} Left`;
    statusLabel = 'On Track (<80%)';
  }

  // Visual Themes:
  // Normal (< 80%): Emerald / Green
  // Warning (80% - 99.9%): Amber / Yellow
  // Breached (>= 100%): Red / Rose
  const theme: SlaTimerTheme = status === 'breached' ? {
    bgCard: 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-600/70',
    bgTimer: 'bg-rose-500 text-white shadow-sm',
    borderTimer: 'border-rose-500 ring-2 ring-rose-500/40',
    textTimer: 'text-white',
    badgeClass: 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40 font-bold',
    barColor: 'bg-rose-500',
    ringClass: 'ring-rose-500/50',
    glowClass: 'shadow-[0_0_15px_rgba(239,68,68,0.3)]',
    pulse: true
  } : status === 'warning' ? {
    bgCard: 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/70',
    bgTimer: 'bg-amber-500 text-slate-950 shadow-sm font-bold',
    borderTimer: 'border-amber-400 ring-2 ring-amber-400/40',
    textTimer: 'text-slate-950',
    badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40 font-bold',
    barColor: 'bg-amber-400',
    ringClass: 'ring-amber-400/50',
    glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.3)]',
    pulse: true
  } : {
    bgCard: 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-600/40',
    bgTimer: 'bg-emerald-600 text-white shadow-xs',
    borderTimer: 'border-emerald-500 ring-1 ring-emerald-500/30',
    textTimer: 'text-white',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40 font-bold',
    barColor: 'bg-emerald-500',
    ringClass: 'ring-emerald-500/30',
    glowClass: '',
    pulse: false
  };

  return {
    elapsedSeconds: safeElapsedSec,
    elapsedMinutes: Math.round((safeElapsedSec / 60) * 10) / 10,
    slaLimitMinutes: safeLimitMin,
    slaLimitHours: Math.round((safeLimitMin / 60) * 10) / 10,
    percentage: roundedPct,
    status,
    remainingSeconds,
    overdueSeconds,
    formattedElapsed,
    formattedRemaining,
    formattedCountdown,
    remainingBarPercent,
    statusLabel,
    theme
  };
}

/**
 * Calculates deterministic or simulated active duration for a contract item
 */
export function getInitialActiveTicketSeconds(
  ticket: ContractPromotionItem,
  simulatedOffsetSeconds: number = 0
): number {
  // If ticket is already finalized, use actualTurnaroundHours
  if (ticket.actualTurnaroundHours && ticket.actualTurnaroundHours > 0) {
    return Math.round(ticket.actualTurnaroundHours * 3600);
  }

  // If a simulated offset is explicitly provided, apply it
  if (simulatedOffsetSeconds > 0) {
    return simulatedOffsetSeconds;
  }

  // Estimate reasonable active duration for demonstration in queues:
  // E.g., for tickets in queue, derive an active realistic duration:
  // If diff is 5 (4h SLA), default ~2h 45m (68%), or 3h 20m (83% warning) for item-101
  if (ticket.id === 'item-101') {
    // Grand Hotel Tremezzo - Autumn Harvest (Difficulty 45/5 = ~4.0h SLA = 240 mins)
    // Put at 200 mins (83.3% - Warning Yellow state!)
    return 200 * 60;
  }
  if (ticket.id === 'item-102') {
    // Winter Tokyo Sakura Early Bird (Difficulty ~5 = 4.0h SLA = 240 mins)
    // Put at 120 mins (50.0% - Normal Green state)
    return 120 * 60;
  }

  // Default to 45 mins active work
  return 45 * 60;
}

/**
 * Initializes a per-ticket SLA state in 'awaiting_open' mode when Supervision distributes a ticket.
 * The SLA clock stays at 00m 00s and does NOT count until the assigned specialist opens this specific ticket.
 */
export function createAwaitingOpenSlaState(
  stage: PipelineStage,
  nowIso: string = new Date().toISOString()
): TicketSlaTimerState {
  return {
    status: 'awaiting_open',
    distributedAt: nowIso,
    accumulatedSeconds: 0,
    activeStage: stage,
  };
}

/**
 * Returns true when a distributed sourcing ticket is still waiting to be opened by its assigned specialist.
 */
export function isTicketSlaAwaitingOpen(
  ticket: Pick<ContractPromotionItem, 'stage' | 'slaTimer'>
): boolean {
  if (!isTicketInSourcingProcessing(ticket.stage)) return false;
  return ticket.slaTimer?.status === 'awaiting_open';
}

/**
 * Returns true when Sourcing Supervision rejected returning the ticket to MM
 * and the ticket is waiting at the returned-point time until the specialist opens it again.
 */
export function isTicketSlaAwaitingReopen(
  ticket: Pick<ContractPromotionItem, 'stage' | 'slaTimer'>
): boolean {
  if (!isTicketInSourcingProcessing(ticket.stage)) return false;
  return ticket.slaTimer?.status === 'awaiting_reopen';
}

/**
 * Returns true when the SLA timer is currently paused (staff break or pending supervision return review).
 */
export function isTicketSlaPaused(
  ticket: Pick<ContractPromotionItem, 'stage' | 'slaTimer' | 'breakTimeState'>
): boolean {
  if (!isTicketInSourcingProcessing(ticket.stage)) return false;
  return ticket.slaTimer?.status === 'paused' || Boolean(ticket.breakTimeState?.isPaused);
}

/**
 * Returns true when the SLA timer was cancelled/reset after Supervision approved returning to MM.
 */
export function isTicketSlaCancelled(
  ticket: Pick<ContractPromotionItem, 'slaTimer'>
): boolean {
  return ticket.slaTimer?.status === 'cancelled';
}

/**
 * Returns true if the ticket has an active return-to-MM inquiry still waiting on
 * Supervision approval, Market Manager clarification, or Supervision reassignment.
 */
export function hasBlockingReturnInquiry(
  ticket: Pick<ContractPromotionItem, 'inquiries'>
): boolean {
  return (ticket.inquiries || []).some(
    (inq) =>
      inq.status === 'pending_supervision_approval' ||
      inq.status === 'pending_mm_response' ||
      inq.status === 'pending_supervision_reassign'
  );
}

/**
 * Starts (or resumes from awaiting_reopen) real-time SLA counting for THIS specific ticket
 * only when the assigned specialist opens it.
 */
export function startTicketSlaTimer(
  ticket: ContractPromotionItem,
  openerName: string,
  nowIso: string = new Date().toISOString()
): TicketSlaTimerState {
  const current = ticket.slaTimer;

  // Never start or resume while a return-to-MM inquiry is awaiting Supervision / MM / Reassignment
  if (hasBlockingReturnInquiry(ticket)) {
    return current || pauseTicketSlaTimer(ticket, new Date(nowIso).getTime(), 'return_to_mm');
  }

  if (current?.status === 'cancelled') {
    return current;
  }

  // Explicitly paused on staff break or return gate stays paused until resumed explicitly
  if (
    current?.status === 'paused' &&
    (!current.activeStage || current.activeStage === ticket.stage)
  ) {
    return current;
  }

  // Idempotent if already actively ticking on this stage
  if (
    current?.status === 'active' &&
    (!current.activeStage || current.activeStage === ticket.stage)
  ) {
    return current;
  }

  // Resuming after Supervision rejected return-to-MM: continue from returned-point accumulatedSeconds
  if (current?.status === 'awaiting_reopen') {
    return {
      status: 'active',
      distributedAt: current.distributedAt || ticket.assignedToSourcingDate || nowIso,
      openedAt: current.openedAt || nowIso,
      openedBy: openerName || current.openedBy,
      lastResumedAt: nowIso,
      accumulatedSeconds: Math.max(0, Math.floor(current.accumulatedSeconds || 0)),
      activeStage: current.activeStage || ticket.stage,
    };
  }

  if (current?.status === 'completed' && current.activeStage === ticket.stage) {
    return current;
  }

  return {
    status: 'active',
    distributedAt: current?.distributedAt || ticket.assignedToSourcingDate || nowIso,
    openedAt: nowIso,
    openedBy: openerName,
    lastResumedAt: nowIso,
    accumulatedSeconds: 0,
    activeStage: ticket.stage,
  };
}

/**
 * Snapshots elapsed SLA time and pauses this ticket's timer (e.g. during staff break or return-to-MM review).
 */
export function pauseTicketSlaTimer(
  ticket: ContractPromotionItem,
  nowMs: number = Date.now(),
  reason: TicketSlaPauseReason = 'staff_break'
): TicketSlaTimerState {
  const current = ticket.slaTimer;
  if (current?.status === 'cancelled' || current?.status === 'completed') {
    return current;
  }
  const currentElapsed = computeTicketSlaElapsedSeconds(ticket, nowMs);
  return {
    status: 'paused',
    distributedAt: current?.distributedAt,
    openedAt: current?.openedAt,
    openedBy: current?.openedBy,
    pausedAt: new Date(nowMs).toISOString(),
    accumulatedSeconds: currentElapsed,
    activeStage: current?.activeStage || ticket.stage,
    pauseReason: reason,
  };
}

/**
 * Cancels & resets this ticket's SLA timer when Sourcing Supervision approves returning it to MM.
 * When the ticket returns after MM clarification, supervisionReassignReturnedTicket sets it to
 * awaiting_open (00:00:00) so counting restarts from the beginning on specialist open.
 */
export function cancelTicketSlaTimer(
  ticket: ContractPromotionItem,
  nowIso: string = new Date().toISOString()
): TicketSlaTimerState {
  return {
    status: 'cancelled',
    distributedAt: ticket.slaTimer?.distributedAt,
    cancelledAt: nowIso,
    accumulatedSeconds: 0,
    activeStage: ticket.stage,
    pauseReason: 'returned_to_mm_approved',
  };
}

/**
 * Preserves exact returned-point elapsed seconds when Sourcing Supervision rejects returning to MM
 * and sends the ticket back to the sourcing team member.
 * Counting stays paused in 'awaiting_reopen' until the specialist opens THIS ticket again.
 */
export function prepareTicketSlaAwaitingReopen(
  ticket: ContractPromotionItem,
  nowIso: string = new Date().toISOString()
): TicketSlaTimerState {
  const current = ticket.slaTimer;
  const nowMs = new Date(nowIso).getTime();
  const preservedSeconds = computeTicketSlaElapsedSeconds(
    ticket,
    isNaN(nowMs) ? Date.now() : nowMs
  );

  return {
    status: 'awaiting_reopen',
    distributedAt: current?.distributedAt,
    openedAt: current?.openedAt,
    openedBy: current?.openedBy,
    pausedAt: current?.pausedAt || nowIso,
    accumulatedSeconds: Math.max(0, Math.floor(preservedSeconds)),
    activeStage: current?.activeStage || ticket.stage,
    pauseReason: 'supervision_rejected_return',
  };
}

/**
 * Resumes this ticket's SLA timer from its saved accumulatedSeconds (e.g. ending a staff break).
 */
export function resumeTicketSlaTimer(
  ticket: ContractPromotionItem,
  nowIso: string = new Date().toISOString()
): TicketSlaTimerState {
  const current = ticket.slaTimer;
  return {
    status: 'active',
    distributedAt: current?.distributedAt,
    openedAt: current?.openedAt || nowIso,
    openedBy: current?.openedBy,
    lastResumedAt: nowIso,
    accumulatedSeconds: Math.max(0, Math.floor(current?.accumulatedSeconds || 0)),
    activeStage: current?.activeStage || ticket.stage,
  };
}

/**
 * Freezes and completes this ticket's SLA timer upon stage completion or Go-Live.
 */
export function completeTicketSlaTimer(
  ticket: ContractPromotionItem,
  nowMs: number = Date.now()
): TicketSlaTimerState {
  const finalSeconds = computeTicketSlaElapsedSeconds(ticket, nowMs);
  return {
    status: 'completed',
    distributedAt: ticket.slaTimer?.distributedAt,
    openedAt: ticket.slaTimer?.openedAt,
    openedBy: ticket.slaTimer?.openedBy,
    accumulatedSeconds: finalSeconds,
    activeStage: ticket.stage,
  };
}

/**
 * Computes real-time elapsed seconds for an individual ticket.
 * - 'awaiting_open' | 'cancelled': strictly returns 0
 * - 'active': returns accumulatedSeconds + live seconds since lastResumedAt/openedAt
 * - 'paused' | 'awaiting_reopen' | 'completed': returns saved accumulatedSeconds
 * - legacy tickets without slaTimer: falls back to deterministic demo baseline
 */
export function computeTicketSlaElapsedSeconds(
  ticket: ContractPromotionItem,
  nowMs: number = Date.now()
): number {
  const timer = ticket.slaTimer;
  if (!timer) {
    return getInitialActiveTicketSeconds(ticket);
  }

  if (timer.status === 'awaiting_open' || timer.status === 'cancelled') {
    return 0;
  }

  const baseSeconds = Math.max(0, Math.floor(timer.accumulatedSeconds || 0));

  if (
    timer.status === 'paused' ||
    timer.status === 'awaiting_reopen' ||
    timer.status === 'completed'
  ) {
    return baseSeconds;
  }

  // 'active' status
  const anchorIso = timer.lastResumedAt || timer.openedAt;
  if (!anchorIso) {
    return baseSeconds;
  }
  const anchorMs = new Date(anchorIso).getTime();
  if (isNaN(anchorMs)) {
    return baseSeconds;
  }
  const deltaSec = Math.max(0, Math.floor((nowMs - anchorMs) / 1000));
  return baseSeconds + deltaSec;
}

