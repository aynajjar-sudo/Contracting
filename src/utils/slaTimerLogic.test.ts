import { test } from 'node:test';
import assert from 'node:assert/strict';
import { 
  getTicketSlaLimitMinutes, 
  calculateSlaProgress, 
  formatDurationHMS,
  formatCountdownClock,
  isTicketInSourcingProcessing,
  computeBreakQuota,
  createAwaitingOpenSlaState,
  isTicketSlaAwaitingOpen,
  isTicketSlaAwaitingReopen,
  isTicketSlaCancelled,
  isTicketSlaPaused,
  startTicketSlaTimer,
  pauseTicketSlaTimer,
  cancelTicketSlaTimer,
  prepareTicketSlaAwaitingReopen,
  resumeTicketSlaTimer,
  completeTicketSlaTimer,
  computeTicketSlaElapsedSeconds
} from './slaTimerLogic.ts';
import type { ContractPromotionItem } from '../types/crm.ts';

function makeStubTicket(id: string, overrides: Partial<ContractPromotionItem> = {}): ContractPromotionItem {
  return {
    id,
    title: `Contract ${id}`,
    hotelId: 'h-1',
    hotelName: 'Hotel Test',
    destinationCity: 'Dubai',
    destinationCountry: 'UAE',
    contractType: 'annual_contract',
    stage: 'sourcing_data_entry',
    priority: 'medium',
    currency: 'USD',
    commissionPercentage: 15,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    contractingOwner: 'Khaled Farouk',
    sourcingDataEntryAgent: 'Ezz Ayman',
    difficultyScore: 5,
    expectedTurnaroundHours: 4,
    mmChecklist: {
      durationChecked: true,
      currencyChecked: true,
      marketsChecked: true,
      allotmentChecked: true,
      releasePeriodChecked: true,
      childrenPolicyChecked: true,
      cancellationPolicyChecked: true,
      extraBedChecked: true,
      mealPlanChecked: true,
      paymentMethodChecked: true,
      taxesAndVatChecked: true,
      mailingListChecked: true,
    },
    inquiries: [],
    dataEntry: {
      ratePlansLoaded: false,
      roomCategoriesMapped: false,
      inventoryAllotmentsConfigured: false,
      mealPlansSet: false,
      cancellationPoliciesLoaded: false,
      taxesAndServiceChargesVerified: false,
    },
    qcAudit: {
      ratesAccurate: false,
      allotmentAndCutoffVerified: false,
      cancellationPenaltiesChecked: false,
    },
    approachedDate: '2026-11-01',
    lastUpdatedDate: '2026-11-01',
    ...overrides,
  };
}

test('getTicketSlaLimitMinutes maps difficulty marks (1-10) to 30m-9h scale', () => {
  // 1 point -> 30 mins
  assert.equal(getTicketSlaLimitMinutes(1), 30);
  // 2 points -> 60 mins (1 hr)
  assert.equal(getTicketSlaLimitMinutes(2), 60);
  // 3 points -> 120 mins (2 hrs)
  assert.equal(getTicketSlaLimitMinutes(3), 120);
  // 4 points -> 180 mins (3 hrs)
  assert.equal(getTicketSlaLimitMinutes(4), 180);
  // 5 points -> 240 mins (4 hrs)
  assert.equal(getTicketSlaLimitMinutes(5), 240);
  // 6 points -> 300 mins (5 hrs)
  assert.equal(getTicketSlaLimitMinutes(6), 300);
  // 7 points -> 360 mins (6 hrs)
  assert.equal(getTicketSlaLimitMinutes(7), 360);
  // 8 points -> 420 mins (7 hrs)
  assert.equal(getTicketSlaLimitMinutes(8), 420);
  // 9 points -> 480 mins (8 hrs)
  assert.equal(getTicketSlaLimitMinutes(9), 480);
  // 10 points -> 540 mins (9 hrs)
  assert.equal(getTicketSlaLimitMinutes(10), 540);
});

