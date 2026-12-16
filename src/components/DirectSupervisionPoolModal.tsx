import React, { useState, useMemo } from 'react';
import { 
  X, 
  Shield, 
  Users2, 
  ArrowRight, 
  Sparkles, 
  Building2, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Scale, 
  Flame, 
  BarChart2, 
  Shuffle, 
  Award,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  MinusCircle,
  Calendar,
  CalendarDays,
  Sun,
  Moon,
  Coffee,
  Check,
  FileSpreadsheet,
  MessageSquare,
  CornerUpLeft,
  Send
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { 
  calculateExpectedTurnaroundHours, 
  getDifficultyTier, 
  calculateSourcingStaffPerformances,
  normalizeDifficulty
} from '../utils/crmLogic.ts';
import {
  getMissingPointsQueueForSupervisionPool,
  RETURN_DECISION_SUPERVISORS,
  getDefaultReturnDecisionSupervisor,
  resolveReturnDecisionSupervisor,
} from '../utils/missingPointsUtils.ts';
import type { ContractPromotionItem, LeavePeriodOption } from '../types/crm.ts';
import { LEAVE_PERIOD_OPTIONS } from '../types/crm.ts';
import { AssignPenaltyModal } from './AssignPenaltyModal.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import { MonthlyShiftCalendarPanel } from './MonthlyShiftCalendarPanel.tsx';
import { canViewQcMistakeAlarms } from '../utils/rolePermissions.ts';
import {
  DEFAULT_TODAY_ISO,
  getDefaultDateForMonth,
  MONTH_OPTIONS,
  stepMonthLabel,
  type MonthlyPlanPattern,
} from '../utils/monthlyShiftCalendar.ts';

interface DirectSupervisionPoolModalProps {
  onClose: () => void;
  onSelectContract?: (id: string) => void;
}

export const DirectSupervisionPoolModal: React.FC<DirectSupervisionPoolModalProps> = ({ 
  onClose,
  onSelectContract
}) => {
  const { 
    contracts, 
    teamMembers, 
    currentUser, 
    assignToSourcing, 
    assignToQC, 
    loginAsStaff,
    penalties,
    stopSells,
    emailTasks,
    attendanceRecords,
    leaveRequests,
    updateStaffLeave,
    monthlyShiftOverrides,
    updateStaffMonthlyDateShifts,
    applyMonthlyShiftPlan,
    supervisionApproveTicketReturn,
    supervisionRejectTicketReturn,
    supervisionReassignReturnedTicket,
    qcMistakeAlarms,
    resolveQcMistakeAlarm,
  } = useCRM();

  // Active supervision sub-tab
  const [activePoolTab, setActivePoolTab] = useState<'data_entry_pool' | 'qc_pool' | 'missing_points_pool' | 'team_capacity' | 'top_achievers' | 'attendance_shifts'>('data_entry_pool');

  // Local state for dropdown assignments: contractId -> { agent: string, difficulty: number, supervisor: string }
  const [assigneeMap, setAssigneeMap] = useState<Record<string, string>>({});
  const [difficultyMap, setDifficultyMap] = useState<Record<string, number>>({});
  const [supervisorMap, setSupervisorMap] = useState<Record<string, string>>({});
  const [approvalRemarksMap, setApprovalRemarksMap] = useState<Record<string, string>>({});
  const [reassignTargetStageMap, setReassignTargetStageMap] = useState<Record<string, 'sourcing_data_entry' | 'sourcing_qc'>>({});
  const [reassignAgentMap, setReassignAgentMap] = useState<Record<string, string>>({});
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [showPenaltyModal, setShowPenaltyModal] = useState<boolean>(false);

  // Sourcing Attendance & Monthly Shift Calendar Planner state (Yousef & Karim)
  const [selectedPoolMonth, setSelectedPoolMonth] = useState<string>('November 2026');
  const [selectedPoolDate, setSelectedPoolDate] = useState<string>(DEFAULT_TODAY_ISO);
  const [selectedMonthlyStaffIds, setSelectedMonthlyStaffIds] = useState<string[]>(['de-1', 'de-2', 'de-3']);
  const [monthlyDutyShift, setMonthlyDutyShift] = useState<MonthlyPlanPattern>('morning');
  const [monthlyWeeksSelected, setMonthlyWeeksSelected] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedLeaveStaffId, setSelectedLeaveStaffId] = useState<string>('de-1');
  const [leavePeriod, setLeavePeriod] = useState<LeavePeriodOption>('1 Day');
  const [leaveReason, setLeaveReason] = useState<string>('Approved personal leave');
  const [leaveStatus, setLeaveStatus] = useState<'active_duty' | 'on_annual_leave' | 'on_sick_leave' | 'emergency_permission'>('on_annual_leave');
  const [leaveReturnDate, setLeaveReturnDate] = useState<string>(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);

  const handleSelectPoolMonth = (nextMonth: string) => {
    setSelectedPoolMonth(nextMonth);
    setSelectedPoolDate(getDefaultDateForMonth(nextMonth, DEFAULT_TODAY_ISO));
  };

  // Sourcing Specialists
  const dataEntrySpecialists = useMemo(
    () => teamMembers.filter((m) => m.role === 'sourcing_data_entry'),
    [teamMembers]
  );

  const qcSpecialists = useMemo(
    () => teamMembers.filter((m) => m.role === 'sourcing_qc'),
    [teamMembers]
  );

  // Tickets awaiting Data Entry distribution (Stage 2: assigned_to_sourcing)
  const pendingDataEntryTickets = useMemo(
    () => contracts.filter((c) => c.stage === 'assigned_to_sourcing'),
    [contracts]
  );

  // Tickets awaiting QC distribution (Stage 4: assigned_to_qc)
  const pendingQcTickets = useMemo(
    () => contracts.filter((c) => c.stage === 'assigned_to_qc'),
    [contracts]
  );

  // Missing Points Supervision Gate Queue
  const missingPointsQueue = useMemo(
    () => getMissingPointsQueueForSupervisionPool(contracts),
    [contracts]
  );

  // Sourcing staff performances with difficulty weighting, stop sell points, and deducted minus points
  const sourcingStaffPerf = useMemo(
    () => calculateSourcingStaffPerformances(teamMembers, contracts, penalties, stopSells || emailTasks),
    [teamMembers, contracts, penalties, stopSells, emailTasks]
  );

  const activeSupervisorName = getDefaultReturnDecisionSupervisor(currentUser.name);
  const showQcMistakeAlarms = canViewQcMistakeAlarms(currentUser);
  const pendingQcAlarms = useMemo(
    () => qcMistakeAlarms.filter((a) => a.status === 'pending_review'),
    [qcMistakeAlarms]
  );

  // Handle assign to data entry
  const handleAssignDataEntry = (contract: ContractPromotionItem) => {
    const isPromo = contract.title === 'Promotion' || contract.contractType.includes('promo') || contract.contractType === 'stay_pay_offer';
    const agent = assigneeMap[contract.id] || dataEntrySpecialists[0]?.name || 'Ezzeldin Ayman Mohammed';
    const diff = normalizeDifficulty(difficultyMap[contract.id] ?? contract.difficultyScore ?? (isPromo ? 3 : 5));
    const supervisor = supervisorMap[contract.id] || (currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');

    assignToSourcing(contract.id, agent, supervisor, diff);
    setSuccessBanner(`Assigned "${contract.title} (${contract.hotelName})" to ${agent} with Difficulty ${diff}/10 by ${supervisor}`);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  // Handle assign to QC
  const handleAssignQC = (contract: ContractPromotionItem) => {
    const agent = assigneeMap[contract.id] || qcSpecialists[0]?.name || 'Farah Sobhy Abdellah';
    const diff = normalizeDifficulty(difficultyMap[contract.id] ?? contract.difficultyScore ?? 5);
    const supervisor = supervisorMap[contract.id] || (currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');

    assignToQC(contract.id, agent, supervisor, diff);
    setSuccessBanner(`Assigned "${contract.title} (${contract.hotelName})" to QC Auditor ${agent} with Difficulty ${diff}/10 by ${supervisor}`);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  // Auto-Balance Workload evenly across active data entry specialists
  const handleAutoBalanceDataEntry = () => {
    if (pendingDataEntryTickets.length === 0) return;
    const activeSpecialists = dataEntrySpecialists.filter(s => s.leaveStatus !== 'yearly_vacation');
    if (activeSpecialists.length === 0) return;

    const supervisor = currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed';
    pendingDataEntryTickets.forEach((ticket, idx) => {
      const assignedSpecialist = activeSpecialists[idx % activeSpecialists.length];
      const defaultDiff = normalizeDifficulty(ticket.difficultyScore || (ticket.contractType.includes('promo') ? 3 : 6));
      assignToSourcing(ticket.id, assignedSpecialist.name, supervisor, defaultDiff);
    });

    setSuccessBanner(`Auto-balanced ${pendingDataEntryTickets.length} tickets across ${activeSpecialists.length} Data Entry Specialists on duty.`);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/60 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        role="dialog"
        aria-label="Direct Supervision Pool"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-purple-100 dark:border-purple-950/80 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white ring-2 ring-white/20 shadow-lg">
              <Shield className="w-6 h-6 text-purple-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-white">
                  Direct Supervision Pool
                </h2>
                <span className="bg-purple-500/30 text-purple-200 text-[10px] font-bold px-2 py-0.5 rounded-full border border-purple-400/30">
                  Youssef Ahmed & Karim Khamis
                </span>
              </div>
              <p className="text-xs text-purple-200/80">
                Sourcing Operations Command: Direct distribution of tickets to Data Entry & QC with 1-10 Difficulty Calibration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Supervisor Persona Switcher */}
            <div className="flex items-center gap-1.5 bg-black/30 p-1 rounded-xl text-xs">
              <span className="text-[10px] text-purple-200 px-1 font-semibold">Active Supervisor:</span>
              <button
                type="button"
                onClick={() => loginAsStaff('lead-1')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                  currentUser.name === 'Youssef Ahmed' || currentUser.name === 'Yousef Ahmed'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-purple-200 hover:text-white'
                }`}
              >
                Youssef Ahmed
              </button>
              <button
                type="button"
                onClick={() => loginAsStaff('lead-2')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                  currentUser.name === 'Karim Khamis'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-purple-200 hover:text-white'
                }`}
              >
                Karim Khamis
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close supervision pool"
              className="p-1.5 rounded-xl hover:bg-white/10 text-purple-200 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Banner */}
        {successBanner && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border-b border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button onClick={() => setSuccessBanner(null)} className="text-emerald-600 hover:text-emerald-800">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* QC Mistake Alarms (Visible strictly to Sourcing Supervision) */}
        {showQcMistakeAlarms && pendingQcAlarms.length > 0 && (
          <div className="px-5 py-3 bg-gradient-to-r from-rose-50 via-red-50 to-rose-100/80 dark:from-rose-950 dark:via-red-950/90 dark:to-rose-900/70 border-b border-rose-300 dark:border-rose-700/70 text-rose-950 dark:text-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-rose-600 dark:bg-rose-500 text-white font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  QC Mistake Alarm
                </span>
                <span className="text-xs font-bold text-rose-900 dark:text-rose-100 tabular-nums">
                  {pendingQcAlarms.length} Data Entry Error(s) Flagged by QC
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPenaltyModal(true)}
                className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-100" />
                <span>Review &amp; Assign Minus Points</span>
              </button>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {pendingQcAlarms.map((alarm) => (
                <div
                  key={alarm.id}
                  className="bg-white/90 dark:bg-slate-900/75 border border-rose-200 dark:border-rose-800/60 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-amber-800 dark:text-amber-300">{alarm.hotelName}</span>
                      <span className="text-slate-600 dark:text-slate-400">({alarm.contractTitle})</span>
                      <span className="text-[10px] bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 px-1.5 py-0.5 rounded font-mono">
                        Data Entry: <strong>{alarm.dataEntryAgentName}</strong>
                      </span>
                    </div>
                    <div className="text-slate-700 dark:text-slate-300 text-[11px] truncate">
                      Flagged by {alarm.flaggedByQcName} &bull; <span className="text-rose-700 dark:text-rose-200 italic">&quot;{alarm.mistakeRemarks}&quot;</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => resolveQcMistakeAlarm(alarm.id, 'dismissed')}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-medium transition cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPenaltyModal(true)}
                      className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3" />
                      <span>Penalize Staff</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation Sub-Tabs Bar */}
        <div className="px-5 py-3 border-b border-purple-100 dark:border-purple-900/60 bg-slate-100/90 dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setActivePoolTab('data_entry_pool')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'data_entry_pool'
                  ? 'bg-purple-600 text-white shadow-md ring-1 ring-purple-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <span>1. Pending Data Entry Pool</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                activePoolTab === 'data_entry_pool'
                  ? 'bg-white text-purple-700'
                  : pendingDataEntryTickets.length > 0 
                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' 
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
              }`}>
                {pendingDataEntryTickets.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePoolTab('qc_pool')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'qc_pool'
                  ? 'bg-cyan-600 text-white shadow-md ring-1 ring-cyan-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <span>2. Pending QC Pool</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                activePoolTab === 'qc_pool'
                  ? 'bg-white text-cyan-700'
                  : pendingQcTickets.length > 0 
                  ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300' 
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
              }`}>
                {pendingQcTickets.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePoolTab('missing_points_pool')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'missing_points_pool'
                  ? 'bg-rose-600 text-white shadow-md ring-1 ring-rose-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>3. Missing Points</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                activePoolTab === 'missing_points_pool'
                  ? 'bg-white text-rose-700'
                  : missingPointsQueue.totalActiveCount > 0 
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' 
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
              }`}>
                {missingPointsQueue.totalActiveCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePoolTab('team_capacity')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'team_capacity'
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Users2 className="w-3.5 h-3.5" />
              <span>4. Sourcing Team Capacity (15)</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePoolTab('top_achievers')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'top_achievers'
                  ? 'bg-amber-600 text-white shadow-md ring-1 ring-amber-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-amber-300" />
              <span>5. Top Achievers & Difficulty Ratings</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePoolTab('attendance_shifts')}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                activePoolTab === 'attendance_shifts'
                  ? 'bg-emerald-600 text-white shadow-md ring-1 ring-emerald-400'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-300" />
              <span>6. Sourcing Attendance & Shift Schedule</span>
            </button>
          </div>

          {activePoolTab === 'data_entry_pool' && pendingDataEntryTickets.length > 1 && (
            <button
              type="button"
              onClick={handleAutoBalanceDataEntry}
              className="mb-1 text-[11px] font-bold bg-purple-100 hover:bg-purple-200 text-purple-700 dark:bg-purple-950 dark:hover:bg-purple-900 dark:text-purple-300 px-2.5 py-1 rounded-xl transition flex items-center gap-1 shadow-2xs"
              title="Automatically distribute pending tickets evenly across active specialists"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Auto-Balance Pool</span>
            </button>
          )}
        </div>

        {/* Tab 1: PENDING DATA ENTRY POOL */}
        {activePoolTab === 'data_entry_pool' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>Section 2: Dispatched by Market Managers &rarr; Awaiting Youssef & Karim Distribution to Data Entry</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {pendingDataEntryTickets.length} Tickets in Pool
              </span>
            </div>

            {pendingDataEntryTickets.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  Data Entry Pool is completely clear!
                </h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  All approached deals have been distributed to the {dataEntrySpecialists.length} Sourcing Data Entry Specialists.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingDataEntryTickets.map((item) => {
                  const isPromo = item.title === 'Promotion' || item.contractType.includes('promo') || item.contractType === 'stay_pay_offer';
                  const currentDiff = normalizeDifficulty(difficultyMap[item.id] ?? item.difficultyScore ?? (isPromo ? 3 : 5));
                  const expectedTurnaround = calculateExpectedTurnaroundHours(currentDiff, isPromo);
                  const diffTier = getDifficultyTier(currentDiff);
                  const selectedAgent = assigneeMap[item.id] || dataEntrySpecialists[0]?.name;
                  const selectedSup = supervisorMap[item.id] || (currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');

                  return (
                    <div 
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-purple-300 dark:hover:border-purple-800 transition"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white shrink-0 ${
                            isPromo ? 'bg-purple-600' : 'bg-blue-600'
                          }`}>
                            {isPromo ? '🎉' : '📄'}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 
                                onClick={() => onSelectContract?.(item.id)}
                                className="font-extrabold text-xs text-slate-900 dark:text-white hover:text-purple-600 cursor-pointer"
                              >
                                {item.title} &bull; {item.hotelName}
                              </h4>
                              <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.2 rounded">
                                {item.destinationCity}, {item.destinationCountry}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Approached by Market Manager <strong>{item.contractingOwner}</strong> &bull; Priority: <strong className="uppercase">{item.priority}</strong>
                            </div>
                          </div>
                        </div>

                        {/* Difficulty and Turnaround preview */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border flex items-center gap-1.5 ${diffTier.badgeClass}`}>
                            <Flame className="w-3.5 h-3.5" />
                            <span>Difficulty: {currentDiff}/10</span>
                            <span className="opacity-80 font-normal">({diffTier.label})</span>
                          </span>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-blue-500" />
                            <span>Expected SLA: {expectedTurnaround}h</span>
                          </span>
                        </div>
                      </div>

                      {/* Distribution Controls (Supervisor + 1-10 Difficulty Dropdown + Assignee) */}
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl">
                        {/* 1. Supervisor Controller */}
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[11px] font-bold text-slate-500">Controller:</span>
                          <select
                            value={selectedSup}
                            onChange={(e) => setSupervisorMap({ ...supervisorMap, [item.id]: e.target.value })}
                            className="bg-slate-50 dark:bg-slate-800 border border-purple-200 dark:border-purple-800 rounded-lg px-2 py-1 text-xs font-bold text-purple-700 dark:text-purple-300"
                          >
                            <option value="Youssef Ahmed">Youssef Ahmed (Sourcing Assistant Manager)</option>
                            <option value="Karim Khamis">Karim Khamis (Supervisor)</option>
                          </select>
                        </div>

                        {/* 2. Difficulty Dropdown 1 to 10 */}
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                            <Flame className="w-3 h-3 text-amber-500" />
                            <span>Level of Difficulty (1-10):</span>
                          </span>

                          <select
                            value={currentDiff}
                            onChange={(e) => setDifficultyMap({ ...difficultyMap, [item.id]: Number(e.target.value) })}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                              let annotation = '';
                              if (val === 1) annotation = ' (Very Easy / Fast Promo)';
                              if (val === 3) annotation = ' (Standard Promo)';
                              if (val === 5) annotation = ' (Moderate Contract)';
                              if (val === 8) annotation = ' (High Complexity / Multi-Meal)';
                              if (val === 10) annotation = ' (Max / Multi-Season Resort)';
                              return (
                                <option key={val} value={val}>
                                  Level {val}{annotation}
                                </option>
                              );
                            })}
                          </select>

                          {/* Quick preset chips */}
                          <div className="hidden lg:flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDifficultyMap({ ...difficultyMap, [item.id]: 2 })}
                              className="text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-1.5 py-0.5 rounded hover:opacity-80"
                            >
                              2 Easy
                            </button>
                            <button
                              type="button"
                              onClick={() => setDifficultyMap({ ...difficultyMap, [item.id]: 5 })}
                              className="text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-1.5 py-0.5 rounded hover:opacity-80"
                            >
                              5 Mod
                            </button>
                            <button
                              type="button"
                              onClick={() => setDifficultyMap({ ...difficultyMap, [item.id]: 8 })}
                              className="text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 rounded hover:opacity-80"
                            >
                              8 High
                            </button>
                            <button
                              type="button"
                              onClick={() => setDifficultyMap({ ...difficultyMap, [item.id]: 10 })}
                              className="text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 px-1.5 py-0.5 rounded hover:opacity-80"
                            >
                              10 Max
                            </button>
                          </div>
                        </div>

                        {/* 3. Assignee Specialist Dropdown & Action */}
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedAgent}
                            onChange={(e) => setAssigneeMap({ ...assigneeMap, [item.id]: e.target.value })}
                            className="bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            {dataEntrySpecialists.map((de) => {
                              const activeCount = contracts.filter(
                                (c) => c.sourcingDataEntryAgent === de.name && (c.stage === 'sourcing_data_entry' || c.stage === 'assigned_to_sourcing' || c.stage === 'revision_needed')
                              ).length;
                              const isBusy = activeCount > 0;
                              return (
                                <option key={de.id} value={de.name}>
                                  {isBusy ? `🔴 Busy (${activeCount} active)` : '🟢 Free (Ready)'} — {de.name} {de.leaveStatus && de.leaveStatus !== 'active_duty' ? `[${de.leaveStatus.replace('_', ' ')}]` : ''}
                                </option>
                              );
                            })}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleAssignDataEntry(item)}
                            className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-3 py-1 rounded-lg text-xs transition flex items-center gap-1.5 shadow-2xs"
                          >
                            <span>Distribute Task</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: PENDING QC POOL */}
        {activePoolTab === 'qc_pool' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>Section 4: Data Entry Completed &rarr; Awaiting Youssef & Karim Assignment to QC Auditor</span>
              <span className="font-bold text-cyan-600 dark:text-cyan-400">
                {pendingQcTickets.length} Tickets in Pool
              </span>
            </div>

            {pendingQcTickets.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  QC Assignment Pool is fully assigned!
                </h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  All contracts completed by Data Entry have been allocated to Quality Control Auditors.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingQcTickets.map((item) => {
                  const isPromo = item.title === 'Promotion' || item.contractType.includes('promo') || item.contractType === 'stay_pay_offer';
                  const currentDiff = normalizeDifficulty(difficultyMap[item.id] ?? item.difficultyScore ?? 5);
                  const expectedTurnaround = calculateExpectedTurnaroundHours(currentDiff, isPromo);
                  const diffTier = getDifficultyTier(currentDiff);
                  const selectedAgent = assigneeMap[item.id] || qcSpecialists[0]?.name;
                  const selectedSup = supervisorMap[item.id] || (currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');

                  return (
                    <div 
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-3 hover:border-cyan-300 dark:hover:border-cyan-800 transition"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-cyan-600 flex items-center justify-center font-bold text-white shrink-0">
                            🛡️
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 
                                onClick={() => onSelectContract?.(item.id)}
                                className="font-extrabold text-xs text-slate-900 dark:text-white hover:text-cyan-600 cursor-pointer"
                              >
                                {item.title} &bull; {item.hotelName}
                              </h4>
                              <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.2 rounded">
                                {item.destinationCity}, {item.destinationCountry}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Loaded by Data Entry: <strong>{item.sourcingDataEntryAgent || 'Specialist'}</strong> &bull; Priority: <strong className="uppercase">{item.priority}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border flex items-center gap-1.5 ${diffTier.badgeClass}`}>
                            <Flame className="w-3.5 h-3.5" />
                            <span>Difficulty: {currentDiff}/10</span>
                          </span>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-cyan-500" />
                            <span>Audit SLA: {Math.max(1, Math.round(expectedTurnaround * 0.4))}h</span>
                          </span>
                        </div>
                      </div>

                      {/* QC Distribution Controls */}
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[11px] font-bold text-slate-500">Controller:</span>
                          <select
                            value={selectedSup}
                            onChange={(e) => setSupervisorMap({ ...supervisorMap, [item.id]: e.target.value })}
                            className="bg-slate-50 dark:bg-slate-800 border border-cyan-200 dark:border-cyan-800 rounded-lg px-2 py-1 text-xs font-bold text-cyan-700 dark:text-cyan-300"
                          >
                            <option value="Youssef Ahmed">Youssef Ahmed</option>
                            <option value="Karim Khamis">Karim Khamis</option>
                          </select>
                        </div>

                        {/* Difficulty rating confirmation */}
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Difficulty (1-10):
                          </span>
                          <select
                            value={currentDiff}
                            onChange={(e) => setDifficultyMap({ ...difficultyMap, [item.id]: Number(e.target.value) })}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                              <option key={val} value={val}>
                                Level {val}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* QC Specialist Dropdown */}
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedAgent}
                            onChange={(e) => setAssigneeMap({ ...assigneeMap, [item.id]: e.target.value })}
                            className="bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            {qcSpecialists.map((qc) => {
                              const activeCount = contracts.filter(
                                (c) => c.sourcingQcAgent === qc.name && (c.stage === 'sourcing_qc' || c.stage === 'assigned_to_qc')
                              ).length;
                              const isBusy = activeCount > 0;
                              return (
                                <option key={qc.id} value={qc.name}>
                                  {isBusy ? `🔴 Busy (${activeCount} active)` : '🟢 Free (Ready)'} — {qc.name} {qc.leaveStatus && qc.leaveStatus !== 'active_duty' ? `[${qc.leaveStatus.replace('_', ' ')}]` : ''}
                                </option>
                              );
                            })}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleAssignQC(item)}
                            className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-3 py-1 rounded-lg text-xs transition flex items-center gap-1.5 shadow-2xs"
                          >
                            <span>Assign QC</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: MISSING POINTS (SUPERVISION RETURN GATE BEFORE ASSIGNING BACK TO MM) */}
        {activePoolTab === 'missing_points_pool' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span>
                Sourcing Supervision Gate: Tickets flagged by Data Entry or QC for missing points must be reviewed &amp; approved by Sourcing Supervision before assigning back to the Market Manager.
              </span>
              <span className="font-bold text-rose-600 dark:text-rose-400">
                {missingPointsQueue.totalActiveCount} Active Inquiries
              </span>
            </div>

            {missingPointsQueue.totalActiveCount === 0 && missingPointsQueue.rejectedReturns.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  Missing Points Pool is completely clear!
                </h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  No returned tickets are currently awaiting Sourcing Supervision approval or Market Manager clarification.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Section 1: Pending Sourcing Supervision Approval BEFORE Assigning Back to MM */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Pending Supervision Approval Before Assigning Back to MM ({missingPointsQueue.pendingApproval.length})</span>
                    </h4>
                  </div>

                  {missingPointsQueue.pendingApproval.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 text-center">
                      No tickets currently waiting for Sourcing Supervision return approval.
                    </div>
                  ) : (
                    missingPointsQueue.pendingApproval.map(({ contract, inquiry }) => (
                      <div
                        key={inquiry.id}
                        className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border-2 border-rose-200 dark:border-rose-900/70 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                Needs Supervision Approval
                              </span>
                              <button
                                type="button"
                                onClick={() => onSelectContract?.(contract.id)}
                                className="font-extrabold text-xs text-slate-900 dark:text-white hover:text-rose-600 cursor-pointer text-left"
                              >
                                {contract.title} &bull; {contract.hotelName}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              Flagged by <strong>{inquiry.sentBy}</strong> &bull; Target MM: <strong className="text-slate-800 dark:text-slate-200">{contract.contractingOwner}</strong> &bull; {contract.destinationCity}, {contract.destinationCountry}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {onSelectContract && (
                              <button
                                type="button"
                                onClick={() => onSelectContract(contract.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-rose-400 cursor-pointer"
                              >
                                Open Ticket
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/70 dark:border-rose-900/50 space-y-1.5 text-xs">
                          <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                            Missing Points: {inquiry.missingPoints.join(' | ')}
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 italic">
                            "{inquiry.inquiryNotes}"
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Approved / Rejected By:</span>
                            <select
                              value={resolveReturnDecisionSupervisor(supervisorMap[inquiry.id], activeSupervisorName)}
                              onChange={(e) => setSupervisorMap({ ...supervisorMap, [inquiry.id]: e.target.value })}
                              aria-label={`Assign supervisor for ${contract.hotelName}`}
                              className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-lg px-2 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300"
                            >
                              {RETURN_DECISION_SUPERVISORS.map((sup) => (
                                <option key={sup} value={sup}>
                                  {sup}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            value={approvalRemarksMap[inquiry.id] || ''}
                            onChange={(e) => setApprovalRemarksMap({ ...approvalRemarksMap, [inquiry.id]: e.target.value })}
                            placeholder="Optional supervision instruction or rejection reason..."
                            className="flex-1 min-w-[200px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const approver = resolveReturnDecisionSupervisor(supervisorMap[inquiry.id], activeSupervisorName);
                              supervisionApproveTicketReturn(
                                contract.id,
                                inquiry.id,
                                approver,
                                approvalRemarksMap[inquiry.id]?.trim()
                              );
                              setSuccessBanner(`Approved by ${approver}: "${contract.hotelName}" assigned back and alert dispatched to Market Manager ${contract.contractingOwner}.`);
                              setTimeout(() => setSuccessBanner(null), 4500);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Approve &amp; Assign Back to MM</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const rejector = resolveReturnDecisionSupervisor(supervisorMap[inquiry.id], activeSupervisorName);
                              supervisionRejectTicketReturn(
                                contract.id,
                                inquiry.id,
                                rejector,
                                approvalRemarksMap[inquiry.id]?.trim() || 'Resolved internally by Sourcing Supervision — no MM return needed.'
                              );
                              setSuccessBanner(`Rejected by ${rejector}: Return request for "${contract.hotelName}" declined and kept in Sourcing.`);
                              setTimeout(() => setSuccessBanner(null), 4000);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                          >
                            Reject Return
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Section 2: MM Responded -> Ready for Supervision Reassignment */}
                {missingPointsQueue.pendingReassign.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CornerUpLeft className="w-4 h-4" />
                      <span>MM Responded &mdash; Ready for Supervision Reassignment ({missingPointsQueue.pendingReassign.length})</span>
                    </h4>
                    {missingPointsQueue.pendingReassign.map(({ contract, inquiry }) => {
                      const targetStage = reassignTargetStageMap[inquiry.id] || 'sourcing_data_entry';
                      const agentList = targetStage === 'sourcing_qc' ? qcSpecialists : dataEntrySpecialists;
                      const chosenAgent = reassignAgentMap[inquiry.id] || (targetStage === 'sourcing_qc' ? contract.sourcingQcAgent : contract.sourcingDataEntryAgent) || agentList[0]?.name || 'Ezz Ayman';

                      return (
                        <div
                          key={inquiry.id}
                          className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                {contract.title} &bull; {contract.hotelName}
                              </span>
                              <span className="text-[11px] text-slate-500 block">
                                MM Feedback by <strong>{contract.contractingOwner}</strong>: "{inquiry.mmResponseNotes}"
                              </span>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              MM Clarification Received
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={targetStage}
                              onChange={(e) => setReassignTargetStageMap({ ...reassignTargetStageMap, [inquiry.id]: e.target.value as 'sourcing_data_entry' | 'sourcing_qc' })}
                              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                            >
                              <option value="sourcing_data_entry">Reassign to Data Entry (L1)</option>
                              <option value="sourcing_qc">Reassign to Quality Control (L2)</option>
                            </select>
                            <select
                              value={chosenAgent}
                              onChange={(e) => setReassignAgentMap({ ...reassignAgentMap, [inquiry.id]: e.target.value })}
                              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              {agentList.map((m) => (
                                <option key={m.id} value={m.name}>{m.name}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                supervisionReassignReturnedTicket(
                                  contract.id,
                                  inquiry.id,
                                  chosenAgent,
                                  targetStage,
                                  activeSupervisorName
                                );
                                setSuccessBanner(`Reassigned "${contract.hotelName}" to ${chosenAgent} (${targetStage === 'sourcing_qc' ? 'QC' : 'Data Entry'}).`);
                                setTimeout(() => setSuccessBanner(null), 4000);
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1"
                            >
                              <span>Reassign Ticket</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Section 3: Supervision-Approved & Assigned Back to MM (Awaiting MM Response) */}
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-500" />
                    <span>Assigned Back to MM &mdash; Awaiting Clarification ({missingPointsQueue.awaitingMmResponse.length})</span>
                  </h4>

                  {missingPointsQueue.awaitingMmResponse.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 text-center">
                      No supervision-approved tickets currently waiting on Market Manager response.
                    </div>
                  ) : (
                    missingPointsQueue.awaitingMmResponse.map(({ contract, inquiry }) => (
                      <div
                        key={inquiry.id}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                {contract.title} &bull; {contract.hotelName}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                Approved by {inquiry.supervisionApprovedBy}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                Returned to MM: {contract.contractingOwner}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Approved by <strong>{inquiry.supervisionApprovedBy}</strong>
                              {inquiry.supervisionApprovedAt && (
                                <> &bull; {new Date(inquiry.supervisionApprovedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</>
                              )}
                              {' '}&bull; {inquiry.missingPoints.join('; ')}
                            </div>
                          </div>

                          {onSelectContract && (
                            <button
                              type="button"
                              onClick={() => onSelectContract(contract.id)}
                              className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Inspect Inquiry
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                          "{inquiry.inquiryNotes}"
                        </p>
                        {inquiry.supervisionRemarks && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 rounded-lg px-2.5 py-1.5">
                            <strong>Supervision Note:</strong> {inquiry.supervisionRemarks}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Section 4: Supervision Rejected Returns */}
                {missingPointsQueue.rejectedReturns.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <MinusCircle className="w-4 h-4 text-rose-500" />
                      <span>Rejected Returns &mdash; Kept in Sourcing ({missingPointsQueue.rejectedReturns.length})</span>
                    </h4>
                    {missingPointsQueue.rejectedReturns.map(({ contract, inquiry }) => {
                      const rejectedBy = resolveReturnDecisionSupervisor(inquiry.supervisionRejectedBy);
                      return (
                        <div
                          key={inquiry.id}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                  {contract.title} &bull; {contract.hotelName}
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                  Rejected by {rejectedBy}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Requested by <strong>{inquiry.sentBy}</strong>
                                {inquiry.supervisionRejectedAt && (
                                  <> &bull; {new Date(inquiry.supervisionRejectedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</>
                                )}
                              </div>
                            </div>
                            {onSelectContract && (
                              <button
                                type="button"
                                onClick={() => onSelectContract(contract.id)}
                                className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Inspect Inquiry
                              </button>
                            )}
                          </div>
                          {inquiry.supervisionRejectionRemarks && (
                            <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 rounded-lg px-2.5 py-1.5">
                              <strong>Rejection Reason ({rejectedBy}):</strong> {inquiry.supervisionRejectionRemarks}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: SOURCING TEAM CAPACITY (15 Specialists) */}
        {activePoolTab === 'team_capacity' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Level 1: {dataEntrySpecialists.length} Data Entry Specialists (Live Queue & Capacity)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {dataEntrySpecialists.map((de) => {
                  const activeCount = contracts.filter(c => c.sourcingDataEntryAgent === de.name && c.stage === 'sourcing_data_entry').length;
                  const completedCount = contracts.filter(c => (c.sourcingDataEntryAgent === de.name || c.dataEntry.loadedBy === de.name) && ['sourcing_qc', 'live_on_platform'].includes(c.stage)).length;

                  return (
                    <div 
                      key={de.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <StaffAvatar name={de.name} role={de.role} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {de.name}
                            </h4>
                            <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full flex items-center gap-1 ${
                              activeCount > 0 
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${activeCount > 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                              <span>{activeCount > 0 ? 'Busy' : 'Free'}</span>
                            </span>
                          </div>
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded inline-block mt-0.5 ${
                            de.leaveStatus === 'active_duty' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                            {(de.leaveStatus || 'active_duty').replace('_', ' ')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="text-[10px] text-slate-400">Loading Active</div>
                          <div className={`font-extrabold ${activeCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{activeCount} items</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-slate-400">Completed</div>
                          <div className="font-extrabold text-emerald-600">{completedCount} items</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Level 2: {qcSpecialists.length} Quality Control Specialists
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {qcSpecialists.map((qc) => {
                  const activeAudits = contracts.filter(c => c.sourcingQcAgent === qc.name && c.stage === 'sourcing_qc').length;
                  const liveApproved = contracts.filter(c => (c.sourcingQcAgent === qc.name || c.qcAudit.qcAgent === qc.name) && c.stage === 'live_on_platform').length;

                  return (
                    <div 
                      key={qc.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <StaffAvatar name={qc.name} role={qc.role} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {qc.name}
                            </h4>
                            <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full flex items-center gap-1 ${
                              activeAudits > 0 
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${activeAudits > 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                              <span>{activeAudits > 0 ? 'Busy' : 'Free'}</span>
                            </span>
                          </div>
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300 inline-block mt-0.5">
                            QC Auditor
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="text-[10px] text-slate-400">Auditing Now</div>
                          <div className={`font-extrabold ${activeAudits > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{activeAudits} items</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-slate-400">Set LIVE</div>
                          <div className="font-extrabold text-emerald-600">{liveApproved} items</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: TOP ACHIEVERS & DIFFICULTY RATINGS */}
        {activePoolTab === 'top_achievers' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-blue-500/10 border border-amber-200 dark:border-amber-800/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>Difficulty-Weighted Top Achievers Leaderboard (1 to 10 Scale)</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  Performance is calculated via <strong>Difficulty ratings (1 to 10)</strong> on assigned tasks + <strong>Stop Sell actions</strong> (+1 point per 10 actions), with <strong>Minus points (-1 to -30)</strong> deducted for mistakes assigned by Sourcing Leadership (Youssef Ahmed & Karim Khamis).
                </p>
              </div>

              {/* Sourcing Leadership: Assign Minus Points Button */}
              <button
                type="button"
                onClick={() => setShowPenaltyModal(true)}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 shrink-0 shadow-xs transition"
                title="Authority: Youssef Ahmed & Karim Khamis to assign minus points (-1 to -30) for mistakes"
              >
                <ShieldAlert className="w-4 h-4 text-rose-200" />
                <span>Assign Minus Points</span>
              </button>
            </div>

            {/* TWO OFFICIAL TOP ACHIEVERS CARDS: 1 FOR DATA ENTRY & 1 FOR QC */}
            {(() => {
              const topDataEntry = sourcingStaffPerf.find((s) => s.roleType === 'data_entry' && s.isTopAchiever);
              const topQc = sourcingStaffPerf.find((s) => s.roleType === 'qc' && s.isTopAchiever);

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Top Achiever: Data Entry Team */}
                  {topDataEntry && (
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-amber-500/5 border-2 border-amber-300 dark:border-amber-700 shadow-sm relative overflow-hidden">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <StaffAvatar name={topDataEntry.name} role="sourcing_data_entry" size="xl" />
                            <span className="absolute -bottom-1 -right-1 text-base">🏆</span>
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-900 px-2 py-0.5 rounded-md">
                                Top Achiever &bull; Data Entry
                              </span>
                            </div>
                            <h4 className="text-base font-black text-slate-900 dark:text-white mt-1">
                              {topDataEntry.name}
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              {topDataEntry.title}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                            {topDataEntry.totalPerformanceScore} <span className="text-xs font-semibold text-slate-400">pts</span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">Highest Score</span>
                        </div>
                      </div>

                      {/* Score Breakdown */}
                      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-amber-200 dark:border-amber-800/60 text-center">
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Difficulty Pts</span>
                          <span className="font-extrabold text-xs text-purple-600 dark:text-purple-400">
                            +{topDataEntry.totalDifficultyPoints}
                          </span>
                        </div>
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Stop-Sell Bonus</span>
                          <span className="font-extrabold text-xs text-emerald-600">
                            +{topDataEntry.stopSellPoints} ({topDataEntry.stopSellActionsHandled || 0} actions)
                          </span>
                        </div>
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Minus Points</span>
                          <span className="font-extrabold text-xs text-rose-600">
                            {topDataEntry.penaltiesTotal > 0 ? `-${topDataEntry.penaltiesTotal}` : '0'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Top Achiever: Quality Control Team */}
                  {topQc && (
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/15 via-cyan-500/10 to-indigo-500/5 border-2 border-indigo-300 dark:border-indigo-700 shadow-sm relative overflow-hidden">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <StaffAvatar name={topQc.name} role="sourcing_qc" size="xl" />
                            <span className="absolute -bottom-1 -right-1 text-base">🏆</span>
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500 text-white px-2 py-0.5 rounded-md">
                                Top Achiever &bull; Quality Control
                              </span>
                            </div>
                            <h4 className="text-base font-black text-slate-900 dark:text-white mt-1">
                              {topQc.name}
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              {topQc.title}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                            {topQc.totalPerformanceScore} <span className="text-xs font-semibold text-slate-400">pts</span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">Highest Score</span>
                        </div>
                      </div>

                      {/* Score Breakdown */}
                      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-indigo-200 dark:border-indigo-800/60 text-center">
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Difficulty Pts</span>
                          <span className="font-extrabold text-xs text-purple-600 dark:text-purple-400">
                            +{topQc.totalDifficultyPoints}
                          </span>
                        </div>
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Stop-Sell Bonus</span>
                          <span className="font-extrabold text-xs text-emerald-600">
                            +{topQc.stopSellPoints} ({topQc.stopSellActionsHandled || 0} actions)
                          </span>
                        </div>
                        <div className="bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
                          <span className="text-[10px] text-slate-400 block font-medium">Minus Points</span>
                          <span className="font-extrabold text-xs text-rose-600">
                            {topQc.penaltiesTotal > 0 ? `-${topQc.penaltiesTotal}` : '0'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[750px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3 w-12 text-center">Rank</th>
                    <th className="py-2.5 px-3">Staff Specialist</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Avg Diff (1-10)</th>
                    <th className="py-2.5 px-3">Diff Points</th>
                    <th className="py-2.5 px-3">Stop-Sell (+1/10)</th>
                    <th className="py-2.5 px-3 text-rose-600">Minus Points</th>
                    <th className="py-2.5 px-3">Speed</th>
                    <th className="py-2.5 px-3 text-right">Net Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sourcingStaffPerf.map((staff, idx) => {
                    const isMedal = idx < 3;
                    const medalEmoji = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;

                    return (
                      <tr 
                        key={staff.memberId}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition ${
                          staff.isTopAchiever ? 'bg-amber-50/30 dark:bg-amber-950/20 font-semibold' : isMedal ? 'bg-slate-50/50 dark:bg-slate-800/50' : ''
                        }`}
                      >
                        <td className="py-3 px-3 text-center text-sm font-extrabold">
                          {medalEmoji}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <StaffAvatar 
                              name={staff.name} 
                              role={staff.roleType === 'data_entry' ? 'sourcing_data_entry' : 'sourcing_qc'} 
                              size="xs" 
                            />
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {staff.name}
                              </span>
                              {staff.isTopAchiever && (
                                <span className="ml-2 text-[9px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-extrabold px-1.5 py-0.2 rounded border border-amber-300">
                                  Top Achiever ({staff.roleType === 'data_entry' ? 'Data Entry' : 'QC'})
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500 capitalize">
                          {staff.roleType === 'data_entry' ? 'Data Entry (L1)' : 'Quality Control (L2)'}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-extrabold text-slate-800 dark:text-slate-200">
                            {staff.avgDifficultyHandled} / 10
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                            +{staff.totalDifficultyPoints}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="text-emerald-600 font-bold">
                            +{staff.stopSellPoints} <span className="text-[10px] text-slate-400">({staff.stopSellActionsHandled || 0})</span>
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {staff.penaltiesTotal > 0 ? (
                            <span className="font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/70 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-900">
                              -{staff.penaltiesTotal} pts
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-0.5 text-[11px]">
                            {staff.slaTurnaroundEfficiency}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-black text-sm text-slate-900 dark:text-white">
                            {staff.totalPerformanceScore}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 5: SOURCING ATTENDANCE & SHIFT SCHEDULE PLANNER (Yousef & Karim) */}
        {activePoolTab === 'attendance_shifts' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Header / Notice */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-200 dark:border-emerald-800/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2 py-0.5 rounded-md">
                    Sourcing Leadership Authority
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    Youssef Ahmed &bull; Karim Khamis
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-600" />
                  <span>Sourcing Monthly Shift Schedule &amp; Calendar Planner</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  Plan and assign monthly shifts across the calendar for all {dataEntrySpecialists.length + qcSpecialists.length} sourcing specialists ({dataEntrySpecialists.length} Data Entry + {qcSpecialists.length} QC). Shifts operate at <strong>08:30 – 17:30</strong> (Morning) and <strong>13:00 – 22:00</strong> (Evening) with standard Weekend Off on <strong>Friday &amp; Saturday</strong>.
                </p>
              </div>

              {/* Month Cycle Selector */}
              <div className="flex items-center gap-1.5 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectPoolMonth(stepMonthLabel(selectedPoolMonth, -1))}
                  aria-label="Previous pool schedule month"
                  className="px-2 py-1 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  &lsaquo;
                </button>
                <select
                  value={selectedPoolMonth}
                  onChange={(e) => handleSelectPoolMonth(e.target.value)}
                  aria-label="Select pool schedule month"
                  className="bg-transparent text-xs font-extrabold text-slate-900 dark:text-white px-2 py-1 focus:outline-none cursor-pointer"
                >
                  {(MONTH_OPTIONS.includes(selectedPoolMonth as typeof MONTH_OPTIONS[number])
                    ? MONTH_OPTIONS
                    : [...MONTH_OPTIONS, selectedPoolMonth]
                  ).map((m) => (
                    <option key={m} value={m} className="bg-slate-900 text-white">
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleSelectPoolMonth(stepMonthLabel(selectedPoolMonth, 1))}
                  aria-label="Next pool schedule month"
                  className="px-2 py-1 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  &rsaquo;
                </button>
              </div>
            </div>

            {/* Schedule Notice */}
            {scheduleNotice && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold rounded-xl flex items-center justify-between">
                <span>{scheduleNotice}</span>
                <button onClick={() => setScheduleNotice(null)} className="text-emerald-600 hover:text-emerald-800">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Shift Duty Summary Metrics */}
            {(() => {
              const allSourcing = [...dataEntrySpecialists, ...qcSpecialists];
              const morningCount = allSourcing.filter(
                (s) =>
                  !s.dutyShift?.includes('13:00') &&
                  s.shiftStartTime !== '01:00 PM' &&
                  s.shiftStartTime !== '13:00' &&
                  (s.leaveStatus === 'active_duty' || !s.leaveStatus)
              ).length;
              const eveningCount = allSourcing.filter(
                (s) =>
                  (s.dutyShift?.includes('13:00') || s.shiftStartTime === '01:00 PM' || s.shiftStartTime === '13:00') &&
                  (s.leaveStatus === 'active_duty' || !s.leaveStatus)
              ).length;
              const onLeaveCount = allSourcing.filter((s) => s.leaveStatus && s.leaveStatus !== 'active_duty').length;

              return (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-300 dark:border-amber-700/50 flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950">
                      <Sun className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400">Shift 1 (08:30 - 17:30)</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white">{morningCount} Specialists</div>
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">Morning Sourcing Duty</div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-300 dark:border-indigo-700/50 flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-600 text-white">
                      <Moon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400">Shift 2 (13:00 - 22:00)</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white">{eveningCount} Specialists</div>
                      <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">Evening Sourcing Duty</div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-300 dark:border-purple-700/50 flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-purple-600 text-white">
                      <Coffee className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400">Weekend Off Duty</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white">Friday &amp; Saturday</div>
                      <div className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">Standard Scheduled Off</div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-300 dark:border-rose-700/50 flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-rose-600 text-white">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400">Staff On Leave / Off</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white">{onLeaveCount} Specialists</div>
                      <div className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">Vacation / Permission</div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* SECTION 1: MONTHLY SOURCING DUTY PLANNER & INTERACTIVE CALENDAR */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Monthly Sourcing Duty Assignment &bull; Multi-Staff Planner
                    </h4>
                    <span className="text-[10px] bg-emerald-600 text-white font-extrabold px-2 py-0.5 rounded-full uppercase">
                      Monthly Schedule
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Assign multiple staff members simultaneously across {selectedPoolMonth} (full month or rotational weeks) and inspect every day on the calendar below.
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                  Planning Month: {selectedPoolMonth}
                </span>
              </div>

              {/* Monthly Duty Multi-Staff Selector & Controls */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">1. Select Staff Members:</span>
                    <button
                      type="button"
                      onClick={() => setSelectedMonthlyStaffIds([...dataEntrySpecialists, ...qcSpecialists].map((s) => s.id))}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
                    >
                      All {dataEntrySpecialists.length + qcSpecialists.length} Sourcing Staff
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMonthlyStaffIds(dataEntrySpecialists.map((s) => s.id))}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-blue-50 hover:bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800 transition cursor-pointer"
                    >
                      Data Entry ({dataEntrySpecialists.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMonthlyStaffIds(qcSpecialists.map((s) => s.id))}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 transition cursor-pointer"
                    >
                      QC Auditors ({qcSpecialists.length})
                    </button>
                    {selectedMonthlyStaffIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedMonthlyStaffIds([])}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <span className="text-xs font-bold text-[#8c6910] dark:text-[#DFB746] bg-[#C59B27]/15 dark:bg-[#C59B27]/20 border border-[#C59B27]/40 px-2.5 py-0.5 rounded-lg">
                    {selectedMonthlyStaffIds.length} Staff Selected
                  </span>
                </div>

                {/* Multi-Staff Selection Checkbox Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {[...dataEntrySpecialists, ...qcSpecialists].map((m) => {
                    const isSelected = selectedMonthlyStaffIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedMonthlyStaffIds((prev) =>
                            prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                          );
                        }}
                        className={`p-1.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer text-xs ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500 text-slate-900 dark:text-white font-extrabold shadow-2xs'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="rounded accent-emerald-600 w-3 h-3 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 truncate">
                          <span className="truncate block font-bold text-[11px]">{m.name}</span>
                          <span className="text-[9px] text-slate-400 block">{m.role === 'sourcing_data_entry' ? 'DE' : 'QC'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 2. Duty Shift & Target Weeks Selection */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      2. Monthly Duty Shift Pattern:
                    </label>
                    <select
                      value={monthlyDutyShift}
                      onChange={(e) => setMonthlyDutyShift(e.target.value as MonthlyPlanPattern)}
                      className="w-full text-xs font-bold p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="morning">Month-Long Morning Duty (08:30 – 17:30)</option>
                      <option value="evening">Month-Long Evening Duty (13:00 – 22:00)</option>
                      <option value="rotational">Rotational Shift (Weeks 1/3 Morning · Weeks 2/4 Evening)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      3. Target Weeks in {selectedPoolMonth}:
                    </label>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {[1, 2, 3, 4, 5].map((wk) => {
                        const isWkSelected = monthlyWeeksSelected.includes(wk);
                        return (
                          <button
                            key={wk}
                            type="button"
                            onClick={() => {
                              setMonthlyWeeksSelected((prev) =>
                                prev.includes(wk) ? prev.filter((w) => w !== wk) : [...prev, wk].sort()
                              );
                            }}
                            className={`flex-1 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer ${
                              isWkSelected
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            W{wk}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedMonthlyStaffIds.length === 0) {
                          setScheduleNotice('Please select at least one staff member.');
                          return;
                        }
                        if (monthlyWeeksSelected.length === 0) {
                          setScheduleNotice('Please select at least one week in the month.');
                          return;
                        }
                        applyMonthlyShiftPlan(
                          selectedMonthlyStaffIds,
                          selectedPoolMonth,
                          monthlyDutyShift,
                          monthlyWeeksSelected
                        );
                        setScheduleNotice(
                          `Assigned ${monthlyDutyShift.toUpperCase()} Monthly Duty for ${selectedPoolMonth} (weeks ${monthlyWeeksSelected.join(', ')}) to ${selectedMonthlyStaffIds.length} sourcing staff simultaneously.`
                        );
                        setTimeout(() => setScheduleNotice(null), 5000);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Apply Monthly Shift Calendar ({selectedMonthlyStaffIds.length} Staff)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Interactive Monthly Shift Calendar + Full-Month Matrix */}
              <MonthlyShiftCalendarPanel
                members={[...dataEntrySpecialists, ...qcSpecialists]}
                leaveRequests={leaveRequests || []}
                monthlyShiftOverrides={monthlyShiftOverrides || {}}
                attendanceRecords={attendanceRecords || []}
                selectedMonth={selectedPoolMonth}
                onSelectMonth={handleSelectPoolMonth}
                selectedDate={selectedPoolDate}
                onSelectDate={setSelectedPoolDate}
                canManageSchedules={true}
                selectedStaffIds={selectedMonthlyStaffIds}
                onToggleSelectStaff={(staffId) => {
                  setSelectedMonthlyStaffIds((prev) =>
                    prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
                  );
                }}
                onSelectAllVisible={() => {
                  const allIds = [...dataEntrySpecialists, ...qcSpecialists].map((s) => s.id);
                  setSelectedMonthlyStaffIds((prev) =>
                    prev.length === allIds.length ? [] : allIds
                  );
                }}
                onApplyDateShift={(memberIds, isoDates, shiftCode) =>
                  updateStaffMonthlyDateShifts(memberIds, isoDates, shiftCode)
                }
                accent="emerald"
                title="Sourcing Monthly Shift Calendar"
                subtitle="View and customize daily sourcing shift assignments across the entire month."
              />
            </div>

            {/* SECTION 2: LEAVE PERIOD POSSIBILITY DROPDOWN & MANAGEMENT */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-slate-50 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4 text-amber-600 shrink-0" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Leave Period Possibility & Absence Management (Sourcing Team)
                </h4>
              </div>
              <p className="text-[11px] text-slate-500">
                Configure leave periods ranging from 1/4 day permissions up to 30 days annual leaves for any sourcing staff member.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
                {/* 1. Staff Specialist */}
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Sourcing Staff
                  </label>
                  <select
                    value={selectedLeaveStaffId}
                    onChange={(e) => setSelectedLeaveStaffId(e.target.value)}
                    aria-label="Select staff member for leave configuration"
                    className="w-full text-xs font-bold p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <optgroup label={`Data Entry (${dataEntrySpecialists.length})`}>
                      {dataEntrySpecialists.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </optgroup>
                    <optgroup label={`Quality Control (${qcSpecialists.length})`}>
                      {qcSpecialists.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* 2. Leave Period Possibility Dropdown (User explicit requirement) */}
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Leave Period Possibility
                  </label>
                  <select
                    value={leavePeriod}
                    onChange={(e) => setLeavePeriod(e.target.value as LeavePeriodOption)}
                    aria-label="Select leave period duration"
                    className="w-full text-xs font-bold p-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white ring-1 ring-emerald-500/30"
                  >
                    {LEAVE_PERIOD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Leave Status Type */}
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Leave Type
                  </label>
                  <select
                    value={leaveStatus}
                    onChange={(e) => setLeaveStatus(e.target.value as any)}
                    aria-label="Select leave category"
                    className="w-full text-xs font-bold p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="on_annual_leave">Annual Leave</option>
                    <option value="on_sick_leave">Sick Leave</option>
                    <option value="emergency_permission">Emergency Permission</option>
                    <option value="active_duty">Return to Active Duty</option>
                  </select>
                </div>

                {/* 4. Return Date */}
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Expected Return Date
                  </label>
                  <input
                    type="date"
                    value={leaveReturnDate}
                    onChange={(e) => setLeaveReturnDate(e.target.value)}
                    aria-label="Expected return to work date"
                    className="w-full text-xs font-bold p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>

                {/* 5. Action Button */}
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      const staff = teamMembers.find(m => m.id === selectedLeaveStaffId);
                      const staffName = staff?.name || 'Staff Specialist';
                      updateStaffLeave(selectedLeaveStaffId, leaveStatus, leaveReturnDate, leavePeriod, leaveReason);
                      setScheduleNotice(`Updated Leave for ${staffName}: ${leavePeriod} (${leaveStatus.replace('_', ' ')}) until ${leaveReturnDate}`);
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Leave</span>
                  </button>
                </div>
              </div>

              {/* Remarks/Reason */}
              <div className="pt-2">
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Leave Remarks / Supervisor Notes
                </label>
                <input
                  type="text"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="e.g., Annual vacation approval, doctor appointment, emergency family permission"
                  className="w-full text-xs p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400"
                />
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-purple-600" />
            <span>Direct Supervision Pool &bull; Supervised by Youssef Ahmed and Karim Khamis</span>
          </div>
          <button
            onClick={onClose}
            className="font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Close Supervision Pool
          </button>
        </div>
      </div>

      {/* Sourcing Leadership: Assign Minus Points Modal */}
      {showPenaltyModal && (
        <AssignPenaltyModal
          isOpen={showPenaltyModal}
          onClose={() => setShowPenaltyModal(false)}
        />
      )}
    </div>
  );
};
