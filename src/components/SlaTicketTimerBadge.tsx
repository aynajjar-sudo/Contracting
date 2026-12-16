import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  AlertTriangle, 
  AlertOctagon, 
  CheckCircle2, 
  Flame, 
  Volume2, 
  VolumeX, 
  ChevronRight,
  Info,
  FastForward,
  RotateCcw,
  Coffee,
  Pause,
  Play,
  ShieldAlert
} from 'lucide-react';
import type { ContractPromotionItem } from '../types/crm.ts';
import { 
  getTicketSlaLimitMinutes, 
  calculateSlaProgress, 
  formatDurationHMS,
  formatCountdownClock,
  isTicketInSourcingProcessing,
  isTicketSlaAwaitingOpen,
  isTicketSlaAwaitingReopen,
  isTicketSlaCancelled,
  isTicketSlaPaused,
  computeTicketSlaElapsedSeconds,
  computeBreakQuota,
  MAX_DUTY_BREAK_SECONDS,
  type SlaAlertStatus
} from '../utils/slaTimerLogic.ts';

interface SlaTicketTimerBadgeProps {
  ticket: ContractPromotionItem;
  onAlertTrigger?: (ticketId: string, status: SlaAlertStatus) => void;
  showSimControls?: boolean;
  canStartTicket?: boolean;
  onOpenTicket?: () => void;
  onToggleBreak?: () => void;
}

/**
 * Web Audio synthetic chime for warning (80%) and breach (100%)
 */
export function playSlaAlertSound(type: 'warning' | 'breached') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    if (type === 'warning') {
      // Gentle two-tone warning chime (E5 -> G5)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, ctx.currentTime); // E5
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.15); // G5
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } else {
      // Urgent three-pulse breach alarm
      const now = ctx.currentTime;
      [0, 0.15, 0.3].forEach((delay) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, now + delay); // A5
        gain.gain.setValueAtTime(0.2, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.14);
      });
    }
  } catch {
    // AudioContext might be muted or blocked by browser policy
  }
}