test('calculateSlaProgress returns Green (normal) when elapsed time is below 80%', () => {
  // Limit = 60 mins (3600s), Elapsed = 40 mins (2400s) -> 66.7%
  const res = calculateSlaProgress(2400, 60);
  assert.equal(res.status, 'normal');
  assert.equal(res.percentage, 66.7);
  assert.equal(res.theme.bgTimer.includes('bg-emerald-600'), true);
  assert.equal(res.theme.pulse, false);
  assert.equal(res.statusLabel, 'On Track (<80%)');
});

test('calculateSlaProgress returns Yellow (warning) at exactly 80% and up to 99.9%', () => {
  // Limit = 60 mins (3600s), 80% = 48 mins (2880s)
  const res80 = calculateSlaProgress(2880, 60);
  assert.equal(res80.status, 'warning');
  assert.equal(res80.percentage, 80);
  assert.equal(res80.theme.bgTimer.includes('bg-amber-500'), true);
  assert.equal(res80.theme.pulse, true);
  assert.equal(res80.statusLabel, 'Approaching Limit (≥80%)');

  // 95% = 57 mins (3420s)
  const res95 = calculateSlaProgress(3420, 60);
  assert.equal(res95.status, 'warning');
  assert.equal(res95.percentage, 95);
  assert.equal(res95.theme.bgTimer.includes('bg-amber-500'), true);
});

test('calculateSlaProgress returns Red (breached) at 100% and above', () => {
  // Limit = 60 mins (3600s), Elapsed = 60 mins (3600s) -> 100%
  const res100 = calculateSlaProgress(3600, 60);
  assert.equal(res100.status, 'breached');
  assert.equal(res100.percentage, 100);
  assert.equal(res100.theme.bgTimer.includes('bg-rose-500'), true);
  assert.equal(res100.theme.pulse, true);
  assert.equal(res100.statusLabel, 'SLA Breached (100%+)');

  // Overdue by 15 mins (4500s) -> 125%
  const resOver = calculateSlaProgress(4500, 60);
  assert.equal(resOver.status, 'breached');
  assert.equal(resOver.overdueSeconds, 900);
  assert.equal(resOver.formattedRemaining, '+15m 00s Overdue');
});

test('formatDurationHMS formats hours, minutes, and seconds properly', () => {
  assert.equal(formatDurationHMS(45), '00m 45s');
  assert.equal(formatDurationHMS(125), '02m 05s');
  assert.equal(formatDurationHMS(3665), '01h 01m 05s');
});

test('computeBreakQuota allows unlimited pauses up to 1-hour (3600s) maximum within duty', () => {
  // Initial state: 0 break seconds used
  const initial = computeBreakQuota(0, false, 0);
  assert.equal(initial.isPaused, false);
  assert.equal(initial.remainingBreakSeconds, 3600);
  assert.equal(initial.isQuotaExhausted, false);

  // Pause #1: 15 minutes used (900s)
  const pause1 = computeBreakQuota(900, true, 1);
  assert.equal(pause1.isPaused, true);
  assert.equal(pause1.totalBreakSeconds, 900);
  assert.equal(pause1.remainingBreakSeconds, 2700);
  assert.equal(pause1.pauseCount, 1);
  assert.equal(pause1.isQuotaExhausted, false);

  // Pause #4: 50 minutes used (3000s) - unlimited pauses allowed
  const pause4 = computeBreakQuota(3000, true, 4);
  assert.equal(pause4.isPaused, true);
  assert.equal(pause4.totalBreakSeconds, 3000);
  assert.equal(pause4.remainingBreakSeconds, 600); // 10 minutes left
  assert.equal(pause4.pauseCount, 4);
  assert.equal(pause4.isQuotaExhausted, false);

  // Cap reached: 3600s used (1 hour)
  const exhausted = computeBreakQuota(3600, true, 7);
  assert.equal(exhausted.isPaused, false); // Automatically ends pause
  assert.equal(exhausted.totalBreakSeconds, 3600);
  assert.equal(exhausted.remainingBreakSeconds, 0);
  assert.equal(exhausted.isQuotaExhausted, true);

  // Exceeding 3600s safely clamps to 3600 and remains exhausted
  const overCap = computeBreakQuota(4000, true, 8);
  assert.equal(overCap.isPaused, false);
  assert.equal(overCap.totalBreakSeconds, 3600);
  assert.equal(overCap.remainingBreakSeconds, 0);
  assert.equal(overCap.isQuotaExhausted, true);
});

test('formatCountdownClock and calculateSlaProgress expose remaining time before SLA breach', () => {
  assert.equal(formatCountdownClock(0), '00:00:00');
  assert.equal(formatCountdownClock(45), '00:00:45');
  assert.equal(formatCountdownClock(2400), '00:40:00');
  assert.equal(formatCountdownClock(7325), '02:02:05');

  // 4h (240m) SLA at 200m elapsed -> 40m left (16.7% remaining buffer, warning yellow)
  const warn = calculateSlaProgress(200 * 60, 240);
  assert.equal(warn.status, 'warning');
  assert.equal(warn.formattedCountdown, '00:40:00');
  assert.equal(warn.remainingBarPercent, 16.7);

  // 1h (60m) SLA at 75m elapsed -> +00:15:00 overdue, 0% remaining bar
  const breached = calculateSlaProgress(75 * 60, 60);
  assert.equal(breached.status, 'breached');
  assert.equal(breached.formattedCountdown, '+00:15:00');
  assert.equal(breached.remainingBarPercent, 0);
});

test('isTicketInSourcingProcessing accurately gates active processing stages', () => {
  assert.equal(isTicketInSourcingProcessing('contracting_approached'), false);
  assert.equal(isTicketInSourcingProcessing('live_on_platform'), false);
  assert.equal(isTicketInSourcingProcessing('assigned_to_sourcing'), true);
  assert.equal(isTicketInSourcingProcessing('sourcing_data_entry'), true);
  assert.equal(isTicketInSourcingProcessing('sourcing_qc'), true);
  assert.equal(isTicketInSourcingProcessing('revision_needed'), true);
});