export const SlaTicketTimerBadge: React.FC<SlaTicketTimerBadgeProps> = ({ 
  ticket, 
  onAlertTrigger,
  showSimControls = false,
  canStartTicket = false,
  onOpenTicket,
  onToggleBreak
}) => {
  const slaLimitMinutes = getTicketSlaLimitMinutes(ticket.difficultyScore, ticket.expectedTurnaroundHours);
  const awaitingOpen = isTicketSlaAwaitingOpen(ticket);
  const awaitingReopen = isTicketSlaAwaitingReopen(ticket);
  const isCancelled = isTicketSlaCancelled(ticket);
  const isReturnGatePaused =
    ticket.slaTimer?.status === 'paused' && ticket.slaTimer.pauseReason === 'return_to_mm';
  
  // Real-time ticking state (per-ticket independent clock)
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => 
    computeTicketSlaElapsedSeconds(ticket)
  );
  const [simOffset, setSimOffset] = useState<number>(0);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  // Staff Break Time Pauses: Unlimited pauses allowed up to 1-hour total duty cap (3600s)
  const [localBreakPaused, setLocalBreakPaused] = useState<boolean>(() => ticket.breakTimeState?.isPaused || false);
  const [totalBreakSeconds, setTotalBreakSeconds] = useState<number>(() => ticket.breakTimeState?.totalBreakSeconds || 0);
  const [breakPauseCount, setBreakPauseCount] = useState<number>(() => ticket.breakTimeState?.pauseCount || 0);
  const [breakQuotaNotice, setBreakQuotaNotice] = useState<string | null>(null);

  const isBreakPaused =
    !isReturnGatePaused &&
    !isCancelled &&
    !awaitingReopen &&
    (ticket.breakTimeState !== undefined ? Boolean(ticket.breakTimeState.isPaused) : localBreakPaused);
  const breakQuota = computeBreakQuota(totalBreakSeconds, isBreakPaused, breakPauseCount);

  useEffect(() => {
    setElapsedSeconds(computeTicketSlaElapsedSeconds(ticket));
  }, [
    ticket.id,
    ticket.stage,
    ticket.slaTimer?.status,
    ticket.slaTimer?.pauseReason,
    ticket.slaTimer?.openedAt,
    ticket.slaTimer?.lastResumedAt,
    ticket.slaTimer?.accumulatedSeconds,
    ticket.actualTurnaroundHours,
    ticket.difficultyScore,
    ticket.expectedTurnaroundHours,
  ]);

  useEffect(() => {
    if (ticket.breakTimeState) {
      setLocalBreakPaused(ticket.breakTimeState.isPaused);
      setTotalBreakSeconds(ticket.breakTimeState.totalBreakSeconds || 0);
      setBreakPauseCount(ticket.breakTimeState.pauseCount || 0);
    }
  }, [ticket.breakTimeState?.isPaused, ticket.breakTimeState?.totalBreakSeconds, ticket.breakTimeState?.pauseCount]);

  // Compute live progress (frozen at 0 while awaiting open or cancelled)
  const effectiveElapsed = awaitingOpen || isCancelled ? 0 : elapsedSeconds + simOffset;
  const progress = calculateSlaProgress(effectiveElapsed, slaLimitMinutes);

  // Live timer interval:
  // - If awaiting open, awaiting reopen, return-paused, or cancelled: NO ticking!
  // - If active & NOT paused: advances active SLA duration independently for THIS ticket
  // - If active & on staff break: advances break time quota until 1-hour cap (3600s)
  useEffect(() => {
    const isActive = isTicketInSourcingProcessing(ticket.stage);
    if (!isActive || awaitingOpen || awaitingReopen || isReturnGatePaused || isCancelled) return;
    if (ticket.slaTimer?.status === 'paused' || ticket.slaTimer?.status === 'completed') return;

    const interval = setInterval(() => {
      if (isBreakPaused) {
        setTotalBreakSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_DUTY_BREAK_SECONDS) {
            if (onToggleBreak) {
              onToggleBreak();
            } else {
              setLocalBreakPaused(false);
            }
            setBreakQuotaNotice('Maximum 1-hour duty break quota reached! Active SLA timer resumed.');
            return MAX_DUTY_BREAK_SECONDS;
          }
          return next;
        });
      } else if (ticket.slaTimer) {
        setElapsedSeconds(computeTicketSlaElapsedSeconds(ticket, Date.now()));
      } else {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [ticket, awaitingOpen, awaitingReopen, isReturnGatePaused, isCancelled, isBreakPaused, onToggleBreak]);

  // Alert trigger notification on status transition (never fire on un-opened, paused, or cancelled tickets)
  useEffect(() => {
    if (
      onAlertTrigger &&
      !awaitingOpen &&
      !awaitingReopen &&
      !isReturnGatePaused &&
      !isCancelled &&
      !isBreakPaused &&
      (progress.status === 'warning' || progress.status === 'breached')
    ) {
      onAlertTrigger(ticket.id, progress.status);
    }
  }, [progress.status, ticket.id, onAlertTrigger, isBreakPaused, awaitingOpen, awaitingReopen, isReturnGatePaused, isCancelled]);

  const toggleBreak = () => {
    if (awaitingOpen || awaitingReopen || isReturnGatePaused || isCancelled) return;
    if (!isBreakPaused && totalBreakSeconds >= MAX_DUTY_BREAK_SECONDS) {
      setBreakQuotaNotice('Maximum 1-hour duty break quota exhausted. SLA timer cannot be paused.');
      setTimeout(() => setBreakQuotaNotice(null), 4000);
      return;
    }
    if (onToggleBreak) {
      onToggleBreak();
      setBreakQuotaNotice(null);
      return;
    }
    if (!isBreakPaused) {
      setLocalBreakPaused(true);
      setBreakPauseCount((c) => c + 1);
      setBreakQuotaNotice(null);
    } else {
      setLocalBreakPaused(false);
      setBreakQuotaNotice(null);
    }
  };

  const addSimMinutes = (minutes: number) => {
    setSimOffset((prev) => prev + minutes * 60);
  };

  const resetSim = () => {
    setSimOffset(0);
    setElapsedSeconds(computeTicketSlaElapsedSeconds(ticket));
  };

  const addBreakMinutes = (minutes: number) => {
    setTotalBreakSeconds((prev) => {
      const next = prev + minutes * 60;
      if (next >= MAX_DUTY_BREAK_SECONDS) {
        setLocalBreakPaused(false);
        setBreakQuotaNotice('Maximum 1-hour duty break quota reached! Active SLA timer resumed.');
        return MAX_DUTY_BREAK_SECONDS;
      }
      return next;
    });
  };

  const resetBreak = () => {
    setTotalBreakSeconds(0);
    setLocalBreakPaused(false);
    setBreakPauseCount(0);
    setBreakQuotaNotice(null);
  };

  if (isCancelled) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200"
        data-sla-status="cancelled"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              SLA Cancelled &bull; Returned to Market Manager
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-100 whitespace-nowrap">
                00:00:00 reset
              </span>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Starts fresh from 00:00:00 when returned to sourcing after MM clarification
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isReturnGatePaused) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-600/60 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100"
        data-sla-status="paused_return_to_mm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <Pause className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                SLA Paused &bull; Returned to MM (Awaiting Supervision)
              </span>
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300/80 whitespace-nowrap">
                Limit: {progress.slaLimitHours}h SLA
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-900 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                {progress.formattedCountdown} frozen
              </span>
              <span className="text-xs font-medium text-amber-900 dark:text-amber-200 tabular-nums whitespace-nowrap">
                Elapsed at Return: {progress.formattedElapsed}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (awaitingReopen) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-blue-200 dark:border-blue-500/50 bg-blue-50/70 dark:bg-blue-950/35 text-blue-950 dark:text-blue-100"
        data-sla-status="awaiting_reopen"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Pause className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Return Rejected &bull; Paused at Returned Point
              </span>
              <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300/80 whitespace-nowrap">
                Limit: {progress.slaLimitHours}h SLA
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-900 text-blue-300 border border-blue-500/30 whitespace-nowrap">
                {progress.formattedCountdown} left
              </span>
              <span className="text-xs font-medium text-blue-900 dark:text-blue-200 tabular-nums">
                Elapsed: {progress.formattedElapsed} &bull; Resumes when you reopen this ticket
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canStartTicket && onOpenTicket ? (
            <button
              type="button"
              onClick={onOpenTicket}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Reopen Ticket &amp; Continue SLA</span>
            </button>
          ) : (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-black/30 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 whitespace-nowrap">
              Paused Until Specialist Reopens Ticket
            </span>
          )}
        </div>
      </div>
    );
  }

  if (awaitingOpen) {
    const fullCountdown = formatCountdownClock(slaLimitMinutes * 60);
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/25 text-amber-950 dark:text-amber-100"
        data-sla-status="awaiting_open"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Awaiting Specialist Open
              </span>
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300/80 whitespace-nowrap">
                Limit: {progress.slaLimitHours}h SLA
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-900 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                {fullCountdown} ready
              </span>
              <span className="text-xs font-medium text-amber-900 dark:text-amber-200 tabular-nums">
                Elapsed: 00m 00s &bull; Starts when this ticket is opened
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canStartTicket && onOpenTicket ? (
            <button
              type="button"
              onClick={onOpenTicket}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#c59b27] hover:bg-[#dfb746] text-black text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Open Ticket &amp; Start SLA</span>
            </button>
          ) : (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-black/30 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 whitespace-nowrap">
              Timer Paused Until Specialist Opens
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-1.5 w-full" data-sla-status="active">
      {/* Active Break Pause Notification Banner */}
      {isBreakPaused && (
        <div className="px-3.5 py-2 rounded-lg bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400 text-amber-950 dark:text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 font-bold">
            <Coffee className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
            <span>BREAK ACTIVE &bull; SLA Timer Paused (Pause #{breakQuota.pauseCount})</span>
          </div>
          <div className="text-xs font-mono tabular-nums flex items-center gap-2">
            <span>Used: <strong>{formatDurationHMS(breakQuota.totalBreakSeconds)}</strong> / 1h Max</span>
            <span className="font-semibold text-amber-800 dark:text-amber-300">({formatDurationHMS(breakQuota.remainingBreakSeconds)} left)</span>
          </div>
        </div>
      )}

      {/* Break Quota Notice (e.g. 1-hour limit hit) */}
      {breakQuotaNotice && (
        <div className="px-3.5 py-2 rounded-lg bg-rose-100 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-400 text-rose-900 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
          <span>{breakQuotaNotice}</span>
        </div>
      )}

      {/* Main Timer Bar — unified rounded-xl container with aligned 32px controls and non-wrapping metrics */}
      <div 
        className={`flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-all duration-200 ${
          isBreakPaused
            ? 'bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-500/50 text-amber-950 dark:text-amber-100'
            : progress.status === 'breached'
            ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-400 dark:border-rose-500 text-rose-950 dark:text-rose-100'
            : progress.status === 'warning'
            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-400 text-amber-950 dark:text-amber-100'
            : 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-300/80 dark:border-emerald-500/40 text-emerald-950 dark:text-emerald-100'
        }`}
      >
        {/* Left: Fixed-size Icon & Live Countdown Readout */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isBreakPaused ? (
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Pause className="w-4 h-4" />
            </div>
          ) : progress.status === 'breached' ? (
            <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertOctagon className="w-4 h-4" />
            </div>
          ) : progress.status === 'warning' ? (
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
                  isBreakPaused
                    ? 'text-amber-800 dark:text-amber-300'
                    : progress.status === 'breached'
                    ? 'text-rose-700 dark:text-rose-300'
                    : progress.status === 'warning'
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {isBreakPaused
                  ? 'Paused (Staff Break)'
                  : progress.status === 'breached'
                  ? 'SLA Breached'
                  : progress.status === 'warning'
                  ? 'Approaching SLA Breach'
                  : 'Time Before SLA Breach'}
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                &middot; Limit {progress.slaLimitHours}h
              </span>
            </div>

            {/* Live Countdown Clock Display */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 transition-colors duration-200 ${
                  isBreakPaused ? 'bg-amber-500 text-slate-950' : progress.theme.bgTimer
                }`}
                aria-label={`SLA countdown ${progress.formattedCountdown}`}
              >
                {progress.status === 'breached'
                  ? `${progress.formattedCountdown} over`
                  : `${progress.formattedCountdown} left`}
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
                Elapsed {progress.formattedElapsed} ({progress.percentage}%)
              </span>
              {isBreakPaused && (
                <span className="text-[11px] bg-amber-400 text-slate-950 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider whitespace-nowrap">
                  Paused
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Uniform Height Break Action, Remaining Buffer & Details Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleBreak}
            disabled={breakQuota.isQuotaExhausted && !isBreakPaused}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              isBreakPaused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : breakQuota.isQuotaExhausted
                ? 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 dark:text-amber-200 dark:border-amber-500/40'
            }`}
            title={
              breakQuota.isQuotaExhausted && !isBreakPaused
                ? 'Maximum 1-hour break quota for staff duty exhausted'
                : isBreakPaused
                ? 'Resume SLA timer and continue work'
                : 'Pause SLA timer for break (Total pauses unlimited, up to 1-hour duty cap)'
            }
          >
            {isBreakPaused ? (
              <>
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Resume Work</span>
              </>
            ) : (
              <>
                <Coffee className="w-3.5 h-3.5 shrink-0" />
                <span>{breakQuota.isQuotaExhausted ? '1h Cap Reached' : 'Take Break'}</span>
              </>
            )}
          </button>

          <div className="text-right space-y-0.5 shrink-0">
            <span
              className={`inline-flex items-center justify-center h-6 px-2.5 rounded-lg text-[11px] font-mono tabular-nums whitespace-nowrap ${progress.theme.badgeClass}`}
            >
              {progress.formattedRemaining}
            </span>
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block tabular-nums whitespace-nowrap">
              {progress.status === 'breached'
                ? 'Over Limit!'
                : `${Math.round(slaLimitMinutes * 0.8)}m (80% Alert)`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            aria-label="Toggle SLA timer breakdown and simulation"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition cursor-pointer shrink-0"
            title="Toggle SLA timer breakdown, break quota, & simulation"
          >
            <ChevronRight className={`w-4 h-4 transform transition-transform ${showDetails ? 'rotate-90' : ''}`} />
          </button>
        </div>
      </div>

      {/* SLA Visual Progress Bar */}
      <div className="w-full bg-slate-200 dark:bg-slate-700/60 h-1.5 rounded-full overflow-hidden relative">
        {/* 80% Marker notch */}
        <div 
          className="absolute top-0 bottom-0 w-0.5 bg-amber-500 z-10" 
          style={{ left: '80%' }}
          title="80% Warning Threshold"
        />
        <div 
          className={`h-full transition-all duration-500 ${
            isBreakPaused ? 'bg-amber-400' : progress.theme.barColor
          }`}
          style={{ width: `${Math.min(100, progress.percentage)}%` }}
        />
      </div>

      {/* Expanded Details & Simulator Drawer */}
      {showDetails && (
        <div className="p-3 bg-slate-50 dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs space-y-2.5 mt-1 animate-in slide-in-from-top-1 duration-150">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Assigned Difficulty</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {ticket.difficultyScore || 5} Points ({progress.slaLimitHours}h Max SLA)
              </span>
            </div>

            <div className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-slate-400 block text-[9px] uppercase font-bold">80% Warning Limit</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {formatDurationHMS(slaLimitMinutes * 60 * 0.8)} (Alert point)
              </span>
            </div>

            <div className="p-2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 col-span-2 sm:col-span-1">
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Duty Break Quota (1h Max)</span>
              <span className={`font-bold ${breakQuota.isQuotaExhausted ? 'text-rose-500' : 'text-emerald-500'}`}>
                {formatDurationHMS(breakQuota.totalBreakSeconds)} / 1h ({breakQuota.pauseCount} pauses)
              </span>
            </div>
          </div>

          {/* Break Time Simulation Controls */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
              <Coffee className="w-3 h-3 text-amber-400" />
              <span>Simulate Break Pauses:</span>
            </span>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => addBreakMinutes(10)}
                className="px-2 py-0.5 font-bold rounded bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
              >
                +10m Break
              </button>
              <button
                type="button"
                onClick={() => addBreakMinutes(30)}
                className="px-2 py-0.5 font-bold rounded bg-amber-100 dark:bg-amber-950 hover:bg-amber-200 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
              >
                +30m Break
              </button>
              <button
                type="button"
                onClick={() => addBreakMinutes(60)}
                className="px-2 py-0.5 font-bold rounded bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-800 cursor-pointer"
                title="Simulate consuming full 1-hour break quota"
              >
                +1h (Exhaust Cap)
              </button>
              <button
                type="button"
                onClick={resetBreak}
                className="px-2 py-0.5 font-bold rounded bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Reset break time counter"
              >
                Reset Break
              </button>
            </div>
          </div>

          {/* Real-time testing accelerator controls */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
              <FastForward className="w-3 h-3 text-[#dfb746]" />
              <span>Simulate Elapsed SLA Time:</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => addSimMinutes(15)}
                className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => addSimMinutes(30)}
                className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 dark:bg-amber-950 hover:bg-amber-200 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
              >
                +30m (Reach 80%)
              </button>
              <button
                type="button"
                onClick={() => addSimMinutes(60)}
                className="px-2 py-0.5 text-[10px] font-bold rounded bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-800 cursor-pointer"
              >
                +1h (Breach 100%)
              </button>
              <button
                type="button"
                onClick={resetSim}
                className="p-1 rounded bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 cursor-pointer"
                title="Reset simulation to initial state"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SlaRealtimeAlertBannerProps {
  contracts: ContractPromotionItem[];
  onSelectTicket?: (ticketId: string) => void;
}

/**
 * Top-Level Real-Time SLA Monitor Banner for SourcingTwoLevelHub
 */
export const SlaRealtimeAlertBanner: React.FC<SlaRealtimeAlertBannerProps> = ({ 
  contracts,
  onSelectTicket 
}) => {
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Filter in-progress sourcing tickets
  const activeTickets = contracts.filter((c) => isTicketInSourcingProcessing(c.stage));
  const awaitingOpenTickets = activeTickets.filter((c) => isTicketSlaAwaitingOpen(c));
  const pausedOrCancelledTickets = activeTickets.filter(
    (c) =>
      isTicketSlaPaused(c) ||
      isTicketSlaAwaitingReopen(c) ||
      isTicketSlaCancelled(c)
  );
  const startedTickets = activeTickets.filter(
    (c) =>
      !isTicketSlaAwaitingOpen(c) &&
      !isTicketSlaPaused(c) &&
      !isTicketSlaAwaitingReopen(c) &&
      !isTicketSlaCancelled(c)
  );

  // Evaluate SLA status strictly for actively running tickets
  const evaluatedTickets = startedTickets.map((ticket) => {
    const limitMinutes = getTicketSlaLimitMinutes(ticket.difficultyScore, ticket.expectedTurnaroundHours);
    const elapsedSec = computeTicketSlaElapsedSeconds(ticket, nowMs);
    const progress = calculateSlaProgress(elapsedSec, limitMinutes);
    return {
      ticket,
      progress
    };
  });

  const breachedTickets = evaluatedTickets.filter(t => t.progress.status === 'breached');
  const warningTickets = evaluatedTickets.filter(t => t.progress.status === 'warning');
  const onTrackTickets = evaluatedTickets.filter(t => t.progress.status === 'normal');

  const hasUrgentAlerts = breachedTickets.length > 0 || warningTickets.length > 0;

  return (
    <div className="space-y-3">
      {/* Executive Tally Bar */}
      <div className="bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#c59b27]/15 dark:bg-[#c59b27]/20 border border-[#c59b27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#dfb746] shadow-xs">
            <Clock className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-neutral-900 dark:text-white text-sm">
                Real-Time SLA Ticket Monitor
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-ping" />
                Per-Ticket Independent Clock
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-slate-400">
              Starts ticket by ticket when opened &bull; Green (&lt;80%) &bull; Yellow (&ge;80%) &bull; Red Breach (&ge;100%)
            </p>
          </div>
        </div>

        {/* Quick Tally Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {awaitingOpenTickets.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-bold tabular-nums">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{awaitingOpenTickets.length} Awaiting Open</span>
            </div>
          )}

          {pausedOrCancelledTickets.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-slate-800 border border-blue-300 dark:border-blue-500/40 text-blue-800 dark:text-blue-300 font-bold tabular-nums">
              <Pause className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{pausedOrCancelledTickets.length} Paused / Returned</span>
            </div>
          )}

          {/* Green On Track */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{onTrackTickets.length} On Track (&lt;80%)</span>
          </div>

          {/* Yellow Warning */}
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition tabular-nums ${
            warningTickets.length > 0
              ? 'bg-amber-100 dark:bg-amber-500/20 border border-amber-400 text-amber-800 dark:text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.2)] dark:shadow-[0_0_10px_rgba(245,158,11,0.3)]'
              : 'bg-neutral-100 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-400'
          }`}>
            <AlertTriangle className={`w-3.5 h-3.5 ${warningTickets.length > 0 ? 'text-amber-600 dark:text-amber-400 animate-pulse' : 'text-neutral-400 dark:text-slate-500'}`} />
            <span>{warningTickets.length} Warning (&ge;80%)</span>
          </div>

          {/* Red Breached */}
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition tabular-nums ${
            breachedTickets.length > 0
              ? 'bg-rose-100 dark:bg-rose-500/20 border border-rose-400 dark:border-rose-500 text-rose-800 dark:text-rose-300 shadow-[0_0_12px_rgba(239,68,68,0.25)] dark:shadow-[0_0_12px_rgba(239,68,68,0.4)] animate-pulse'
              : 'bg-neutral-100 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-400'
          }`}>
            <AlertOctagon className={`w-3.5 h-3.5 ${breachedTickets.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-400 dark:text-slate-500'}`} />
            <span>{breachedTickets.length} Breached (100%+)</span>
          </div>

          {/* Audio Chime Mute/Unmute */}
          <button
            type="button"
            onClick={() => {
              const next = !audioEnabled;
              setAudioEnabled(next);
              if (next) playSlaAlertSound('warning');
            }}
            aria-label={audioEnabled ? 'Mute audio SLA alerts' : 'Unmute audio SLA alerts'}
            className={`p-2 rounded-xl border transition cursor-pointer ${
              audioEnabled 
                ? 'bg-[#c59b27]/15 dark:bg-[#dfb746]/15 border-[#c59b27]/40 dark:border-[#dfb746]/40 text-[#8c6910] dark:text-[#dfb746]' 
                : 'bg-neutral-100 dark:bg-slate-800 border-neutral-200 dark:border-slate-700 text-neutral-500 dark:text-slate-400'
            }`}
            title={audioEnabled ? 'Audio SLA alerts enabled (click to mute)' : 'Audio SLA alerts muted (click to unmute)'}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Urgent Warning Notification Cards if tickets are approaching or breached */}
      {hasUrgentAlerts && (
        <div className="space-y-2">
          {/* Critical Breached Tickets */}
          {breachedTickets.map(({ ticket, progress }) => (
            <div 
              key={`breached-${ticket.id}`}
              className="bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 dark:border-rose-500/80 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-950 dark:text-rose-100 shadow-[0_0_15px_rgba(239,68,68,0.18)] dark:shadow-[0_0_15px_rgba(239,68,68,0.3)] animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black shrink-0 shadow-xs">
                  <AlertOctagon className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-rose-700 dark:text-rose-400 uppercase tracking-wider text-[10px] bg-rose-200/70 dark:bg-rose-500/20 px-2 py-0.5 rounded">
                      Critical SLA Limit Breached
                    </span>
                    <strong className="text-rose-950 dark:text-white text-sm">{ticket.title}</strong>
                  </div>
                  <p className="text-rose-800 dark:text-rose-200/90 text-[11px] mt-0.5">
                    Assigned Specialist: <strong>{ticket.sourcingDataEntryAgent || ticket.sourcingQcAgent || 'Unassigned'}</strong> &bull; {ticket.hotelName} ({ticket.destinationCountry}) &bull; SLA Limit: {progress.slaLimitHours}h
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="font-mono font-black text-sm text-white px-2 py-0.5 rounded bg-rose-600">
                    +{progress.formattedRemaining}
                  </span>
                  <span className="text-[10px] text-rose-700 dark:text-rose-300 block font-semibold">
                    {progress.percentage}% SLA Consumed
                  </span>
                </div>
                {onSelectTicket && (
                  <button
                    type="button"
                    onClick={() => onSelectTicket(ticket.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition shadow-xs cursor-pointer"
                  >
                    Manage Ticket
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* Approaching 80% Warning Tickets */}
          {warningTickets.map(({ ticket, progress }) => (
            <div 
              key={`warning-${ticket.id}`}
              className="bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-500 dark:border-amber-400/80 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-100 shadow-[0_0_15px_rgba(245,158,11,0.15)] dark:shadow-[0_0_15px_rgba(245,158,11,0.25)]"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-xs">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-amber-800 dark:text-amber-400 uppercase tracking-wider text-[10px] bg-amber-200/70 dark:bg-amber-500/20 px-2 py-0.5 rounded">
                      80% SLA Limit Warning &ndash; Approaching Deadline
                    </span>
                    <strong className="text-amber-950 dark:text-white text-sm">{ticket.title}</strong>
                  </div>
                  <p className="text-amber-800 dark:text-amber-200/90 text-[11px] mt-0.5">
                    Specialist: <strong>{ticket.sourcingDataEntryAgent || ticket.sourcingQcAgent || 'Unassigned'}</strong> &bull; {ticket.hotelName} &bull; {progress.formattedRemaining} until breach
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="font-mono font-black text-sm text-slate-950 px-2 py-0.5 rounded bg-amber-400">
                    {progress.formattedRemaining} Left
                  </span>
                  <span className="text-[10px] text-amber-800 dark:text-amber-300 block font-semibold">
                    {progress.percentage}% SLA Consumed
                  </span>
                </div>
                {onSelectTicket && (
                  <button
                    type="button"
                    onClick={() => onSelectTicket(ticket.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition shadow-xs cursor-pointer"
                  >
                    View Ticket
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface SlaRowCountdownTimerProps {
  ticket: ContractPromotionItem;
}

/**
 * Compact live 1-second visual countdown timer for contract rows in Pipeline and Sourcing views.
 * Shows remaining time before SLA breach (HH:MM:SS), dynamic severity color, and remaining buffer bar.
 */
export const SlaRowCountdownTimer: React.FC<SlaRowCountdownTimerProps> = ({ ticket }) => {
  const slaLimitMinutes = getTicketSlaLimitMinutes(ticket.difficultyScore, ticket.expectedTurnaroundHours);
  const awaitingOpen = isTicketSlaAwaitingOpen(ticket);
  const awaitingReopen = isTicketSlaAwaitingReopen(ticket);
  const isCancelled = isTicketSlaCancelled(ticket);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    computeTicketSlaElapsedSeconds(ticket)
  );

  const isProcessing = isTicketInSourcingProcessing(ticket.stage);
  const isPaused = isTicketSlaPaused(ticket) || awaitingReopen;

  useEffect(() => {
    setElapsedSeconds(computeTicketSlaElapsedSeconds(ticket));
  }, [
    ticket.id,
    ticket.stage,
    ticket.slaTimer?.status,
    ticket.slaTimer?.pauseReason,
    ticket.slaTimer?.openedAt,
    ticket.slaTimer?.lastResumedAt,
    ticket.slaTimer?.accumulatedSeconds,
    ticket.actualTurnaroundHours,
    ticket.difficultyScore,
    ticket.expectedTurnaroundHours,
  ]);

  useEffect(() => {
    if (!isProcessing || isPaused || awaitingOpen || awaitingReopen || isCancelled) return;
    if (ticket.slaTimer?.status === 'completed') return;
    const timer = setInterval(() => {
      if (ticket.slaTimer) {
        setElapsedSeconds(computeTicketSlaElapsedSeconds(ticket, Date.now()));
      } else {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [ticket, isProcessing, isPaused, awaitingOpen, awaitingReopen, isCancelled]);

  const progress = calculateSlaProgress(awaitingOpen || isCancelled ? 0 : elapsedSeconds, slaLimitMinutes);

  if (ticket.stage === 'live_on_platform') {
    const withinSla = progress.status !== 'breached';
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-bold ${
          withinSla
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
        }`}
        aria-label={`SLA completed in ${progress.formattedElapsed}`}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>
          {ticket.actualTurnaroundHours
            ? `Done ${ticket.actualTurnaroundHours}h / ${progress.slaLimitHours}h`
            : `LIVE • ${progress.slaLimitHours}h SLA`}
        </span>
      </div>
    );
  }

  if (isCancelled) {
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold"
        aria-label="SLA cancelled and reset pending Market Manager clarification"
      >
        <RotateCcw className="w-3 h-3 text-slate-400 shrink-0" />
        <span>SLA Cancelled (Returned to MM)</span>
      </div>
    );
  }

  if (awaitingOpen) {
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold tabular-nums"
        aria-label={`Awaiting open: ${progress.slaLimitHours} hours SLA starts when opened`}
      >
        <Clock className="w-3 h-3 text-amber-500 shrink-0" />
        <span>{progress.slaLimitHours}h SLA (Starts on Open)</span>
      </div>
    );
  }

  if (!isProcessing) {
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-semibold"
        aria-label={`SLA countdown ready: ${progress.slaLimitHours} hours upon handover`}
      >
        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
        <span>{progress.slaLimitHours}h SLA (Queued)</span>
      </div>
    );
  }

  const containerStyle = isPaused
    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200'
    : progress.status === 'breached'
    ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-700 text-rose-800 dark:text-rose-200'
    : progress.status === 'warning'
    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200'
    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200';

  const barFillClass = isPaused
    ? 'bg-amber-400'
    : progress.status === 'breached'
    ? 'bg-rose-500'
    : progress.status === 'warning'
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  return (
    <div
      className={`px-2.5 py-1.5 rounded-lg border space-y-1 min-w-[155px] ${containerStyle}`}
      aria-label={`SLA countdown ${progress.formattedCountdown} ${progress.status === 'breached' ? 'overdue' : 'remaining before breach'}`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="inline-flex items-center gap-1 font-extrabold tracking-tight">
          {isPaused ? (
            <Pause className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : progress.status === 'breached' ? (
            <AlertOctagon className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0 animate-pulse" />
          ) : progress.status === 'warning' ? (
            <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="font-mono text-[11px]">
            {isPaused
              ? `${progress.formattedCountdown} paused`
              : progress.status === 'breached'
              ? `${progress.formattedCountdown} over`
              : `${progress.formattedCountdown} left`}
          </span>
        </span>
        <span className="text-[9px] font-bold opacity-80 shrink-0">
          {progress.status === 'breached' ? 'BREACH' : `${progress.slaLimitHours}h`}
        </span>
      </div>

      {/* Visual remaining buffer bar (drains toward 0% at breach) */}
      <div className="w-full h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${barFillClass}`}
          style={{
            width: `${progress.status === 'breached' ? 100 : progress.remainingBarPercent}%`,
          }}
        />
      </div>
    </div>
  );
};