test('Per-ticket SLA stays at 0s awaiting_open after distribution and starts independently per ticket only when opened', () => {
  const t0 = new Date('2026-11-20T09:00:00.000Z');
  const distIso = t0.toISOString();

  // Supervision distributes 2 tickets to Ezz Ayman
  let ticket1 = makeStubTicket('t-1', { slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', distIso) });
  let ticket2 = makeStubTicket('t-2', { slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', distIso) });

  // Neither has started yet (10 mins after distribution)
  const tPlus10m = t0.getTime() + 10 * 60 * 1000;
  assert.equal(isTicketSlaAwaitingOpen(ticket1), true);
  assert.equal(isTicketSlaAwaitingOpen(ticket2), true);
  assert.equal(computeTicketSlaElapsedSeconds(ticket1, tPlus10m), 0);
  assert.equal(computeTicketSlaElapsedSeconds(ticket2, tPlus10m), 0);

  // Specialist opens Ticket #1 at t+10m
  const open1Iso = new Date(tPlus10m).toISOString();
  ticket1 = { ...ticket1, slaTimer: startTicketSlaTimer(ticket1, 'Ezz Ayman', open1Iso) };

  // 120 seconds later: Ticket #1 is at 120s, Ticket #2 is STILL awaiting_open at 0s!
  const tPlus12m = tPlus10m + 120 * 1000;
  assert.equal(isTicketSlaAwaitingOpen(ticket1), false);
  assert.equal(isTicketSlaAwaitingOpen(ticket2), true);
  assert.equal(computeTicketSlaElapsedSeconds(ticket1, tPlus12m), 120);
  assert.equal(computeTicketSlaElapsedSeconds(ticket2, tPlus12m), 0);

  // Opening Ticket #1 again is idempotent (does not reset timer)
  ticket1 = { ...ticket1, slaTimer: startTicketSlaTimer(ticket1, 'Ezz Ayman', new Date(tPlus12m).toISOString()) };
  assert.equal(computeTicketSlaElapsedSeconds(ticket1, tPlus12m + 15000), 135);

  // Specialist opens Ticket #2 at t+12m -> Ticket #2 starts from 0s independently
  ticket2 = { ...ticket2, slaTimer: startTicketSlaTimer(ticket2, 'Ezz Ayman', new Date(tPlus12m).toISOString()) };
  const tPlus13m = tPlus12m + 60 * 1000;
  assert.equal(computeTicketSlaElapsedSeconds(ticket1, tPlus13m), 180);
  assert.equal(computeTicketSlaElapsedSeconds(ticket2, tPlus13m), 60);
});

test('Per-ticket pause, resume, and complete preserve exact accumulatedSeconds', () => {
  const startMs = new Date('2026-11-20T10:00:00.000Z').getTime();
  let ticket = makeStubTicket('t-pause', {
    slaTimer: createAwaitingOpenSlaState('sourcing_qc', new Date(startMs).toISOString()),
    stage: 'sourcing_qc',
  });

  ticket = { ...ticket, slaTimer: startTicketSlaTimer(ticket, 'Farah Sobhy', new Date(startMs).toISOString()) };
  // Pause after 45 seconds
  ticket = { ...ticket, slaTimer: pauseTicketSlaTimer(ticket, startMs + 45_000) };
  assert.equal(ticket.slaTimer?.status, 'paused');
  assert.equal(computeTicketSlaElapsedSeconds(ticket, startMs + 300_000), 45);

  // Resume at +5 mins
  ticket = { ...ticket, slaTimer: resumeTicketSlaTimer(ticket, new Date(startMs + 300_000).toISOString()) };
  // 20 seconds after resume -> 65s total
  assert.equal(computeTicketSlaElapsedSeconds(ticket, startMs + 320_000), 65);

  // Complete ticket -> frozen at 65s
  ticket = { ...ticket, slaTimer: completeTicketSlaTimer(ticket, startMs + 320_000) };
  assert.equal(ticket.slaTimer?.status, 'completed');
  assert.equal(computeTicketSlaElapsedSeconds(ticket, startMs + 999_000), 65);
});

test('Return to MM pauses SLA immediately; Supervision approval cancels & restarts from 00:00:00 after MM clarification', () => {
  const startMs = new Date('2026-11-21T09:00:00.000Z').getTime();
  let ticket = makeStubTicket('t-ret-approve', {
    slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', new Date(startMs).toISOString()),
  });

  // 1. Specialist opens ticket and works 300s
  ticket = { ...ticket, slaTimer: startTicketSlaTimer(ticket, 'Ezz Ayman', new Date(startMs).toISOString()) };
  const returnMs = startMs + 300_000;
  assert.equal(computeTicketSlaElapsedSeconds(ticket, returnMs), 300);

  // 2. Specialist returns ticket to MM -> SLA pauses immediately at 300s
  ticket = {
    ...ticket,
    inquiries: [
      {
        id: 'inq-1',
        missingPoints: ['Currency missing'],
        inquiryNotes: 'Need currency',
        sentBy: 'Ezz Ayman',
        sentAt: new Date(returnMs).toISOString(),
        marketManagerName: 'Khaled Farouk',
        marketManagerEmail: 'khaled@nowworld.com',
        status: 'pending_supervision_approval',
      },
    ],
    slaTimer: pauseTicketSlaTimer(ticket, returnMs, 'return_to_mm'),
  };
  assert.equal(isTicketSlaPaused(ticket), true);
  assert.equal(ticket.slaTimer?.pauseReason, 'return_to_mm');
  // Even 10 minutes later, paused SLA stays frozen at 300s (and opening/inspecting does not resume it)
  assert.equal(computeTicketSlaElapsedSeconds(ticket, returnMs + 600_000), 300);
  const blockedOpen = startTicketSlaTimer(ticket, 'Ezz Ayman', new Date(returnMs + 600_000).toISOString());
  assert.equal(blockedOpen.status, 'paused');

  // 3. Sourcing Supervision APPROVES return to MM -> SLA counting is cancelled/reset
  const approveMs = returnMs + 600_000;
  ticket = {
    ...ticket,
    inquiries: [{ ...ticket.inquiries[0], status: 'pending_mm_response', supervisionApprovedBy: 'Yousef Ahmed' }],
    slaTimer: cancelTicketSlaTimer(ticket, new Date(approveMs).toISOString()),
  };
  assert.equal(isTicketSlaCancelled(ticket), true);
  assert.equal(computeTicketSlaElapsedSeconds(ticket, approveMs + 300_000), 0);

  // 4. MM clarifies & Supervision reassigns back to sourcing team -> SLA awaits open at 00:00:00
  const reassignMs = approveMs + 900_000;
  ticket = {
    ...ticket,
    inquiries: [{ ...ticket.inquiries[0], status: 'resolved' }],
    slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', new Date(reassignMs).toISOString()),
  };
  assert.equal(isTicketSlaAwaitingOpen(ticket), true);
  assert.equal(computeTicketSlaElapsedSeconds(ticket, reassignMs + 120_000), 0);

  // 5. Specialist opens clarified ticket -> SLA starts cleanly from the beginning (00:00:00)
  const reopenMs = reassignMs + 120_000;
  ticket = { ...ticket, slaTimer: startTicketSlaTimer(ticket, 'Ezz Ayman', new Date(reopenMs).toISOString()) };
  assert.equal(ticket.slaTimer?.status, 'active');
  assert.equal(ticket.slaTimer?.accumulatedSeconds, 0);
  assert.equal(computeTicketSlaElapsedSeconds(ticket, reopenMs + 25_000), 25);
});

test('Supervision REJECTING return to MM keeps returned-point SLA paused in awaiting_reopen and resumes only when specialist opens ticket again', () => {
  const startMs = new Date('2026-11-21T10:00:00.000Z').getTime();
  let ticket = makeStubTicket('t-ret-reject', {
    slaTimer: createAwaitingOpenSlaState('sourcing_qc', new Date(startMs).toISOString()),
    stage: 'sourcing_qc',
    sourcingQcAgent: 'Farah Sobhy',
  });

  // 1. QC Specialist opens ticket and works 420s (7 mins)
  ticket = { ...ticket, slaTimer: startTicketSlaTimer(ticket, 'Farah Sobhy', new Date(startMs).toISOString()) };
  const returnMs = startMs + 420_000;

  // 2. QC Specialist submits return to MM -> SLA pauses at 420s
  ticket = {
    ...ticket,
    inquiries: [
      {
        id: 'inq-2',
        missingPoints: ['Cancellation tier'],
        inquiryNotes: 'Check peak cancellation',
        sentBy: 'Farah Sobhy',
        sentAt: new Date(returnMs).toISOString(),
        marketManagerName: 'Khaled Farouk',
        marketManagerEmail: 'khaled@nowworld.com',
        status: 'pending_supervision_approval',
      },
    ],
    slaTimer: pauseTicketSlaTimer(ticket, returnMs, 'return_to_mm'),
  };
  assert.equal(computeTicketSlaElapsedSeconds(ticket, returnMs + 120_000), 420);

  // 3. Supervision REJECTS return to MM while specialist is working on another ticket -> awaiting_reopen at 420s
  const rejectMs = returnMs + 180_000;
  ticket = {
    ...ticket,
    inquiries: [{ ...ticket.inquiries[0], status: 'supervision_rejected', supervisionRejectedAt: new Date(rejectMs).toISOString() }],
    slaTimer: prepareTicketSlaAwaitingReopen(ticket, new Date(rejectMs).toISOString()),
  };
  assert.equal(isTicketSlaAwaitingReopen(ticket), true);
  assert.equal(ticket.slaTimer?.accumulatedSeconds, 420);

  // Crucially: 20 minutes pass before specialist finishes other ticket — SLA MUST NOT tick while awaiting_reopen!
  const reopenMs = rejectMs + 1_200_000;
  assert.equal(computeTicketSlaElapsedSeconds(ticket, reopenMs), 420);

  // 4. Specialist opens the rejected ticket again -> SLA continues from returned point (420s) + new elapsed time
  ticket = { ...ticket, slaTimer: startTicketSlaTimer(ticket, 'Farah Sobhy', new Date(reopenMs).toISOString()) };
  assert.equal(ticket.slaTimer?.status, 'active');
  assert.equal(ticket.slaTimer?.accumulatedSeconds, 420);
  assert.equal(isTicketSlaAwaitingReopen(ticket), false);
  // 30 seconds after reopening -> total is 450s (NOT 420 + 1200 + 30!)
  assert.equal(computeTicketSlaElapsedSeconds(ticket, reopenMs + 30_000), 450);
});

