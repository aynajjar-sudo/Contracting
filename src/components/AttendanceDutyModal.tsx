import React, { useEffect, useState } from 'react';
import { 
  X, 
  Clock, 
  Calendar, 
  ShieldCheck, 
  Smartphone, 
  Monitor, 
  CheckCircle2, 
  AlertCircle, 
  Building2, 
  Users, 
  Sparkles,
  Download,
  ArrowRightLeft,
  CalendarDays,
  Check,
  UserCheck,
  UserX,
  FileSpreadsheet,
  AlertTriangle,
  BadgeAlert,
  Mail,
  Lock,
  RotateCcw
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { LEAVE_PERIOD_OPTIONS, type ShiftSwapRequest, type ShiftSwapStatus, type TeamMember } from '../types/crm.ts';
import { StaffAvatar } from './StaffAvatar.tsx';
import { DropdownYearCalendar } from './DropdownYearCalendar.tsx';
import {
  canControlOnMailDuty,
  canEditShiftOrLeaveStatus,
  canManageTeamSchedules,
  canParticipateInShiftSwap,
  canRespondAsSwapColleague,
  canAuthorizeSwapAsSupervisor,
  canApproveOrRejectLeaveRequest,
  canApproveOrRejectLeaveRecall,
  canRecallLeaveRequest,
  canViewTeamLeaveSummary,
  canViewShiftSwapQueue,
  canViewAttendanceLog,
  getAttendanceLogScopeLabel,
  getVisibleAttendanceRecords,
  getVisibleDutyScheduleMembers,
  getVisibleShiftSwapRequests,
  getVisibleLeaveRequests,
  isMarketManagerOnly,
  isPersonalDutyScope,
  isSamePermissionUser,
  isSourcingTeamMemberOnly,
  isSourcingSupervisionOnly,
  isHeadOfContractingOnly,
} from '../utils/rolePermissions.ts';
import {
  formatLeaveDays,
  getMemberLeaveSnapshot,
  parseLeavePeriodDays,
  roundToQuarter,
} from '../utils/leaveBalanceUtils.ts';
import { TeamLeaveBalanceEditor } from './TeamLeaveBalanceEditor.tsx';
import { TeamLeaveSummaryModal } from './TeamLeaveSummaryModal.tsx';
import { MonthlyShiftCalendarPanel } from './MonthlyShiftCalendarPanel.tsx';
import {
  buildMonthlyShiftCalendar,
  DEFAULT_TODAY_ISO,
  getDefaultDateForMonth,
  MONTH_OPTIONS,
  parseMonthLabel,
  stepMonthLabel,
  type MonthlyPlanPattern,
} from '../utils/monthlyShiftCalendar.ts';
import {
  formatAgentOnMailWindows,
  formatSlotDuration,
  getAgentOnMailSlots,
  getDefaultHourlyWindowForShift,
  getShiftTimeOptions,
  timeStringToMinutes,
  validateOnMailHourlySlot,
} from '../utils/onMailSchedule.ts';

interface AttendanceDutyModalProps {
  isOpen?: boolean;
  onClose: () => void;
  initialTab?: 'schedule' | 'swaps' | 'leave' | 'clockin';
}

export const AttendanceDutyModal: React.FC<AttendanceDutyModalProps> = ({
  isOpen = true,
  onClose,
  initialTab = 'schedule',
}) => {
  const { 
    currentUser, 
    teamMembers, 
    roster,
    rotateStopSellDuty,
    removeOnMailAssignment,
    attendanceRecords, 
    isWeekendOrHoliday,
    setIsWeekendOrHoliday,
    shiftSwapRequests,
    requestShiftSwap,
    respondToShiftSwapAsColleague,
    respondToShiftSwapAsSupervisor,
    updateStaffLeave,
    updateStaffShiftSchedule,
    monthlyShiftOverrides,
    updateStaffMonthlyDateShifts,
    applyMonthlyShiftPlan,
    leaveRequests,
    submitLeaveRequest,
    approveLeaveRequest,
    rejectLeaveRequest,
    requestLeaveRecall,
    approveLeaveRecall,
    rejectLeaveRecall
  } = useCRM();

  const isSourcingMember = isSourcingTeamMemberOnly(currentUser);
  const isMM = isMarketManagerOnly(currentUser);
  const isPersonalDuty = isPersonalDutyScope(currentUser);
  const isSupervision = isSourcingSupervisionOnly(currentUser);
  const isHead = isHeadOfContractingOnly(currentUser);
  const canViewLeaveSummary = canViewTeamLeaveSummary(currentUser);
  const canControlOnMail = canControlOnMailDuty(currentUser);
  const canManageSchedules = canManageTeamSchedules(currentUser);
  const canEditShiftOrLeave = canEditShiftOrLeaveStatus(currentUser);
  const canSubmitSwap = canParticipateInShiftSwap(currentUser);
  const canSeeSwapTab = canViewShiftSwapQueue(currentUser);
  const canSeeAttendanceLog = canViewAttendanceLog(currentUser);
  const attendanceLogScope = getAttendanceLogScopeLabel(currentUser);
  const visibleAttendanceRecords = getVisibleAttendanceRecords(
    attendanceRecords || [],
    currentUser
  );
  const visibleLeaveRequests = getVisibleLeaveRequests(leaveRequests || [], currentUser);

  const sourcingSwapEligibleMembers = teamMembers.filter((m) => canParticipateInShiftSwap(m));
  const hourlyOnMailSlots = roster?.hourlyAssignments || [];
  const currentOnMailAgent =
    (roster?.currentOnDutyAgentId
      ? teamMembers.find((m) => m.id === roster.currentOnDutyAgentId)
      : undefined) ||
    teamMembers.find((m) => m.isCurrentStopSellDuty);

  const [activeTab, setActiveTab] = useState<'schedule' | 'swaps' | 'leave' | 'clockin'>(
    initialTab === 'clockin' && !canSeeAttendanceLog ? 'schedule' : initialTab
  );
  const [selectedMonth, setSelectedMonth] = useState<string>('November 2026');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(DEFAULT_TODAY_ISO);
  const [scheduleRoleFilter, setScheduleRoleFilter] = useState<'all' | 'sourcing' | 'mm'>('all');

  const handleSelectScheduleMonth = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    setSelectedCalendarDate(getDefaultDateForMonth(nextMonth, DEFAULT_TODAY_ISO));
  };

  // On Mail Duty hourly assignment state (controlled exclusively by Sourcing Supervision)
  const initialOnMailAgent = currentOnMailAgent || sourcingSwapEligibleMembers[0];
  const initialOnMailWindow = getDefaultHourlyWindowForShift(initialOnMailAgent?.dutyShift || '08:30 - 17:30');
  const [selectedOnMailAgentId, setSelectedOnMailAgentId] = useState<string>(
    initialOnMailAgent?.id || 'de-1'
  );
  const [onMailStartTime, setOnMailStartTime] = useState<string>(initialOnMailWindow.startTime);
  const [onMailEndTime, setOnMailEndTime] = useState<string>(initialOnMailWindow.endTime);
  const [onMailNotice, setOnMailNotice] = useState<string | null>(null);
  const [onMailError, setOnMailError] = useState<string | null>(null);

  const selectedOnMailMember =
    sourcingSwapEligibleMembers.find((m) => m.id === selectedOnMailAgentId) || sourcingSwapEligibleMembers[0];
  const selectedAgentShiftWindow = selectedOnMailMember?.dutyShift || '08:30 - 17:30';
  const shiftTimeOptions = getShiftTimeOptions(selectedAgentShiftWindow, 30);
  const onMailStartHourOptions = shiftTimeOptions.slice(0, -1);
  const selectedStartMinutes = timeStringToMinutes(onMailStartTime) ?? 0;
  const onMailEndHourOptions = shiftTimeOptions.filter((t) => {
    const m = timeStringToMinutes(t);
    return m !== null && m > selectedStartMinutes;
  });

  const handleSelectOnMailAgentChange = (agentId: string) => {
    setSelectedOnMailAgentId(agentId);
    setOnMailError(null);
    const nextMember = sourcingSwapEligibleMembers.find((m) => m.id === agentId);
    const nextShift = nextMember?.dutyShift || '08:30 - 17:30';
    const check = validateOnMailHourlySlot(nextShift, onMailStartTime, onMailEndTime);
    if (!check.valid) {
      const defaults = getDefaultHourlyWindowForShift(nextShift);
      setOnMailStartTime(defaults.startTime);
      setOnMailEndTime(defaults.endTime);
    }
  };

  const handleOnMailStartTimeChange = (nextStart: string) => {
    setOnMailStartTime(nextStart);
    setOnMailError(null);
    const startMin = timeStringToMinutes(nextStart) ?? 0;
    const endMin = timeStringToMinutes(onMailEndTime) ?? 0;
    if (endMin <= startMin) {
      const validNextEnd =
        shiftTimeOptions.find((t) => (timeStringToMinutes(t) ?? 0) >= startMin + 60) ||
        shiftTimeOptions.find((t) => (timeStringToMinutes(t) ?? 0) > startMin);
      if (validNextEnd) {
        setOnMailEndTime(validNextEnd);
      }
    }
  };

  // New Shift Swap form state (strictly between Sourcing DE / QC members)
  const defaultSwapRequester = canSubmitSwap
    ? currentUser
    : sourcingSwapEligibleMembers[0];
  const defaultSwapColleague =
    sourcingSwapEligibleMembers.find((m) => m.id !== defaultSwapRequester?.id) ||
    sourcingSwapEligibleMembers[0];

  const [showNewSwapModal, setShowNewSwapModal] = useState(false);
  const [swapRequesterId, setSwapRequesterId] = useState<string>(defaultSwapRequester?.id || 'de-1');
  const [swapColleagueId, setSwapColleagueId] = useState<string>(defaultSwapColleague?.id || 'de-2');
  const [swapDate, setSwapDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [swapTargetDate, setSwapTargetDate] = useState<string>(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [swapRequesterShift, setSwapRequesterShift] = useState<string>('08:30 - 17:30 (Morning)');
  const [swapColleagueShift, setSwapColleagueShift] = useState<string>('13:00 - 22:00 (Evening)');
  const [swapReason, setSwapReason] = useState<string>('');
  const [swapFeedback, setSwapFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [swapStatusFilter, setSwapStatusFilter] = useState<'all' | 'pending_colleague' | 'pending_supervisor' | 'approved' | 'rejected'>('all');

  // Helper to open swap modal directly with specialist preselected (Sourcing DE/QC members only)
  const handleInitiateSwapFromStaff = (staff: TeamMember) => {
    if (!canSubmitSwap || !canParticipateInShiftSwap(staff)) return;
    setSwapRequesterId(staff.id);
    const isEvening = staff.dutyShift?.includes('13:00') || staff.shiftStartTime === '01:00 PM';
    setSwapRequesterShift(isEvening ? '13:00 - 22:00 (Evening)' : '08:30 - 17:30 (Morning)');

    // Select DE/QC colleague with opposite shift or another DE/QC specialist
    const otherStaff =
      sourcingSwapEligibleMembers.find(
        (m) =>
          m.id !== staff.id &&
          (isEvening
            ? !m.dutyShift?.includes('13:00') && m.shiftStartTime !== '01:00 PM'
            : m.dutyShift?.includes('13:00') || m.shiftStartTime === '01:00 PM')
      ) || sourcingSwapEligibleMembers.find((m) => m.id !== staff.id);

    if (otherStaff) {
      setSwapColleagueId(otherStaff.id);
      const collEvening = otherStaff.dutyShift?.includes('13:00') || otherStaff.shiftStartTime === '01:00 PM';
      setSwapColleagueShift(collEvening ? '13:00 - 22:00 (Evening)' : '08:30 - 17:30 (Morning)');
    }

    setShowNewSwapModal(true);
  };

  // Leave Request form state
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveStaffId, setLeaveStaffId] = useState<string>(currentUser?.id || 'de-1');
  const [leaveType, setLeaveType] = useState<string>('Annual Leave');
  const [leavePeriod, setLeavePeriod] = useState<string>(LEAVE_PERIOD_OPTIONS[2] || '1 Day');
  const [leaveStartDate, setLeaveStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [leaveEndDate, setLeaveEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [leaveReason, setLeaveReason] = useState<string>('');
  const [leaveFeedback, setLeaveFeedback] = useState<string | null>(null);
  const [recallTargetId, setRecallTargetId] = useState<string | null>(null);
  const [recallReasonInput, setRecallReasonInput] = useState<string>('');
  const [showTeamLeaveSummary, setShowTeamLeaveSummary] = useState<boolean>(false);

  useEffect(() => {
    if (!currentUser?.id) return;
    setLeaveStaffId(currentUser.id);
    if (canParticipateInShiftSwap(currentUser)) {
      setSwapRequesterId(currentUser.id);
    } else {
      setShowNewSwapModal(false);
    }
    if (!canViewShiftSwapQueue(currentUser)) {
      setActiveTab((prev) => (prev === 'swaps' ? 'schedule' : prev));
    }
    if (!canViewAttendanceLog(currentUser)) {
      setActiveTab((prev) => (prev === 'clockin' ? 'schedule' : prev));
    }
  }, [currentUser]);

  useEffect(() => {
    setActiveTab(
      initialTab === 'clockin' && !canViewAttendanceLog(currentUser)
        ? 'schedule'
        : initialTab
    );
  }, [initialTab, currentUser]);

  if (!isOpen) return null;

  const handleExportCSV = () => {
    if (!canSeeAttendanceLog) return;
    const headers = ['Record ID', 'Staff Member', 'Role', 'Date', 'Login Time', 'Clock-Out Time', 'Scheduled Shift', 'Device Type', 'Status', 'Office Location'];
    const rows = visibleAttendanceRecords.map((r) => [
      r.id,
      r.memberName,
      r.role,
      r.date,
      r.loginFormatted,
      r.logoutFormatted || (r.status === 'mobile_blocked' ? 'BLOCKED' : 'ON DUTY'),
      r.scheduledShiftStart,
      r.deviceType.toUpperCase(),
      r.status.toUpperCase(),
      r.networkLocation
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers, ...rows].map((row) =>
      row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');

    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `${attendanceLogScope === 'own' ? 'NOW_My_Attendance_Log' : 'NOW_Staff_Attendance_Log'}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Submit Shift Swap
  const handleCreateShiftSwap = (e: React.FormEvent) => {
    e.preventDefault();
    const requester = teamMembers.find((m) => m.id === swapRequesterId);
    const colleague = teamMembers.find((m) => m.id === swapColleagueId);

    if (!requester || !colleague) {
      setSwapFeedback({ type: 'error', message: 'Please select both requester and colleague.' });
      return;
    }

    if (requester.id === colleague.id) {
      setSwapFeedback({ type: 'error', message: 'Requester and target colleague cannot be the same person.' });
      return;
    }

    const res = requestShiftSwap({
      requesterId: requester.id,
      requesterName: requester.name,
      requesterRole: requester.role,
      requesterCurrentShift: swapRequesterShift,
      targetColleagueId: colleague.id,
      targetColleagueName: colleague.name,
      targetColleagueRole: colleague.role,
      targetCurrentShift: swapColleagueShift,
      swapDate: swapDate,
      reason: swapReason || 'Mutual shift adjustment',
    });

    if (res.success) {
      setSwapFeedback({ 
        type: 'success', 
        message: `Shift swap request sent! Step 1 pending mutual agreement from ${colleague.name}.` 
      });
      setShowNewSwapModal(false);
      setSwapReason('');
      setActiveTab('swaps');
    } else {
      setSwapFeedback({ type: 'error', message: res.error || 'Failed to submit shift swap.' });
    }
  };

  // Submit Leave with Dual Approval Hierarchy
  const handleLogLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const staff = isPersonalDuty
      ? teamMembers.find((m) => isSamePermissionUser(currentUser, m))
      : teamMembers.find((m) => m.id === leaveStaffId);
    if (!staff) return;

    const isSourcingTeam = staff.role.includes('sourcing') && !staff.role.includes('leadership');
    const isSourcingLeadership = staff.role.includes('leadership');
    const dept = isSourcingTeam ? 'sourcing_team' : isSourcingLeadership ? 'sourcing_leadership' : 'market_manager';

    const typeMap: Record<string, any> = {
      'Annual Leave': 'annual_leave',
      'Short Permission': 'short_permission',
      'Sick Leave': 'sick_leave',
      'Emergency Leave': 'emergency_leave',
      'Unpaid Leave': 'unpaid_leave',
    };

    const res = submitLeaveRequest({
      staffId: staff.id,
      staffName: staff.name,
      staffRole: staff.role,
      department: dept,
      leaveType: typeMap[leaveType] || 'annual_leave',
      leavePeriod: leavePeriod,
      startDate: leaveStartDate,
      endDate: leaveEndDate,
      reason: leaveReason.trim() || `${leaveType} request`,
    });

    if (res.success) {
      const approverLabel = dept === 'sourcing_team' 
        ? 'Sourcing Leadership (Youssef Ahmed & Karim Khamis)' 
        : 'Head of Contracting (Amer Alnajjar)';
      setLeaveFeedback(`✅ Leave request submitted for ${staff.name}! Final approval routed to: ${approverLabel}.`);
      setShowLeaveModal(false);
      setLeaveReason('');
    }
  };

  const handleApproveLeave = (reqId: string, reviewerName: string) => {
    approveLeaveRequest(reqId, reviewerName, 'Authorized by supervisor');
    setLeaveFeedback(`Leave request approved by ${reviewerName}. Remaining leave balance updated.`);
  };

  const handleRejectLeave = (reqId: string, reviewerName: string) => {
    rejectLeaveRequest(reqId, reviewerName, 'Declined due to operational shift coverage constraints');
    setLeaveFeedback(`Leave request rejected by ${reviewerName}.`);
  };

  const handleSubmitLeaveRecall = (reqId: string, dept: 'sourcing_team' | 'market_manager' | 'sourcing_leadership') => {
    const res = requestLeaveRecall(reqId, recallReasonInput);
    if (res.success) {
      const approverLabel =
        dept === 'sourcing_team'
          ? 'Sourcing Supervision (Youssef Ahmed & Karim Khamis)'
          : 'Head of Contracting (Amer Alnajjar)';
      setLeaveFeedback(`Leave recall submitted and awaiting approval from ${approverLabel}.`);
      setRecallTargetId(null);
      setRecallReasonInput('');
    } else {
      setLeaveFeedback(res.error || 'Unable to recall this leave request.');
    }
  };

  const handleApproveLeaveRecall = (reqId: string, reviewerName: string) => {
    const res = approveLeaveRecall(reqId, reviewerName);
    if (res.success) {
      setLeaveFeedback(
        `Leave recall approved by ${reviewerName}. Deducted leave days/hours have been returned to the staff balance.`
      );
    } else if (res.error) {
      setLeaveFeedback(res.error);
    }
  };

  const handleRejectLeaveRecall = (reqId: string, reviewerName: string) => {
    const res = rejectLeaveRecall(reqId, reviewerName);
    if (res.success) {
      setLeaveFeedback(`Leave recall declined by ${reviewerName}. Original leave status remains intact.`);
    } else if (res.error) {
      setLeaveFeedback(res.error);
    }
  };

  // Supervisor Group Monthly Shift Assignment State
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [monthlyShiftPattern, setMonthlyShiftPattern] = useState<MonthlyPlanPattern>('morning');
  const [groupShiftNotice, setGroupShiftNotice] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);

  // Filtered staff for schedule:
  // Market Managers see strictly their own personal schedule; Head, Supervision & Sourcing see team schedule.
  const baseScheduleStaff = isMM
    ? getVisibleDutyScheduleMembers(teamMembers, currentUser)
    : teamMembers;
  const filteredScheduleStaff = baseScheduleStaff.filter((m) => {
    if (isMM) return true;
    if (scheduleRoleFilter === 'sourcing') return m.role.includes('sourcing');
    if (scheduleRoleFilter === 'mm') return m.role.includes('market_manager') || m.role === 'contracting';
    return true;
  });

  const parsedSelectedMonth = parseMonthLabel(selectedMonth);
  const monthlyScheduleModel = buildMonthlyShiftCalendar({
    members: filteredScheduleStaff,
    leaveRequests: isPersonalDuty ? visibleLeaveRequests : (leaveRequests || []),
    monthlyShiftOverrides: monthlyShiftOverrides || {},
    attendanceRecords: isPersonalDuty ? visibleAttendanceRecords : (attendanceRecords || []),
    year: parsedSelectedMonth.year,
    monthZeroIndexed: parsedSelectedMonth.monthZeroIndexed,
    todayIso: DEFAULT_TODAY_ISO,
  });

  const staffSummaryMap = new Map(
    monthlyScheduleModel.staffSummaries.map((s) => [s.member.id, s])
  );

  // Group Selection Handlers for Supervisors
  const handleSelectGroupPreset = (preset: 'all_sourcing' | 'data_entry' | 'qc' | 'mm' | 'all' | 'clear') => {
    if (preset === 'clear') {
      setSelectedStaffIds([]);
      return;
    }
    if (preset === 'all') {
      setSelectedStaffIds(filteredScheduleStaff.map((s) => s.id));
    } else if (preset === 'all_sourcing') {
      setSelectedStaffIds(teamMembers.filter((m) => m.role.includes('sourcing')).map((s) => s.id));
    } else if (preset === 'data_entry') {
      setSelectedStaffIds(teamMembers.filter((m) => m.role === 'sourcing_data_entry').map((s) => s.id));
    } else if (preset === 'qc') {
      setSelectedStaffIds(teamMembers.filter((m) => m.role === 'sourcing_qc').map((s) => s.id));
    } else if (preset === 'mm') {
      setSelectedStaffIds(teamMembers.filter((m) => m.role === 'contracting' || m.role.includes('market_manager')).map((s) => s.id));
    }
  };

  const handleToggleSelectStaff = (staffId: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const handleSelectAllVisible = () => {
    if (selectedStaffIds.length === filteredScheduleStaff.length && filteredScheduleStaff.length > 0) {
      setSelectedStaffIds([]);
    } else {
      setSelectedStaffIds(filteredScheduleStaff.map((s) => s.id));
    }
  };

  // Simultaneous Group Monthly Duty Assignment
  const handleApplyGroupShift = () => {
    if (selectedStaffIds.length === 0) {
      setGroupShiftNotice({
        type: 'error',
        message: 'Please select at least one staff member or choose a team group preset before assigning.'
      });
      return;
    }

    const res = applyMonthlyShiftPlan(selectedStaffIds, selectedMonth, monthlyShiftPattern);
    const patternLabel =
      monthlyShiftPattern === 'evening'
        ? 'Evening (13:00 - 22:00)'
        : monthlyShiftPattern === 'rotational'
        ? 'Rotational (Weeks 1/3 Morning · Weeks 2/4 Evening)'
        : 'Morning (08:30 - 17:30)';

    setGroupShiftNotice({
      type: 'success',
      message: `Assigned Monthly Duty ("${patternLabel}") simultaneously for ${res.count} staff members across ${selectedMonth}!`
    });

    setTimeout(() => {
      setGroupShiftNotice(null);
    }, 6000);
  };

  // Calculate live stats & team hours totals (strictly scoped by role privacy)
  const sourcingMembers = teamMembers.filter((m) => m.role.includes('sourcing'));
  const dataEntryCount = teamMembers.filter((m) => m.role === 'sourcing_data_entry').length;
  const qcCount = teamMembers.filter((m) => m.role === 'sourcing_qc').length;
  const mmCount = teamMembers.filter((m) => m.role === 'contracting' || m.role.includes('market_manager')).length;
  const morningCount = sourcingMembers.filter((m) => m.dutyShift?.includes('08:30') || m.shiftStartTime === '08:30 AM').length;
  const eveningCount = sourcingMembers.filter((m) => m.dutyShift?.includes('13:00') || m.shiftStartTime === '01:00 PM').length;
  const visibleShiftSwapRequests = getVisibleShiftSwapRequests(shiftSwapRequests || [], currentUser);
  const visibleLeaveMembers = isPersonalDuty
    ? teamMembers.filter((m) => isSamePermissionUser(currentUser, m))
    : teamMembers;
  const pendingColleagueCount = visibleShiftSwapRequests.filter((s) => s.status === 'pending_colleague_approval').length;
  const pendingSupervisorCount = visibleShiftSwapRequests.filter((s) => s.status === 'pending_supervisor_approval').length;

  const totalRosterMonthlyTarget = monthlyScheduleModel.totals.totalScheduledMonthlyHours;
  const totalRosterMonthlyCompleted = monthlyScheduleModel.totals.totalCompletedMonthlyHours;
  const totalRosterMonthlyRemaining = monthlyScheduleModel.totals.totalRemainingMonthlyHours;
  const totalRosterCompletionPercent = monthlyScheduleModel.totals.overallCompletionPercent;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-neutral-900/50 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-[#0C0C0E] border border-[#C59B27]/40 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-neutral-900 dark:text-slate-100"
        role="dialog"
        aria-labelledby="attendance-modal-title"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#27272A] bg-gradient-to-r from-neutral-50 via-white to-neutral-50 dark:from-black dark:via-[#16161A] dark:to-black flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-[#C59B27]/15 border border-[#C59B27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746] shadow-sm">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 id="attendance-modal-title" className="text-base font-extrabold tracking-tight text-neutral-900 dark:text-white">
                  {isMM ? 'My Duty & Attendance Schedule' : 'Shift Operations & Team Schedule'}
                </h3>
                <span className="bg-amber-50 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-[#C59B27]/40 uppercase tracking-wider">
                  Nirvana OTW Official Duty Standard
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
                {isMM
                  ? 'Your personal monthly shift schedule, calendar, annual leave & workstation attendance log'
                  : 'Monthly shift schedule & calendar management for all specialists • Live roster • Supervisor approvals'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-500 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#27272A] transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 py-2.5 bg-neutral-50 dark:bg-[#121215] border-b border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab('schedule')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'schedule'
                  ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                  : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-[#27272A] hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{isMM ? 'My Shift & Schedule' : 'Shift Operations & Schedule'}</span>
            </button>

            {canSeeSwapTab && (
            <button
              onClick={() => setActiveTab('swaps')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer relative whitespace-nowrap shrink-0 ${
                activeTab === 'swaps'
                  ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                  : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-[#27272A] hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Shift Swap Requests (2-Step)</span>
              {(pendingColleagueCount + pendingSupervisorCount) > 0 && (
                <span className="bg-amber-500 text-black text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {pendingColleagueCount + pendingSupervisorCount}
                </span>
              )}
            </button>
            )}

            <button
              onClick={() => setActiveTab('leave')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'leave'
                  ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                  : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-[#27272A] hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{isMM ? 'My Leave Status & Balance' : 'Annual Leave Status & Utilization'}</span>
            </button>

            {canSeeAttendanceLog && (
              <button
                onClick={() => setActiveTab('clockin')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'clockin'
                    ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                    : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-[#27272A] hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>
                  {attendanceLogScope === 'own'
                    ? 'My Attendance Log'
                    : attendanceLogScope === 'sourcing_team'
                    ? 'Sourcing Attendance Log'
                    : 'Attendance Log & IP Policy'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Weekend / Holiday Simulation Switch */}
            <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-slate-300 cursor-pointer bg-white dark:bg-[#18181B] px-3 py-1 rounded-lg border border-neutral-300 dark:border-[#27272A]">
              <input
                type="checkbox"
                checked={isWeekendOrHoliday}
                onChange={(e) => setIsWeekendOrHoliday(e.target.checked)}
                className="rounded accent-[#C59B27] w-3.5 h-3.5"
              />
              <span className="font-semibold text-[11px] text-[#8c6910] dark:text-amber-200">Weekend / Holiday Mode</span>
            </label>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-neutral-50 dark:bg-[#09090B]">
          
          {/* TAB 1: SHIFT OPERATIONS & SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="space-y-5">
              {/* Top Controls & Monthly Hours Capacity Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between shadow-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Monthly Schedule Cycle</span>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectScheduleMonth(stepMonthLabel(selectedMonth, -1))}
                        aria-label="Previous month"
                        className="px-2 py-1 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-700 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white hover:border-[#C59B27] transition cursor-pointer"
                      >
                        &lsaquo;
                      </button>
                      <select
                        value={selectedMonth}
                        onChange={(e) => handleSelectScheduleMonth(e.target.value)}
                        aria-label="Select schedule month"
                        className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-900 dark:text-white rounded-lg px-2 py-1 focus:border-[#C59B27] focus:outline-none"
                      >
                        {(MONTH_OPTIONS.includes(selectedMonth as typeof MONTH_OPTIONS[number])
                          ? MONTH_OPTIONS
                          : [...MONTH_OPTIONS, selectedMonth]
                        ).map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleSelectScheduleMonth(stepMonthLabel(selectedMonth, 1))}
                        aria-label="Next month"
                        className="px-2 py-1 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-700 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white hover:border-[#C59B27] transition cursor-pointer"
                      >
                        &rsaquo;
                      </button>
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-semibold block mt-1">
                      {monthlyScheduleModel.workingDaysInMonth} Working Days &bull; {monthlyScheduleModel.daysInMonth} Calendar Days
                    </span>
                  </div>
                  <Calendar className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between shadow-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                      {isMM ? 'My Assigned Shift' : 'Active Shift Allocation'}
                    </span>
                    {isMM ? (
                      <>
                        <div className="text-sm font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-1 font-mono">
                          {filteredScheduleStaff[0]?.dutyShift || currentUser?.dutyShift || '08:30 - 17:30'}
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-semibold block mt-0.5">
                          {filteredScheduleStaff.length} Market Manager on Personal Schedule
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-extrabold text-neutral-900 dark:text-white mt-1 flex items-center gap-2">
                          <span className="text-emerald-700 dark:text-emerald-400 font-black">{morningCount} Morning</span>
                          <span className="text-neutral-400 dark:text-slate-500">&bull;</span>
                          <span className="text-[#8c6910] dark:text-[#DFB746] font-black">{eveningCount} Evening</span>
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-semibold block mt-0.5">
                          {filteredScheduleStaff.length} Specialists on Monthly Schedule
                        </span>
                      </>
                    )}
                  </div>
                  <Users className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between shadow-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                      {isMM ? 'My Monthly Hours' : 'Monthly Team Capacity'}
                    </span>
                    <div className="text-xl font-black text-neutral-900 dark:text-white mt-0.5">
                      {totalRosterMonthlyTarget} <span className="text-xs font-bold text-neutral-500 dark:text-slate-400">Hours/Mo</span>
                    </div>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block mt-0.5">
                      {totalRosterMonthlyCompleted}h Elapsed &bull; {totalRosterCompletionPercent}% Fulfilled
                    </span>
                  </div>
                  <Clock className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-gradient-to-br from-amber-50 to-white dark:from-[#1c180e] dark:to-[#121215] border border-[#C59B27]/40 rounded-xl flex items-center justify-between shadow-xs">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#8c6910] dark:text-[#DFB746]">
                      {isMM ? 'My Remaining Hours' : 'Monthly Remaining Hours'}
                    </span>
                    <div className="text-2xl font-black text-[#8c6910] dark:text-[#DFB746] mt-0.5">
                      {totalRosterMonthlyRemaining} <span className="text-xs font-bold text-neutral-700 dark:text-white">Hours</span>
                    </div>
                    <span className="text-[10px] text-neutral-600 dark:text-slate-300 font-semibold block mt-0.5">
                      {monthlyScheduleModel.standardMonthlyHours}h Standard {isMM ? 'Target' : '/ Member'} ({selectedMonth})
                    </span>
                  </div>
                  <Sparkles className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2 animate-pulse" />
                </div>
              </div>

              {/* SUPERVISED SHIFT SCHEDULES & BREAK POLICY (EXPLICIT DIRECTIVE) */}
              {isMM ? (
                <div className="p-4 bg-gradient-to-br from-amber-50/70 via-white to-amber-50/40 dark:from-black dark:via-[#16140e] dark:to-black border border-[#C59B27]/50 rounded-2xl shadow-md space-y-2.5">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 flex items-center justify-center font-bold">
                        👔
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          My Duty Schedule &amp; Policy ({currentUser?.name})
                        </h4>
                        <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-bold block">
                          Private Market Manager Schedule &bull; Supervised by Head of Contracting (Amer Alnajjar)
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] bg-amber-100 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 px-2 py-0.5 rounded-full font-bold uppercase shrink-0">
                      Market Manager (Own Scope)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl sm:col-span-2 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block uppercase tracking-wider">Assigned Shift</span>
                        <div className="text-sm font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-0.5 font-mono">
                          {filteredScheduleStaff[0]?.dutyShift || currentUser?.dutyShift || '08:30 – 17:30'}
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400">Starts: 08:30 AM &bull; Ends: 17:30 Daily (1h Break Included)</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block">Weekend Off</span>
                        <span className="text-xs font-bold text-neutral-900 dark:text-white">Friday &amp; Saturday</span>
                      </div>
                    </div>
                    <div className="px-3 py-2 bg-amber-50 dark:bg-[#C59B27]/10 border border-[#C59B27]/40 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-[#8c6910] dark:text-[#DFB746] font-bold text-[11px]">
                        <span className="text-base">☕</span>
                        <span>1 Hour Break Time Included</span>
                      </div>
                      <span className="text-[10px] font-mono text-[#8c6910] dark:text-[#DFB746] font-extrabold bg-white dark:bg-black/60 px-2 py-0.5 rounded-md border border-[#C59B27]/40">
                        60 Min
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Sourcing Team (Supervised by Sourcing Leadership) */}
                <div className="p-4 bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/40 dark:from-black dark:via-[#101416] dark:to-black border border-emerald-300 dark:border-emerald-500/40 rounded-2xl shadow-md space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 flex items-center justify-center font-bold">
                        👥
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          Staff Shift Starting Times & Leave Schedule
                        </h4>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block">
                          Supervised by Sourcing Leadership (Youssef Ahmed & Karim Khamis)
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 px-2 py-0.5 rounded-full font-bold uppercase shrink-0">
                      Sourcing Team ({sourcingMembers.length})
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl">
                      <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block uppercase tracking-wider">Shift 1 (Morning)</span>
                      <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5 font-mono">08:30 – 17:30</div>
                      <span className="text-[10px] text-neutral-500 dark:text-slate-400">Starts: 08:30 AM</span>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl">
                      <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block uppercase tracking-wider">Shift 2 (Evening)</span>
                      <div className="text-sm font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-0.5 font-mono">13:00 – 22:00</div>
                      <span className="text-[10px] text-neutral-500 dark:text-slate-400">Starts: 01:00 PM</span>
                    </div>
                  </div>

                  {/* 1 Hour Break Notice */}
                  <div className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/40 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
                      <span className="text-base">☕</span>
                      <span>All Staff Have 1 Hour Break Time</span>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-800 dark:text-emerald-400 font-extrabold bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-500/30">
                      60 Min Lunch / Rest
                    </span>
                  </div>
                </div>

                {/* 2. Sourcing Supervision & Market Managers (Supervised by Head of Contracting) */}
                <div className="p-4 bg-gradient-to-br from-amber-50/70 via-white to-amber-50/40 dark:from-black dark:via-[#16140e] dark:to-black border border-[#C59B27]/50 rounded-2xl shadow-md space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 flex items-center justify-center font-bold">
                        👔
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          Staff Shift Starting Times & Leave Schedule
                        </h4>
                        <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-bold block">
                          Supervised by Head of Contracting (Amer Alnajjar)
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] bg-amber-100 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 px-2 py-0.5 rounded-full font-bold uppercase shrink-0">
                      MM & Sourcing Supervision (8)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl col-span-2 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block uppercase tracking-wider">MM &amp; Sourcing Supervision Shift</span>
                        <div className="text-sm font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-0.5 font-mono">08:30 – 17:30</div>
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400">Starts: 08:30 AM &bull; Ends: 17:30 Daily (1h Break Included)</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold block">Weekend Off</span>
                        <span className="text-xs font-bold text-neutral-900 dark:text-white">Friday & Saturday</span>
                      </div>
                    </div>
                  </div>

                  {/* 1 Hour Break Notice */}
                  <div className="px-3 py-2 bg-amber-50 dark:bg-[#C59B27]/10 border border-[#C59B27]/40 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-[#8c6910] dark:text-[#DFB746] font-bold text-[11px]">
                      <span className="text-base">☕</span>
                      <span>1 Hour Break Time Included</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#8c6910] dark:text-[#DFB746] font-extrabold bg-white dark:bg-black/60 px-2 py-0.5 rounded-md border border-[#C59B27]/40">
                      60 Min Lunch / Rest
                    </span>
                  </div>
                </div>
              </div>
              )}

              {/* ON MAIL DUTY HOURLY CONTROL PANEL (Hidden for Market Managers) */}
              {!isMM && (
              <div className="p-4 bg-gradient-to-r from-cyan-50/70 via-white to-cyan-50/70 dark:from-[#0e1416] dark:via-[#12161c] dark:to-[#0e1416] border border-cyan-300 dark:border-cyan-500/40 rounded-2xl shadow-md space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-cyan-100 dark:bg-cyan-500/20 border border-cyan-300 dark:border-cyan-500/40 flex items-center justify-center text-cyan-700 dark:text-cyan-300 shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          On Mail Duty Assignment by Hours During Shift
                        </h4>
                        <span className="text-[10px] bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-500/40 px-2 py-0.5 rounded-full font-bold">
                          Sourcing Supervision Controlled
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-slate-300 mt-0.5">
                        Primary Desk Lead:{' '}
                        <strong className="text-cyan-700 dark:text-cyan-300 font-extrabold">
                          {currentOnMailAgent?.name || 'Unassigned'}
                        </strong>{' '}
                        {currentOnMailAgent && (
                          <span className="text-neutral-500 dark:text-slate-400 font-mono">
                            ({roster?.activeTimeSlot || currentOnMailAgent.dutyShift || '08:30 - 17:30'})
                          </span>
                        )}
                        {isSourcingMember && getAgentOnMailSlots(hourlyOnMailSlots, currentUser?.id || '').length > 0 && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-cyan-500 text-black font-black text-[10px]">
                            YOUR ON MAIL HOURS: {formatAgentOnMailWindows(hourlyOnMailSlots, currentUser?.id || '')}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {canControlOnMail ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedOnMailAgentId}
                        onChange={(e) => handleSelectOnMailAgentChange(e.target.value)}
                        aria-label="Select Sourcing Specialist for On Mail Duty"
                        className="bg-white dark:bg-black border border-cyan-400 dark:border-cyan-500/40 rounded-lg px-2.5 py-1.5 text-xs font-bold text-neutral-900 dark:text-white focus:border-cyan-500 dark:focus:border-cyan-400 focus:outline-none cursor-pointer"
                      >
                        {sourcingSwapEligibleMembers.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.name} ({member.role === 'sourcing_qc' ? 'QC' : 'DE'} &bull; {member.dutyShift || '08:30 - 17:30'})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1.5 bg-white dark:bg-black/80 border border-cyan-400 dark:border-cyan-500/40 rounded-lg px-2 py-1">
                        <span className="text-[10px] font-bold text-neutral-500 dark:text-slate-400 uppercase">From</span>
                        <select
                          value={onMailStartTime}
                          onChange={(e) => handleOnMailStartTimeChange(e.target.value)}
                          aria-label="On Mail Start Hour"
                          className="bg-transparent text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 focus:outline-none cursor-pointer"
                        >
                          {onMailStartHourOptions.map((t) => (
                            <option key={t} value={t} className="bg-white dark:bg-black text-neutral-900 dark:text-white">
                              {t}
                            </option>
                          ))}
                        </select>
                        <span className="text-[10px] font-bold text-neutral-400 dark:text-slate-500">→</span>
                        <span className="text-[10px] font-bold text-neutral-500 dark:text-slate-400 uppercase">To</span>
                        <select
                          value={onMailEndTime}
                          onChange={(e) => {
                            setOnMailEndTime(e.target.value);
                            setOnMailError(null);
                          }}
                          aria-label="On Mail End Hour"
                          className="bg-transparent text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 focus:outline-none cursor-pointer"
                        >
                          {onMailEndHourOptions.map((t) => (
                            <option key={t} value={t} className="bg-white dark:bg-black text-neutral-900 dark:text-white">
                              {t}
                            </option>
                          ))}
                        </select>
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 font-mono text-[10px] font-black">
                          {formatSlotDuration(onMailStartTime, onMailEndTime)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const chosen = sourcingSwapEligibleMembers.find((m) => m.id === selectedOnMailAgentId);
                          if (!chosen) return;
                          const validation = validateOnMailHourlySlot(
                            chosen.dutyShift || '08:30 - 17:30',
                            onMailStartTime,
                            onMailEndTime
                          );
                          if (!validation.valid) {
                            setOnMailError(validation.reason || 'Invalid On Mail hours for selected shift.');
                            return;
                          }
                          rotateStopSellDuty(
                            chosen.id,
                            `${chosen.name} On Mail Duty (${onMailStartTime} - ${onMailEndTime})`,
                            onMailStartTime,
                            onMailEndTime
                          );
                          setOnMailError(null);
                          setOnMailNotice(
                            `On Mail Duty assigned to ${chosen.name} for ${onMailStartTime} - ${onMailEndTime} (${formatSlotDuration(onMailStartTime, onMailEndTime)}) by Sourcing Supervision (${currentUser.name}).`
                          );
                          setTimeout(() => setOnMailNotice(null), 5000);
                        }}
                        className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white dark:bg-cyan-500 dark:hover:bg-cyan-400 dark:text-black font-black text-xs rounded-lg shadow transition cursor-pointer"
                      >
                        Assign On Mail Duty
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-600 dark:text-slate-300 bg-white dark:bg-black/60 border border-neutral-300 dark:border-[#27272A] px-3 py-1.5 rounded-lg">
                      <Lock className="w-3.5 h-3.5 text-neutral-500 dark:text-slate-400" />
                      Controlled exclusively by Sourcing Supervision (Youssef Ahmed &amp; Karim Khamis)
                    </span>
                  )}
                </div>

                {/* Shift Hourly On Mail Coverage Schedule */}
                <div className="pt-2 border-t border-cyan-200 dark:border-cyan-500/20 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500 dark:text-slate-400 mr-1">
                    Shift Hourly Coverage:
                  </span>
                  {hourlyOnMailSlots.length === 0 ? (
                    <span className="text-[11px] text-neutral-500 dark:text-slate-400 italic">
                      No On Mail hours assigned yet for today&apos;s shift.
                    </span>
                  ) : (
                    hourlyOnMailSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/70 border border-cyan-300 dark:border-cyan-500/40 text-xs"
                      >
                        <Clock className="w-3 h-3 text-cyan-700 dark:text-cyan-300 shrink-0" />
                        <span className="font-mono font-black text-cyan-800 dark:text-cyan-200">
                          {slot.startTime} - {slot.endTime}
                        </span>
                        <span className="text-neutral-500 dark:text-slate-400">({formatSlotDuration(slot.startTime, slot.endTime)})</span>
                        <span className="font-bold text-neutral-900 dark:text-white">&bull; {slot.agentName}</span>
                        {canControlOnMail && (
                          <button
                            type="button"
                            onClick={() => removeOnMailAssignment(slot.id)}
                            title={`Remove ${slot.agentName} (${slot.startTime} - ${slot.endTime})`}
                            aria-label={`Remove On Mail slot ${slot.agentName} ${slot.startTime} to ${slot.endTime}`}
                            className="ml-1 text-neutral-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {onMailError && (
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs font-semibold">
                    {onMailError}
                  </div>
                )}

                {onMailNotice && (
                  <div className="p-2 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-300 dark:border-cyan-500/40 text-cyan-800 dark:text-cyan-200 text-xs font-semibold">
                    {onMailNotice}
                  </div>
                )}
              </div>
              )}

              {/* SUPERVISOR SIMULTANEOUS GROUP SHIFT ASSIGNMENT TOOL (Supervision & Head only) */}
              {canManageSchedules && (
              <div className="p-4 bg-gradient-to-r from-amber-50/70 via-white to-amber-50/70 dark:from-black dark:via-[#14120e] dark:to-black border border-[#C59B27]/50 rounded-2xl shadow-lg space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-[#C59B27]/20 border border-[#C59B27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746]">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white tracking-wide uppercase">
                          Supervisor Simultaneous Group Shift Assignment
                        </h4>
                        <span className="text-[9px] bg-[#C59B27] text-black font-black px-2 py-0.5 rounded-full uppercase">
                          Simultaneous Batch Tool
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                        Assign shifts for an entire team group simultaneously rather than individually.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-neutral-500 dark:text-slate-400 font-bold text-[11px]">Selected:</span>
                    <span className="bg-amber-50 dark:bg-[#18181B] text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 font-mono font-black px-2.5 py-0.5 rounded-lg text-xs">
                      {selectedStaffIds.length} / {filteredScheduleStaff.length} Specialists
                    </span>
                  </div>
                </div>

                {/* Group Preset Selectors */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-200 dark:border-[#27272A]">
                  <span className="text-[11px] font-bold text-neutral-500 dark:text-slate-400">Select Group:</span>
                  <button
                    type="button"
                    onClick={() => handleSelectGroupPreset('all_sourcing')}
                    className="bg-white dark:bg-[#18181B] hover:bg-neutral-100 dark:hover:bg-[#27272A] text-neutral-800 dark:text-white border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27] px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    All Sourcing Specialists ({dataEntryCount + qcCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGroupPreset('data_entry')}
                    className="bg-white dark:bg-[#18181B] hover:bg-neutral-100 dark:hover:bg-[#27272A] text-neutral-800 dark:text-white border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27] px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    Sourcing Data Entry L1 ({dataEntryCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGroupPreset('qc')}
                    className="bg-white dark:bg-[#18181B] hover:bg-neutral-100 dark:hover:bg-[#27272A] text-neutral-800 dark:text-white border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27] px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    Quality Control L2 ({qcCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGroupPreset('mm')}
                    className="bg-white dark:bg-[#18181B] hover:bg-neutral-100 dark:hover:bg-[#27272A] text-neutral-800 dark:text-white border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27] px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    Market Managers ({mmCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectGroupPreset('all')}
                    className="bg-amber-50 dark:bg-[#18181B] hover:bg-amber-100 dark:hover:bg-[#27272A] text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    All Visible Staff ({filteredScheduleStaff.length})
                  </button>
                  {selectedStaffIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectGroupPreset('clear')}
                      className="text-neutral-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 px-2 py-1 text-[11px] font-bold transition cursor-pointer ml-auto"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>

                {/* Monthly Duty Pattern & Simultaneous Apply Button */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-neutral-700 dark:text-slate-300">Monthly Plan ({selectedMonth}):</span>
                    <button
                      type="button"
                      onClick={() => setMonthlyShiftPattern('morning')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        monthlyShiftPattern === 'morning'
                          ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500 shadow-sm'
                          : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 border border-neutral-300 dark:border-[#27272A] hover:border-neutral-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <span>Morning (08:30–17:30)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMonthlyShiftPattern('evening')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        monthlyShiftPattern === 'evening'
                          ? 'bg-amber-50 dark:bg-amber-950 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27] shadow-sm'
                          : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 border border-neutral-300 dark:border-[#27272A] hover:border-neutral-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <span>Evening (13:00–22:00)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMonthlyShiftPattern('rotational')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        monthlyShiftPattern === 'rotational'
                          ? 'bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-200 border border-cyan-500 shadow-sm'
                          : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 border border-neutral-300 dark:border-[#27272A] hover:border-neutral-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <span>Rotational (W1/3 Morning &middot; W2/4 Evening)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyGroupShift}
                    disabled={selectedStaffIds.length === 0}
                    className={`px-4 py-2 rounded-xl text-xs font-black shadow-md transition flex items-center gap-2 cursor-pointer ${
                      selectedStaffIds.length > 0
                        ? 'bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black active:scale-98'
                        : 'bg-neutral-200 dark:bg-zinc-800 text-neutral-500 dark:text-zinc-500 border border-neutral-300 dark:border-zinc-700 cursor-not-allowed'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Apply Monthly Schedule ({selectedStaffIds.length} Members)</span>
                  </button>
                </div>

                {groupShiftNotice && (
                  <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border ${
                    groupShiftNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/50'
                      : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-500/50'
                  }`}>
                    <span>{groupShiftNotice.message}</span>
                    <button
                      type="button"
                      onClick={() => setGroupShiftNotice(null)}
                      aria-label="Dismiss group shift notice"
                      className="text-neutral-500 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white text-xs px-1"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
              )}

              {/* PERSONAL SOURCING MEMBER SHIFT & DUTIES SUMMARY */}
              {isSourcingMember && (() => {
                const myOnMailWindows = formatAgentOnMailWindows(hourlyOnMailSlots, currentUser?.id || '');
                const hasPersonalOnMail = Boolean(myOnMailWindows) || currentOnMailAgent?.id === currentUser?.id;
                return (
                  <div className="p-4 bg-white dark:bg-[#121215] border border-[#C59B27]/40 rounded-xl flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#DFB746]">
                        My Shift &amp; Assigned Duties ({currentUser?.name})
                      </h4>
                      <p className="text-xs text-neutral-600 dark:text-slate-300 mt-1">
                        Assigned Shift: <strong className="text-neutral-900 dark:text-white font-mono">{currentUser?.dutyShift || '08:30 - 17:30'}</strong> &bull; On Mail Duty Status:{' '}
                        <strong className={hasPersonalOnMail ? 'text-cyan-700 dark:text-cyan-300' : 'text-neutral-500 dark:text-slate-400'}>
                          {hasPersonalOnMail
                            ? `Active On Mail Duty (${myOnMailWindows || roster?.activeTimeSlot || currentUser?.dutyShift || '08:30 - 17:30'})`
                            : 'Standard Ticket Loading / QC Duty'}
                        </strong>
                      </p>
                    </div>
                    {canSubmitSwap && (
                      <button
                        type="button"
                        onClick={() => handleInitiateSwapFromStaff(currentUser)}
                        className="px-3 py-1.5 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-xs rounded-lg transition cursor-pointer flex items-center gap-1.5"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Request Shift Swap</span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Active Shift Swaps Alert if any are pending (scoped to visible requests) */}
              {canSeeSwapTab && (pendingColleagueCount > 0 || pendingSupervisorCount > 0) && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-[#C59B27]/50 rounded-xl flex items-center justify-between gap-3 text-xs shadow-sm">
                  <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                    <ArrowRightLeft className="w-4 h-4 text-[#8c6910] dark:text-[#DFB746] animate-pulse shrink-0" />
                    <span>
                      <strong className="text-neutral-900 dark:text-white">
                        {isSourcingMember ? 'Your Shift Swap Requests:' : 'Active Shift Swap Queue:'}
                      </strong>{' '}
                      {pendingColleagueCount} awaiting colleague agreement &bull; {pendingSupervisorCount} awaiting supervisor authorization.
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveTab('swaps')}
                    className="px-3 py-1 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-[11px] rounded-lg transition cursor-pointer shrink-0"
                  >
                    Review Shift Swaps &rarr;
                  </button>
                </div>
              )}

              {/* Interactive Monthly Shift Calendar + Full-Month Shift Matrix */}
              <MonthlyShiftCalendarPanel
                members={filteredScheduleStaff}
                leaveRequests={isPersonalDuty ? visibleLeaveRequests : (leaveRequests || [])}
                monthlyShiftOverrides={monthlyShiftOverrides || {}}
                attendanceRecords={isPersonalDuty ? visibleAttendanceRecords : (attendanceRecords || [])}
                selectedMonth={selectedMonth}
                onSelectMonth={handleSelectScheduleMonth}
                selectedDate={selectedCalendarDate}
                onSelectDate={setSelectedCalendarDate}
                canManageSchedules={canManageSchedules && canEditShiftOrLeave}
                selectedStaffIds={selectedStaffIds}
                onToggleSelectStaff={handleToggleSelectStaff}
                onSelectAllVisible={handleSelectAllVisible}
                onApplyDateShift={(memberIds, isoDates, shiftCode) =>
                  updateStaffMonthlyDateShifts(memberIds, isoDates, shiftCode)
                }
                accent="gold"
                title={isMM ? 'My Monthly Shift Schedule & Calendar' : undefined}
                subtitle={isMM ? 'Your personal working days, shift schedule, approved leave, and logged attendance.' : undefined}
                personalScope={isMM}
              />

              {/* Monthly Specialist Roster & Base Shift Controls */}
              <div className="border border-neutral-200 dark:border-[#27272A] rounded-xl overflow-hidden bg-white dark:bg-[#121215] shadow-md">
                <div className="p-3.5 bg-neutral-50 dark:bg-black/60 border-b border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 dark:text-white flex items-center gap-2">
                      <span>{isMM ? 'My Monthly Shift Schedule & Hours' : 'Monthly Specialist Roster & Hours Capacity'}</span>
                      <span className="text-neutral-500 dark:text-slate-400 font-normal">
                        ({filteredScheduleStaff.length} {filteredScheduleStaff.length === 1 ? 'Member' : 'Members'})
                      </span>
                    </h4>
                    <span className="text-[10px] bg-amber-50 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] px-2 py-0.5 rounded font-mono font-bold border border-[#C59B27]/30 dark:border-transparent">
                      {selectedMonth} &bull; {monthlyScheduleModel.workingDaysInMonth} Working Days
                    </span>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    {canSubmitSwap && (
                      <button
                        type="button"
                        onClick={() => setShowNewSwapModal(true)}
                        className="px-2.5 py-1 bg-amber-50 dark:bg-[#C59B27]/20 hover:bg-amber-100 dark:hover:bg-[#C59B27]/30 border border-[#C59B27]/60 text-[#8c6910] dark:text-[#DFB746] hover:text-neutral-900 dark:hover:text-white rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Request Shift Swap</span>
                      </button>
                    )}

                    {!isMM && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-neutral-500 dark:text-slate-400">Filter Team:</span>
                      <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-black p-0.5 border border-neutral-200 dark:border-[#27272A]">
                        <button
                          onClick={() => setScheduleRoleFilter('all')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                            scheduleRoleFilter === 'all' ? 'bg-[#C59B27] text-black font-black' : 'text-neutral-600 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white'
                          }`}
                        >
                          All Staff
                        </button>
                        <button
                          onClick={() => setScheduleRoleFilter('sourcing')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                            scheduleRoleFilter === 'sourcing' ? 'bg-[#C59B27] text-black font-black' : 'text-neutral-600 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white'
                          }`}
                        >
                          Sourcing Specialists ({dataEntryCount + qcCount})
                        </button>
                        <button
                          onClick={() => setScheduleRoleFilter('mm')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                            scheduleRoleFilter === 'mm' ? 'bg-[#C59B27] text-black font-black' : 'text-neutral-600 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white'
                          }`}
                        >
                          Market Managers ({mmCount})
                        </button>
                      </div>
                    </div>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-100 dark:bg-[#18181B] text-neutral-600 dark:text-slate-300 uppercase text-[10px] font-extrabold border-b border-neutral-200 dark:border-[#27272A]">
                      <tr>
                        {canManageSchedules && (
                        <th className="py-3 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={selectedStaffIds.length === filteredScheduleStaff.length && filteredScheduleStaff.length > 0}
                            onChange={handleSelectAllVisible}
                            aria-label="Select all visible staff for simultaneous monthly assignment"
                            title="Select / Deselect all visible staff for simultaneous monthly assignment"
                            className="rounded accent-[#C59B27] w-3.5 h-3.5 cursor-pointer"
                          />
                        </th>
                        )}
                        <th className="py-3 px-3">Specialist / Manager</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3">Base Monthly Shift</th>
                        <th className="py-3 px-3 min-w-[190px]">Monthly Hours ({selectedMonth})</th>
                        <th className="py-3 px-3">Month Breakdown</th>
                        <th className="py-3 px-3">Workstation IP</th>
                        <th className="py-3 px-3 text-right">
                          {canManageSchedules || canSubmitSwap ? 'Actions & Swap' : 'Duty Time'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-[#27272A]">
                      {filteredScheduleStaff.map((staff) => {
                        const isSourcing = staff.role.includes('sourcing');
                        const isSwapEligible = canParticipateInShiftSwap(staff);
                        const staffOnMailWindows = formatAgentOnMailWindows(hourlyOnMailSlots, staff.id);
                        const isOnMailDuty = Boolean(staffOnMailWindows || staff.isCurrentStopSellDuty || currentOnMailAgent?.id === staff.id);
                        const isNightOrEvening = staff.dutyShift?.includes('13:00') || staff.shiftStartTime === '01:00 PM';
                        const monthSummary = staffSummaryMap.get(staff.id);
                        const isSelected = selectedStaffIds.includes(staff.id);

                        return (
                          <tr 
                            key={staff.id} 
                            className={`transition ${isSelected ? 'bg-amber-50/70 dark:bg-[#C59B27]/10' : 'hover:bg-neutral-50 dark:hover:bg-black/40'}`}
                          >
                            {canManageSchedules && (
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectStaff(staff.id)}
                                aria-label={`Select ${staff.name} for group monthly shift assignment`}
                                title={`Select ${staff.name} for group monthly shift assignment`}
                                className="rounded accent-[#C59B27] w-3.5 h-3.5 cursor-pointer"
                              />
                            </td>
                            )}

                            <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                              <StaffAvatar name={staff.name} role={staff.role} staffColorHex={staff.staffColorHex} size="sm" />
                              <div className="min-w-0">
                                <div className="font-extrabold text-neutral-900 dark:text-white truncate flex items-center gap-1.5 flex-wrap">
                                  <span>{staff.name}</span>
                                  {isOnMailDuty && (
                                    <span className="text-[9px] bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-500/40 px-1.5 py-0.2 rounded font-extrabold font-mono">
                                      On Mail{staffOnMailWindows ? `: ${staffOnMailWindows}` : ' Duty'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-neutral-600 dark:text-slate-300 capitalize text-[11px]">
                              {staff.role.replace(/_/g, ' ')}
                            </td>

                            <td className="py-2.5 px-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                                isNightOrEvening
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-[#8c6910] dark:text-[#DFB746] border-[#C59B27]/40'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                              }`}>
                                {staff.dutyShift || '08:30 - 17:30'}
                              </span>
                            </td>

                            <td className="py-2.5 px-3">
                              {monthSummary && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between gap-1.5">
                                    {monthSummary.isCompleted ? (
                                      <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/40 px-2 py-0.5 rounded-md">
                                        0h remaining
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-black text-[#8c6910] dark:text-[#DFB746] bg-amber-50 dark:bg-[#C59B27]/15 border border-[#C59B27]/40 px-2 py-0.5 rounded-md">
                                        {monthSummary.remainingMonthlyHours}h remaining
                                      </span>
                                    )}
                                    <span className="text-[10px] font-mono font-bold text-neutral-500 dark:text-slate-400">
                                      {monthSummary.completedMonthlyHours}h / {monthSummary.scheduledMonthlyHours}h
                                    </span>
                                  </div>
                                  <div className="w-full bg-neutral-200 dark:bg-[#1e1e24] rounded-full h-1.5 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        monthSummary.isCompleted ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-gradient-to-r from-[#a9801a] to-[#dfb746]'
                                      }`}
                                      style={{ width: `${monthSummary.percentComplete}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-[11px] whitespace-nowrap text-neutral-600 dark:text-slate-300 font-mono">
                              {monthSummary ? (
                                <span>
                                  <strong className="text-emerald-700 dark:text-emerald-300">{monthSummary.morningDays}M</strong>
                                  {' · '}
                                  <strong className="text-[#8c6910] dark:text-[#DFB746]">{monthSummary.eveningDays}E</strong>
                                  {monthSummary.holidayDutyDays > 0 && (
                                    <>
                                      {' · '}
                                      <strong className="text-cyan-700 dark:text-cyan-300">{monthSummary.holidayDutyDays}HD</strong>
                                    </>
                                  )}
                                  {monthSummary.leaveDays > 0 && (
                                    <>
                                      {' · '}
                                      <strong className="text-rose-700 dark:text-rose-300">{monthSummary.leaveDays}LV</strong>
                                    </>
                                  )}
                                  {' · '}
                                  <span className="text-neutral-500 dark:text-slate-500">{monthSummary.offDays} Off</span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>

                            <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                              {staff.assignedIpAddress ? (
                                <span className="bg-neutral-100 dark:bg-[#18181B] px-2 py-0.5 rounded border border-neutral-300 dark:border-[#27272A] text-[#8c6910] dark:text-[#DFB746] font-bold">
                                  {staff.assignedIpAddress}
                                </span>
                              ) : (
                                <span className="text-neutral-500 dark:text-slate-500 italic">HQ Office LAN</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                {isSwapEligible && canSubmitSwap && (
                                  <button
                                    type="button"
                                    onClick={() => handleInitiateSwapFromStaff(staff)}
                                    title={`Initiate Shift Swap for ${staff.name}`}
                                    className="px-2 py-1 bg-amber-50 dark:bg-[#18181B] hover:bg-[#C59B27]/25 text-[#8c6910] dark:text-[#DFB746] border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27]/60 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <ArrowRightLeft className="w-3 h-3" />
                                    <span>Swap</span>
                                  </button>
                                )}
                                {isSourcing && canManageSchedules && canEditShiftOrLeave ? (
                                  <select
                                    value={isNightOrEvening ? 'evening' : 'morning'}
                                    onChange={(e) => {
                                      const isEvening = e.target.value === 'evening';
                                      updateStaffShiftSchedule(
                                        staff.id,
                                        isEvening ? '01:00 PM' : '08:30 AM',
                                        isEvening ? '13:00 - 22:00' : '08:30 - 17:30'
                                      );
                                    }}
                                    aria-label={`Reassign monthly base shift for ${staff.name}`}
                                    className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-[10px] font-bold text-neutral-900 dark:text-white rounded px-2 py-1 focus:border-[#C59B27] focus:outline-none cursor-pointer"
                                  >
                                    <option value="morning">Morning (08:30-17:30)</option>
                                    <option value="evening">Evening (13:00-22:00)</option>
                                  </select>
                                ) : (
                                  <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-semibold">
                                    {staff.dutyShift || '08:30–17:30'} &bull; 1h Break
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SHIFT SWAP REQUESTS (2-STEP APPROVAL PROTOCOL) */}
          {activeTab === 'swaps' && canSeeSwapTab && (
            <div className="space-y-5">
              {/* Header explanation banner */}
              <div className="p-4 bg-gradient-to-r from-amber-50/80 via-white to-amber-50/80 dark:from-[#18181B] dark:via-[#1F190B] dark:to-[#18181B] border border-[#C59B27]/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="w-5 h-5 rounded-full bg-[#C59B27] text-black font-extrabold flex items-center justify-center text-xs">2</span>
                    <h4 className="text-sm font-extrabold text-neutral-900 dark:text-white">
                      Strict 2-Step Shift Swap Protocol
                    </h4>
                    {isSourcingMember && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white dark:bg-black/70 border border-[#C59B27]/40 text-[#8c6910] dark:text-[#DFB746]">
                        Private View: Showing only swaps involving {currentUser?.name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                    Shift swap requests are strictly between Sourcing Team members (Data Entry &amp; QC) and become active only after BOTH exchange colleague agreement and Sourcing Supervision (Youssef Ahmed / Karim Khamis) final approval.
                  </p>
                </div>

                {canSubmitSwap ? (
                  <button
                    onClick={() => setShowNewSwapModal(true)}
                    className="px-4 py-2 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Request Shift Swap</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-100 dark:bg-black/60 border border-neutral-300 dark:border-[#27272A] text-neutral-600 dark:text-slate-400 text-[11px] font-bold rounded-xl shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sourcing Team (DE / QC) Only</span>
                  </span>
                )}
              </div>

              {/* Status Filter Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-neutral-500 dark:text-slate-400">Filter Queue:</span>
                <button
                  type="button"
                  onClick={() => setSwapStatusFilter('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    swapStatusFilter === 'all'
                      ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                      : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A]'
                  }`}
                >
                  All Requests ({visibleShiftSwapRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSwapStatusFilter('pending_colleague')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    swapStatusFilter === 'pending_colleague'
                      ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                      : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A]'
                  }`}
                >
                  <span>⏳ Step 1: Awaiting Colleague</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${swapStatusFilter === 'pending_colleague' ? 'bg-black/15 text-black' : 'bg-amber-100 dark:bg-amber-400/20 text-amber-800 dark:text-amber-300'}`}>
                    {pendingColleagueCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSwapStatusFilter('pending_supervisor')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    swapStatusFilter === 'pending_supervisor'
                      ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                      : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A]'
                  }`}
                >
                  <span>🛡️ Step 2: Awaiting Supervisor</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${swapStatusFilter === 'pending_supervisor' ? 'bg-black/15 text-black' : 'bg-amber-100 dark:bg-amber-400/20 text-amber-800 dark:text-amber-300'}`}>
                    {pendingSupervisorCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSwapStatusFilter('approved')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    swapStatusFilter === 'approved'
                      ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                      : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A]'
                  }`}
                >
                  <span>✅ Authorized & Exchanged</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${swapStatusFilter === 'approved' ? 'bg-black/15 text-black' : 'bg-emerald-100 dark:bg-emerald-400/20 text-emerald-700 dark:text-emerald-300'}`}>
                    {visibleShiftSwapRequests.filter((s) => s.status === 'supervisor_approved').length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSwapStatusFilter('rejected')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    swapStatusFilter === 'rejected'
                      ? 'bg-[#C59B27] text-black font-extrabold shadow-sm'
                      : 'bg-white dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A]'
                  }`}
                >
                  <span>❌ Declined / Rejected</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${swapStatusFilter === 'rejected' ? 'bg-black/15 text-black' : 'bg-rose-100 dark:bg-rose-400/20 text-rose-700 dark:text-rose-300'}`}>
                    {visibleShiftSwapRequests.filter((s) => s.status === 'colleague_rejected' || s.status === 'supervisor_rejected').length}
                  </span>
                </button>
              </div>

              {swapFeedback && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
                  swapFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40'
                }`}>
                  <div className="flex items-center gap-2">
                    {swapFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />}
                    <span>{swapFeedback.message}</span>
                  </div>
                  <button onClick={() => setSwapFeedback(null)} className="text-xs opacity-75 hover:opacity-100 cursor-pointer">Dismiss</button>
                </div>
              )}

              {/* Shift Swap Requests List */}
              <div className="border border-neutral-200 dark:border-[#27272A] rounded-xl overflow-hidden bg-white dark:bg-[#121215]">
                <div className="p-3.5 bg-neutral-50 dark:bg-black/60 border-b border-neutral-200 dark:border-[#27272A] flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 dark:text-white">
                    {isSourcingMember ? 'My Shift Swap Requests' : 'Shift Swap Requests Queue'} ({
                      visibleShiftSwapRequests.filter((swap) => {
                        if (swapStatusFilter === 'pending_colleague') return swap.status === 'pending_colleague_approval';
                        if (swapStatusFilter === 'pending_supervisor') return swap.status === 'pending_supervisor_approval';
                        if (swapStatusFilter === 'approved') return swap.status === 'supervisor_approved';
                        if (swapStatusFilter === 'rejected') return swap.status === 'colleague_rejected' || swap.status === 'supervisor_rejected';
                        return true;
                      }).length
                    })
                  </h4>
                  <span className="text-[11px] text-neutral-500 dark:text-slate-400">
                    Step 1: Colleague Agreement &bull; Step 2: Final Supervisor Authorization
                  </span>
                </div>

                <div className="divide-y divide-neutral-200 dark:divide-[#27272A]">
                  {visibleShiftSwapRequests.filter((swap) => {
                    if (swapStatusFilter === 'pending_colleague') return swap.status === 'pending_colleague_approval';
                    if (swapStatusFilter === 'pending_supervisor') return swap.status === 'pending_supervisor_approval';
                    if (swapStatusFilter === 'approved') return swap.status === 'supervisor_approved';
                    if (swapStatusFilter === 'rejected') return swap.status === 'colleague_rejected' || swap.status === 'supervisor_rejected';
                    return true;
                  }).length === 0 ? (
                    <div className="p-8 text-center text-neutral-500 dark:text-slate-500 text-xs">
                      {canSubmitSwap
                        ? 'No shift swap requests match the selected filter for your profile. Click "Request Shift Swap" to initiate one.'
                        : 'No shift swap requests match the selected filter.'}
                    </div>
                  ) : (
                    visibleShiftSwapRequests
                      .filter((swap) => {
                        if (swapStatusFilter === 'pending_colleague') return swap.status === 'pending_colleague_approval';
                        if (swapStatusFilter === 'pending_supervisor') return swap.status === 'pending_supervisor_approval';
                        if (swapStatusFilter === 'approved') return swap.status === 'supervisor_approved';
                        if (swapStatusFilter === 'rejected') return swap.status === 'colleague_rejected' || swap.status === 'supervisor_rejected';
                        return true;
                      })
                      .map((swap) => {
                        const isPendingColleague = swap.status === 'pending_colleague_approval';
                        const isPendingSupervisor = swap.status === 'pending_supervisor_approval';
                        const isColleagueRejected = swap.status === 'colleague_rejected';
                        const isSupervisorApproved = swap.status === 'supervisor_approved';
                        const isSupervisorRejected = swap.status === 'supervisor_rejected';

                        return (
                          <div key={swap.id} className="p-4 hover:bg-neutral-50 dark:hover:bg-black/30 transition space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-[#C59B27]/15 border border-[#C59B27]/30 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746]">
                                  <ArrowRightLeft className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="text-xs font-extrabold text-neutral-900 dark:text-white flex items-center gap-2 flex-wrap">
                                    <span>{swap.requesterName}</span>
                                    <span className="text-neutral-500 dark:text-slate-500 text-[10px]">requests shift exchange with</span>
                                    <span className="text-[#8c6910] dark:text-[#DFB746]">{swap.targetColleagueName}</span>
                                  </div>
                                  <div className="text-[11px] text-neutral-600 dark:text-slate-400 mt-0.5">
                                    Scheduled Date: <span className="text-neutral-900 dark:text-white font-mono font-bold">{swap.swapDate}</span>
                                    <span className="mx-2 text-neutral-400 dark:text-slate-600">|</span>
                                    <span>{swap.requesterName} ({swap.requesterCurrentShift})</span>
                                    <span className="text-[#8c6910] dark:text-[#DFB746] mx-1">&harr;</span>
                                    <span>{swap.targetColleagueName} ({swap.targetCurrentShift})</span>
                                  </div>
                                </div>
                              </div>

                              {/* Status Badges for 2 Steps */}
                              <div className="flex items-center gap-2 flex-wrap">
                                {/* Step 1 Badge */}
                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-neutral-200 dark:border-[#27272A] bg-neutral-100 dark:bg-black">
                                  <span className="text-neutral-600 dark:text-slate-400">Step 1 (Colleague):</span>
                                  {isPendingColleague && (
                                    <span className="text-amber-700 dark:text-amber-400 animate-pulse font-black">Pending Colleague Review</span>
                                  )}
                                  {(isPendingSupervisor || isSupervisorApproved) && (
                                    <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-bold">
                                      <Check className="w-3 h-3" /> Colleague Agreed
                                    </span>
                                  )}
                                  {isColleagueRejected && (
                                    <span className="text-rose-700 dark:text-rose-400 font-bold">Colleague Declined</span>
                                  )}
                                </div>

                                {/* Step 2 Badge */}
                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-neutral-200 dark:border-[#27272A] bg-neutral-100 dark:bg-black">
                                  <span className="text-neutral-600 dark:text-slate-400">Step 2 (Supervisor):</span>
                                  {isPendingColleague && (
                                    <span className="text-neutral-500 dark:text-slate-500 italic">Locked (Awaiting Step 1)</span>
                                  )}
                                  {isPendingSupervisor && (
                                    <span className="text-[#8c6910] dark:text-[#DFB746] animate-pulse font-black">Awaiting Supervisor Authorization</span>
                                  )}
                                  {isSupervisorApproved && (
                                    <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-bold">
                                      <Check className="w-3 h-3" /> Final Authorized & Exchanged
                                    </span>
                                  )}
                                  {isSupervisorRejected && (
                                    <span className="text-rose-700 dark:text-rose-400 font-bold">Supervisor Declined</span>
                                  )}
                                  {isColleagueRejected && (
                                    <span className="text-neutral-500 dark:text-slate-500">Cancelled (Step 1 Failed)</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Reason & Remarks */}
                            <div className="text-xs bg-neutral-50 dark:bg-black/50 p-2.5 rounded-lg border border-neutral-200 dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="text-neutral-700 dark:text-slate-300">
                                <span className="font-bold text-neutral-600 dark:text-slate-400">Reason: </span>
                                <span>{swap.reason}</span>
                                {swap.colleagueRemarks && (
                                  <span className="ml-3 text-[11px] text-amber-700 dark:text-amber-300 italic">
                                    &bull; Colleague note: {swap.colleagueRemarks}
                                  </span>
                                )}
                                {swap.supervisorRemarks && (
                                  <span className="ml-3 text-[11px] text-emerald-700 dark:text-emerald-300 italic">
                                    &bull; Supervisor note: {swap.supervisorRemarks}
                                  </span>
                                )}
                              </div>

                              {/* Interactive Action Buttons (Strictly Gated) */}
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {/* Step 1 Actions (Target Exchange-With Colleague ONLY) */}
                                {isPendingColleague && (() => {
                                  const canColleagueAct = canRespondAsSwapColleague(currentUser, swap);
                                  return canColleagueAct ? (
                                    <>
                                      <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">Your Agreement ({swap.targetColleagueName}):</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          respondToShiftSwapAsColleague(swap.id, true, `Approved by ${currentUser.name}`);
                                          setSwapFeedback({
                                            type: 'success',
                                            message: `Colleague consent granted by ${currentUser.name}! Request forwarded to Sourcing Supervision for final approval.`
                                          });
                                        }}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition shadow-xs"
                                      >
                                        <UserCheck className="w-3 h-3" />
                                        <span>Agree to Swap</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          respondToShiftSwapAsColleague(swap.id, false, `Declined by ${currentUser.name}`);
                                          setSwapFeedback({
                                            type: 'error',
                                            message: `Shift swap request declined by colleague ${currentUser.name}.`
                                          });
                                        }}
                                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition shadow-xs"
                                      >
                                        <UserX className="w-3 h-3" />
                                        <span>Decline</span>
                                      </button>
                                    </>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-neutral-100 dark:bg-zinc-900 border border-neutral-300 dark:border-zinc-700 text-neutral-600 dark:text-slate-400 text-[10px] font-bold">
                                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                      <span>Agree to Swap locked: Only {swap.targetColleagueName} can agree or decline</span>
                                    </span>
                                  );
                                })()}

                                {/* Step 2 Actions (Sourcing Supervision ONLY) */}
                                {isPendingSupervisor && (() => {
                                  const canSupervisorAct = canAuthorizeSwapAsSupervisor(currentUser, swap);
                                  return canSupervisorAct ? (
                                    <>
                                      <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-bold">Sourcing Supervision ({currentUser.name}):</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          respondToShiftSwapAsSupervisor(swap.id, true, currentUser.name, 'Approved shift exchange.');
                                          setSwapFeedback({
                                            type: 'success',
                                            message: `Shift swap officially authorized by ${currentUser.name}! Schedules for ${swap.requesterName} and ${swap.targetColleagueName} are now active.`
                                          });
                                        }}
                                        className="px-2.5 py-1 bg-[#C59B27] hover:bg-[#DFB746] text-black rounded text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition shadow-xs"
                                      >
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>Authorize Swap &amp; Update Roster</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          respondToShiftSwapAsSupervisor(swap.id, false, currentUser.name, 'Operational staffing deficit on date.');
                                          setSwapFeedback({
                                            type: 'error',
                                            message: `Sourcing Supervision (${currentUser.name}) declined the shift swap request.`
                                          });
                                        }}
                                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-rose-200 dark:border-transparent text-rose-700 dark:text-rose-300 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                                      >
                                        <X className="w-3 h-3" />
                                        <span>Decline</span>
                                      </button>
                                    </>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-neutral-100 dark:bg-zinc-900 border border-neutral-300 dark:border-zinc-700 text-neutral-600 dark:text-slate-400 text-[10px] font-bold">
                                      <Lock className="w-3 h-3 text-[#8c6910] dark:text-[#DFB746]" />
                                      <span>Awaiting Sourcing Supervision Approval (Youssef Ahmed / Karim Khamis)</span>
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SPECIALIST ANNUAL LEAVE STATUS & UTILIZATION */}
          {activeTab === 'leave' && (() => {
            const leaveSnapshots = visibleLeaveMembers.map((m) => ({
              member: m,
              snap: getMemberLeaveSnapshot(m),
            }));
            const totalAllowance = leaveSnapshots.reduce((sum, item) => sum + item.snap.totalDays, 0);
            const totalUsed = roundToQuarter(leaveSnapshots.reduce((sum, item) => sum + item.snap.usedDays, 0));
            const totalRemaining = roundToQuarter(leaveSnapshots.reduce((sum, item) => sum + item.snap.remainingDays, 0));
            const totalShortHours = roundToQuarter(leaveSnapshots.reduce((sum, item) => sum + item.snap.shortHours, 0));
            const sourcingLeaveList = visibleLeaveRequests.filter((r) => r.department === 'sourcing_team');
            const executiveLeaveList = visibleLeaveRequests.filter(
              (r) => r.department === 'market_manager' || r.department === 'sourcing_leadership'
            );

            return (
            <div className="space-y-5">
              {/* Summary KPIs (Live & Privacy-Scoped) */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                      {isPersonalDuty ? 'My Annual Allowance' : 'Total Team Allowance'}
                    </span>
                    <div className="text-xl font-extrabold text-neutral-900 dark:text-white mt-0.5 tabular-nums">
                      {formatLeaveDays(isPersonalDuty ? totalAllowance : leaveSnapshots[0]?.snap.totalDays ?? 30)} Days
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-slate-400">
                      {isPersonalDuty ? 'Nirvana Standard Policy' : `Across ${visibleLeaveMembers.length} Team Members`}
                    </span>
                  </div>
                  <CalendarDays className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                      {isPersonalDuty ? 'My Days Used' : 'Team Days Used'}
                    </span>
                    <div className="text-xl font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-0.5 tabular-nums">
                      {formatLeaveDays(totalUsed)} Days
                    </div>
                    <span className="text-[10px] text-amber-700 dark:text-amber-400">
                      {isPersonalDuty ? 'Auto-deducted on approval' : `Across ${visibleLeaveMembers.length} Staff`}
                    </span>
                  </div>
                  <UserCheck className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                      {isPersonalDuty ? 'My Remaining Balance' : 'Total Days Remaining'}
                    </span>
                    <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                      {formatLeaveDays(totalRemaining)} Days
                    </div>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300">Auto-Calculated Balance</span>
                  </div>
                  <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 ml-2" />
                </div>

                <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Short Permissions</span>
                    <div className="text-xl font-extrabold text-[#8c6910] dark:text-[#DFB746] mt-0.5 tabular-nums">
                      {formatLeaveDays(totalShortHours)} Hours
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-slate-400">¼ &amp; ½ Day Grants</span>
                  </div>
                  <Clock className="w-6 h-6 text-[#8c6910] dark:text-[#DFB746] shrink-0 ml-2" />
                </div>
              </div>

              {leaveFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40 text-xs font-semibold flex items-center justify-between">
                  <span>{leaveFeedback}</span>
                  <button type="button" aria-label="Dismiss leave notification" onClick={() => setLeaveFeedback(null)} className="text-xs opacity-75 hover:opacity-100 cursor-pointer">Dismiss</button>
                </div>
              )}

              {/* HEAD OF CONTRACTING ONLY: Starting Remaining Leave Balance Editor for Entire Team */}
              {isHead && <TeamLeaveBalanceEditor compact />}

              {/* LEAVE APPROVAL QUEUES (Sourcing members & Market Managers see ONLY their own leave requests) */}
              <div className={`grid grid-cols-1 ${!isPersonalDuty ? 'lg:grid-cols-2' : ''} gap-4`}>
                {/* 1. SOURCING TEAM LEAVE REQUESTS -> APPROVAL BY SOURCING LEADERSHIP (Hidden for Market Managers) */}
                {!isMM && (
                <div className="p-4 bg-gradient-to-br from-emerald-50/70 via-white to-neutral-50 dark:from-black dark:via-[#0e1414] dark:to-black border border-emerald-300 dark:border-emerald-500/40 rounded-2xl shadow-md space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-200 dark:border-[#27272A] pb-2.5 gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 flex items-center justify-center font-bold text-xs">
                        📥
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          {isSourcingMember ? `My Leave Requests (${currentUser?.name})` : 'Sourcing Team Leave Requests'}
                        </h4>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block">
                          {isSourcingMember
                            ? 'Private View: Your submitted leave requests only • Final Approval: Sourcing Supervision'
                            : 'Final Approval: Sourcing Leadership (Youssef Ahmed & Karim Khamis)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isSourcingMember && (
                        <button
                          type="button"
                          onClick={() => {
                            setLeaveStaffId(currentUser.id);
                            setShowLeaveModal(true);
                          }}
                          className="px-2.5 py-1 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-[11px] rounded-lg transition flex items-center gap-1 cursor-pointer"
                        >
                          <CalendarDays className="w-3 h-3" />
                          <span>Request Leave</span>
                        </button>
                      )}
                      <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-mono font-bold px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-500/30">
                        {sourcingLeaveList.filter(r => r.status === 'pending_sourcing_leadership' || r.status === 'recall_pending_sourcing_leadership').length} Pending
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {sourcingLeaveList.length === 0 ? (
                      <div className="text-center py-6 text-neutral-500 dark:text-slate-500 text-xs">
                        {isSourcingMember
                          ? 'You have no submitted leave requests.'
                          : 'No leave requests submitted for sourcing specialists.'}
                      </div>
                    ) : (
                      sourcingLeaveList.map((req) => {
                        const staffObj = teamMembers.find((m) => m.name === req.staffName || m.id === req.staffId);
                        const staffSnap = staffObj ? getMemberLeaveSnapshot(staffObj) : null;
                        const deductDays =
                          req.leaveType === 'annual_leave' || req.leaveType === 'emergency_leave' || req.leaveType === 'short_permission'
                            ? parseLeavePeriodDays(req.leavePeriod, req.startDate, req.endDate)
                            : 0;
                        const restoreDays =
                          typeof req.deductedDays === 'number' ? req.deductedDays : deductDays;
                        const restoreHours =
                          typeof req.deductedHours === 'number'
                            ? req.deductedHours
                            : req.leaveType === 'short_permission' || restoreDays < 1
                            ? roundToQuarter(restoreDays * 8)
                            : 0;
                        const wasApprovedBeforeRecall =
                          !req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved';
                        const canRecallThis = canRecallLeaveRequest(currentUser, req);
                        const canReviewRecall = canApproveOrRejectLeaveRecall(currentUser, req);
                        const isRecallPending = req.status === 'recall_pending_sourcing_leadership';
                        const isRecalled = req.status === 'recalled';

                        return (
                        <div key={req.id} className="p-3 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-neutral-900 dark:text-white text-xs">{req.staffName}</div>
                              <span className="text-[10px] text-neutral-500 dark:text-slate-400 capitalize">{req.staffRole.replace(/_/g, ' ')}</span>
                            </div>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                              req.status === 'approved'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/50'
                                : req.status === 'recalled'
                                ? 'bg-neutral-100 dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                                : req.status === 'recall_pending_sourcing_leadership'
                                ? 'bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/50'
                                : req.status === 'rejected'
                                ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/50'
                                : 'bg-amber-50 dark:bg-amber-950 text-[#8c6910] dark:text-[#DFB746] border-amber-300 dark:border-[#C59B27]/50'
                            }`}>
                              {req.status === 'approved'
                                ? 'Approved'
                                : req.status === 'recalled'
                                ? 'Recalled · Balance Restored'
                                : req.status === 'recall_pending_sourcing_leadership'
                                ? 'Recall Pending Sourcing Supervision'
                                : req.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Sourcing Supervision'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="bg-neutral-100 dark:bg-[#18181B] text-neutral-800 dark:text-slate-200 px-2 py-0.5 rounded font-semibold border border-neutral-200 dark:border-[#27272A]">
                              {req.leaveType.replace(/_/g, ' ').toUpperCase()}
                            </span>
                            <span className="bg-neutral-100 dark:bg-[#18181B] text-[#8c6910] dark:text-[#DFB746] px-2 py-0.5 rounded font-mono font-bold border border-neutral-200 dark:border-[#27272A]">
                              {req.leavePeriod}
                            </span>
                            <span className="text-neutral-500 dark:text-slate-400 text-[10px] font-mono tabular-nums">
                              {req.startDate} {req.startDate !== req.endDate ? `to ${req.endDate}` : ''}
                            </span>
                          </div>

                          {req.status === 'pending_sourcing_leadership' && staffSnap && deductDays > 0 && (
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-mono tabular-nums bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/20 px-2 py-1 rounded">
                              Auto-deduction on approval: -{formatLeaveDays(deductDays)} Days (Remaining: {formatLeaveDays(staffSnap.remainingDays)} &rarr; {formatLeaveDays(Math.max(0, roundToQuarter(staffSnap.remainingDays - deductDays)))} Days)
                            </div>
                          )}

                          {isRecallPending && (
                            <div className="text-[10px] text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 px-2.5 py-1.5 rounded space-y-1">
                              <div className="font-bold">
                                Recall Requested{req.recallReason ? `: "${req.recallReason}"` : ''}
                              </div>
                              {wasApprovedBeforeRecall && (restoreDays > 0 || restoreHours > 0) && (
                                <div className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
                                  On approval: +{formatLeaveDays(restoreDays)} Day(s)
                                  {restoreHours > 0 ? ` (${formatLeaveDays(restoreHours)}h)` : ''} returned to staff balance
                                </div>
                              )}
                            </div>
                          )}

                          <p className="text-[11px] text-neutral-700 dark:text-slate-300 italic bg-neutral-50 dark:bg-[#121215] p-2 rounded-lg border border-neutral-200 dark:border-[#27272A]">
                            "{req.reason}"
                          </p>

                          {req.status === 'pending_sourcing_leadership' ? (
                            <div className="space-y-2 pt-1 border-t border-neutral-200 dark:border-[#27272A]">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                {canApproveOrRejectLeaveRequest(currentUser, req) ? (
                                  <div className="flex items-center gap-2 ml-auto">
                                    <button
                                      type="button"
                                      onClick={() => handleRejectLeave(req.id, currentUser.name)}
                                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/70 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-200 text-[11px] font-bold rounded-lg transition cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveLeave(req.id, currentUser.name)}
                                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold rounded-lg shadow-sm transition flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Approve ({currentUser.name})</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center gap-1.5">
                                    <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>Sourcing Supervision Approval Only (Youssef Ahmed / Karim Khamis)</span>
                                  </div>
                                )}
                                {canRecallThis && recallTargetId !== req.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRecallTargetId(req.id);
                                      setRecallReasonInput('');
                                    }}
                                    className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Recall Leave</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : isRecallPending ? (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-200 dark:border-[#27272A] flex-wrap">
                              {canReviewRecall ? (
                                <>
                                  <span className="text-[10px] text-sky-700 dark:text-sky-300 font-bold">
                                    Sourcing Supervision Recall Review:
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleRejectLeaveRecall(req.id, currentUser.name)}
                                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-rose-200 dark:border-transparent text-rose-700 dark:text-rose-300 text-[11px] font-bold rounded-lg transition cursor-pointer"
                                    >
                                      Reject Recall
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveLeaveRecall(req.id, currentUser.name)}
                                      className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Approve Recall &amp; Return Balance</span>
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center gap-1.5">
                                  <Lock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                                  <span>Recall Approval Only: Sourcing Supervision (Youssef Ahmed / Karim Khamis)</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="pt-1 border-t border-neutral-200 dark:border-[#27272A] space-y-2">
                              <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                                <span>
                                  {isRecalled ? 'Recall approved by: ' : 'Reviewed by: '}
                                  <strong className="text-neutral-900 dark:text-white">
                                    {isRecalled
                                      ? req.recallReviewedBy || 'Sourcing Supervision'
                                      : req.reviewedBy || 'Sourcing Supervision'}
                                  </strong>
                                  {isRecalled && req.recallReviewNotes ? ` · ${req.recallReviewNotes}` : ''}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono">
                                    {(isRecalled ? req.recallReviewedAt : req.reviewedAt)?.split('T')[0] || ''}
                                  </span>
                                  {canRecallThis && recallTargetId !== req.id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRecallTargetId(req.id);
                                        setRecallReasonInput('');
                                      }}
                                      className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Recall Leave</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {canRecallThis && recallTargetId === req.id && (
                            <div className="p-2.5 rounded-lg bg-sky-50/70 dark:bg-[#121215] border border-sky-300 dark:border-sky-500/40 space-y-2">
                              <label className="block text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                Recall Reason (Routed to Sourcing Supervision for approval)
                              </label>
                              <input
                                type="text"
                                value={recallReasonInput}
                                onChange={(e) => setRecallReasonInput(e.target.value)}
                                placeholder="e.g., Plans changed, returning to active duty..."
                                className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded px-2.5 py-1.5 text-xs text-neutral-900 dark:text-white focus:border-sky-500 focus:outline-none"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setRecallTargetId(null)}
                                  className="px-2.5 py-1 bg-neutral-200 hover:bg-neutral-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-neutral-700 dark:text-slate-300 text-[10px] font-bold rounded cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSubmitLeaveRecall(req.id, req.department)}
                                  className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-extrabold rounded cursor-pointer"
                                >
                                  Confirm Recall Request
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        );
                      })
                    )}
                  </div>
                </div>
                )}

                {/* 2. MM & SOURCING SUPERVISION LEAVE REQUESTS -> HIDDEN FROM SOURCING TEAM MEMBERS */}
                {!isSourcingMember && (
                <div className="p-4 bg-gradient-to-br from-amber-50/70 via-white to-neutral-50 dark:from-black dark:via-[#16140e] dark:to-black border border-[#C59B27]/50 rounded-2xl shadow-md space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-200 dark:border-[#27272A] pb-2.5 gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#C59B27]/15 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40 flex items-center justify-center font-bold text-xs">
                        👔
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider">
                          {isMM ? `My Leave Requests (${currentUser?.name})` : 'MM & Sourcing Supervision Requests'}
                        </h4>
                        <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-bold block">
                          {isMM
                            ? 'Private View: Your submitted leave requests only • Final Approval: Head of Contracting (Amer Alnajjar)'
                            : 'Exclusive Approval: Head of Contracting (Amer Alnajjar)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isMM && (
                        <button
                          type="button"
                          onClick={() => {
                            if (currentUser?.id) {
                              setLeaveStaffId(currentUser.id);
                            }
                            setShowLeaveModal(true);
                          }}
                          className="px-2.5 py-1 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-[11px] rounded-lg transition flex items-center gap-1 cursor-pointer"
                        >
                          <CalendarDays className="w-3 h-3" />
                          <span>Request Leave</span>
                        </button>
                      )}
                      <span className="text-[10px] bg-[#C59B27]/15 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] font-mono font-bold px-2 py-0.5 rounded-full border border-[#C59B27]/40">
                        {executiveLeaveList.filter(r => r.status === 'pending_head_of_contracting' || r.status === 'recall_pending_head_of_contracting').length} Pending
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {executiveLeaveList.length === 0 ? (
                      <div className="text-center py-6 text-neutral-500 dark:text-slate-500 text-xs">
                        {isMM
                          ? 'You have no submitted leave requests.'
                          : 'No leave requests submitted for Market Managers or Sourcing Supervision.'}
                      </div>
                    ) : (
                      executiveLeaveList.map((req) => {
                        const staffObj = teamMembers.find((m) => m.name === req.staffName || m.id === req.staffId);
                        const staffSnap = staffObj ? getMemberLeaveSnapshot(staffObj) : null;
                        const deductDays =
                          req.leaveType === 'annual_leave' || req.leaveType === 'emergency_leave' || req.leaveType === 'short_permission'
                            ? parseLeavePeriodDays(req.leavePeriod, req.startDate, req.endDate)
                            : 0;
                        const restoreDays =
                          typeof req.deductedDays === 'number' ? req.deductedDays : deductDays;
                        const restoreHours =
                          typeof req.deductedHours === 'number'
                            ? req.deductedHours
                            : req.leaveType === 'short_permission' || restoreDays < 1
                            ? roundToQuarter(restoreDays * 8)
                            : 0;
                        const wasApprovedBeforeRecall =
                          !req.previousStatusBeforeRecall || req.previousStatusBeforeRecall === 'approved';
                        const canRecallThis = canRecallLeaveRequest(currentUser, req);
                        const canReviewRecall = canApproveOrRejectLeaveRecall(currentUser, req);
                        const isRecallPending = req.status === 'recall_pending_head_of_contracting';
                        const isRecalled = req.status === 'recalled';

                        return (
                        <div key={req.id} className="p-3 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-neutral-900 dark:text-white text-xs">{req.staffName}</div>
                              <span className="text-[10px] text-neutral-500 dark:text-slate-400 capitalize">{req.staffRole.replace(/_/g, ' ')}</span>
                            </div>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                              req.status === 'approved'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/50'
                                : req.status === 'recalled'
                                ? 'bg-neutral-100 dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                                : req.status === 'recall_pending_head_of_contracting'
                                ? 'bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/50'
                                : req.status === 'rejected'
                                ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/50'
                                : 'bg-amber-50 dark:bg-amber-950 text-[#8c6910] dark:text-[#DFB746] border-amber-300 dark:border-[#C59B27]/50'
                            }`}>
                              {req.status === 'approved'
                                ? 'Approved'
                                : req.status === 'recalled'
                                ? 'Recalled · Balance Restored'
                                : req.status === 'recall_pending_head_of_contracting'
                                ? 'Recall Pending Head of Contracting'
                                : req.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Head of Contracting'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="bg-neutral-100 dark:bg-[#18181B] text-neutral-800 dark:text-slate-200 px-2 py-0.5 rounded font-semibold border border-neutral-200 dark:border-[#27272A]">
                              {req.leaveType.replace(/_/g, ' ').toUpperCase()}
                            </span>
                            <span className="bg-neutral-100 dark:bg-[#18181B] text-[#8c6910] dark:text-[#DFB746] px-2 py-0.5 rounded font-mono font-bold border border-neutral-200 dark:border-[#27272A]">
                              {req.leavePeriod}
                            </span>
                            <span className="text-neutral-500 dark:text-slate-400 text-[10px] font-mono tabular-nums">
                              {req.startDate} {req.startDate !== req.endDate ? `to ${req.endDate}` : ''}
                            </span>
                          </div>

                          {req.status === 'pending_head_of_contracting' && staffSnap && deductDays > 0 && (
                            <div className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-mono tabular-nums bg-[#C59B27]/10 border border-[#C59B27]/30 px-2 py-1 rounded">
                              Auto-deduction on approval: -{formatLeaveDays(deductDays)} Days (Remaining: {formatLeaveDays(staffSnap.remainingDays)} &rarr; {formatLeaveDays(Math.max(0, roundToQuarter(staffSnap.remainingDays - deductDays)))} Days)
                            </div>
                          )}

                          {isRecallPending && (
                            <div className="text-[10px] text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 px-2.5 py-1.5 rounded space-y-1">
                              <div className="font-bold">
                                Recall Requested{req.recallReason ? `: "${req.recallReason}"` : ''}
                              </div>
                              {wasApprovedBeforeRecall && (restoreDays > 0 || restoreHours > 0) && (
                                <div className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
                                  On approval: +{formatLeaveDays(restoreDays)} Day(s)
                                  {restoreHours > 0 ? ` (${formatLeaveDays(restoreHours)}h)` : ''} returned to staff balance
                                </div>
                              )}
                            </div>
                          )}

                          <p className="text-[11px] text-neutral-700 dark:text-slate-300 italic bg-neutral-50 dark:bg-[#121215] p-2 rounded-lg border border-neutral-200 dark:border-[#27272A]">
                            "{req.reason}"
                          </p>

                          {req.status === 'pending_head_of_contracting' ? (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-200 dark:border-[#27272A] flex-wrap">
                              {canApproveOrRejectLeaveRequest(currentUser, req) ? (
                                <div className="flex items-center gap-2 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleRejectLeave(req.id, currentUser.name)}
                                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/70 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-200 text-[11px] font-bold rounded-lg transition cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveLeave(req.id, currentUser.name)}
                                    className="px-3 py-1 bg-[#C59B27] hover:bg-[#DFB746] text-black text-[11px] font-black rounded-lg shadow-sm transition flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Approve ({currentUser.name})</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center gap-1.5">
                                  <Lock className="w-3 h-3 text-[#8c6910] dark:text-[#DFB746]" />
                                  <span>Head of Contracting Approval Only (Amer Alnajjar)</span>
                                </div>
                              )}
                              {canRecallThis && recallTargetId !== req.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRecallTargetId(req.id);
                                    setRecallReasonInput('');
                                  }}
                                  className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Recall Leave</span>
                                </button>
                              )}
                            </div>
                          ) : isRecallPending ? (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-200 dark:border-[#27272A] flex-wrap">
                              {canReviewRecall ? (
                                <>
                                  <span className="text-[10px] text-sky-700 dark:text-sky-300 font-bold">
                                    Head of Contracting Recall Review:
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleRejectLeaveRecall(req.id, currentUser.name)}
                                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-rose-200 dark:border-transparent text-rose-700 dark:text-rose-300 text-[11px] font-bold rounded-lg transition cursor-pointer"
                                    >
                                      Reject Recall
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleApproveLeaveRecall(req.id, currentUser.name)}
                                      className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Approve Recall &amp; Return Balance</span>
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center gap-1.5">
                                  <Lock className="w-3 h-3 text-[#8c6910] dark:text-[#DFB746]" />
                                  <span>Recall Approval Only: Head of Contracting (Amer Alnajjar)</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="pt-1 border-t border-neutral-200 dark:border-[#27272A]">
                              <div className="text-[10px] text-neutral-500 dark:text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                                <span>
                                  {isRecalled ? 'Recall approved by: ' : 'Reviewed by: '}
                                  <strong className="text-neutral-900 dark:text-white">
                                    {isRecalled
                                      ? req.recallReviewedBy || 'Amer Alnajjar'
                                      : req.reviewedBy || 'Amer Alnajjar'}
                                  </strong>
                                  {isRecalled && req.recallReviewNotes ? ` · ${req.recallReviewNotes}` : ''}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono">
                                    {(isRecalled ? req.recallReviewedAt : req.reviewedAt)?.split('T')[0] || ''}
                                  </span>
                                  {canRecallThis && recallTargetId !== req.id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRecallTargetId(req.id);
                                        setRecallReasonInput('');
                                      }}
                                      className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-sky-300 dark:border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Recall Leave</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {canRecallThis && recallTargetId === req.id && (
                            <div className="p-2.5 rounded-lg bg-sky-50/70 dark:bg-[#121215] border border-sky-300 dark:border-sky-500/40 space-y-2">
                              <label className="block text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                Recall Reason (Routed to Head of Contracting for approval)
                              </label>
                              <input
                                type="text"
                                value={recallReasonInput}
                                onChange={(e) => setRecallReasonInput(e.target.value)}
                                placeholder="e.g., Plans changed, returning to active duty..."
                                className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded px-2.5 py-1.5 text-xs text-neutral-900 dark:text-white focus:border-sky-500 focus:outline-none"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setRecallTargetId(null)}
                                  className="px-2.5 py-1 bg-neutral-200 hover:bg-neutral-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-neutral-700 dark:text-slate-300 text-[10px] font-bold rounded cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSubmitLeaveRecall(req.id, req.department)}
                                  className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-extrabold rounded cursor-pointer"
                                >
                                  Confirm Recall Request
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        );
                      })
                    )}
                  </div>
                </div>
                )}
              </div>

              {/* Leave Table (Scoped to personal balance only for Sourcing Team members & Market Managers) */}
              <div className="border border-neutral-200 dark:border-[#27272A] rounded-xl overflow-hidden bg-white dark:bg-[#121215]">
                <div className="p-3.5 bg-neutral-50 dark:bg-black/60 border-b border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 dark:text-white">
                      {isPersonalDuty
                        ? `My Annual Leave & Permission Balance (${currentUser?.name})`
                        : 'Specialist Annual Leave & Permission Utilization (30-Day Allowance)'}
                    </h4>
                    <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                      Standard allowance: 30 days &bull; Quarter-day (2h) &amp; Half-day (4h) short permissions auto-deducted on approval
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {canViewLeaveSummary && (
                      <button
                        type="button"
                        onClick={() => setShowTeamLeaveSummary(true)}
                        className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-black dark:hover:bg-[#1a1812] text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/50 font-extrabold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Team Leave Summary Report</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isPersonalDuty && currentUser?.id) {
                          setLeaveStaffId(currentUser.id);
                        }
                        setShowLeaveModal(true);
                      }}
                      className="px-3.5 py-1.5 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold text-xs rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>{isPersonalDuty ? 'Request Leave' : 'Log Leave / Short Permission'}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-100 dark:bg-[#18181B] text-neutral-600 dark:text-slate-300 uppercase text-[10px] font-extrabold border-b border-neutral-200 dark:border-[#27272A]">
                      <tr>
                        <th className="py-3 px-3">Specialist Name</th>
                        <th className="py-3 px-3">Allowance</th>
                        <th className="py-3 px-3">Used Days</th>
                        <th className="py-3 px-3">Remaining Balance</th>
                        <th className="py-3 px-3">Short Permissions (Hours)</th>
                        <th className="py-3 px-3">Sick Leave Used</th>
                        <th className="py-3 px-3">Status</th>
                        {!isPersonalDuty && <th className="py-3 px-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-[#27272A]">
                      {leaveSnapshots.map(({ member: m, snap }) => (
                          <tr key={m.id} className="hover:bg-neutral-50 dark:hover:bg-black/40 transition">
                            <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                              <StaffAvatar name={m.name} role={m.role} staffColorHex={m.staffColorHex} size="sm" />
                              <div>
                                <span className="font-extrabold">{m.name}</span>
                                <div className="text-[10px] text-neutral-500 dark:text-slate-400 capitalize">{m.role.replace(/_/g, ' ')}</div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-neutral-700 dark:text-slate-300">
                              {formatLeaveDays(snap.totalDays)} Days
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#8c6910] dark:text-[#DFB746]">
                              {formatLeaveDays(snap.usedDays)} Days
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 min-w-[60px]">
                                  {formatLeaveDays(snap.remainingDays)} Days
                                </span>
                                <div className="w-20 bg-neutral-200 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-500 rounded-full"
                                    style={{ width: `${snap.percentRemaining}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-700 dark:text-slate-300">
                              {formatLeaveDays(snap.shortHours)} Hours ({formatLeaveDays(snap.shortHours / 8)} Days)
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-500 dark:text-slate-400">
                              {formatLeaveDays(snap.sickDays)} Days
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${
                                m.leaveStatus === 'yearly_vacation' || m.leaveStatus === 'on_annual_leave'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/30'
                                  : m.leaveStatus === 'short_leave'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-[#8c6910] dark:text-[#DFB746] border-[#c59b27]/50 dark:border-[#C59B27]/40'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                              }`}>
                                {m.leaveStatus ? m.leaveStatus.replace(/_/g, ' ') : 'Active Duty'}
                              </span>
                            </td>
                            {!isPersonalDuty && (
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLeaveStaffId(m.id);
                                    setShowLeaveModal(true);
                                  }}
                                  className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 dark:bg-black border border-neutral-300 dark:border-[#27272A] hover:border-[#C59B27] text-[10px] font-bold text-neutral-800 dark:text-slate-200 hover:text-neutral-900 dark:hover:text-white rounded cursor-pointer transition"
                                >
                                  Log Leave
                                </button>
                              </td>
                            )}
                          </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            );
          })()}

          {/* TAB 4: ATTENDANCE LOG & WORKSTATION IP POLICY (Head: All Staff | Supervision: Sourcing | MM: Own) */}
          {activeTab === 'clockin' && canSeeAttendanceLog && (
            <div className="space-y-5">
              {/* Anti-Fraud Hardware & Smartphone Blocking Architecture Banner */}
              <div className="p-4 bg-white dark:bg-[#121215] border border-neutral-200 dark:border-[#27272A] rounded-xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#8c6910] dark:text-[#DFB746] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h5 className="text-xs font-extrabold text-neutral-900 dark:text-white uppercase tracking-wider">
                    Anti-Fraud Workstation IP Policy Enforced
                  </h5>
                  <p className="text-xs text-neutral-600 dark:text-slate-400 leading-relaxed">
                    Attendance timestamps are cryptographically bound to office desktop LAN IP addresses (10.100.x.x / 192.168.100.x). Mobile smartphone logins are rejected from clock-in submission and flagged to Sourcing Supervisors. Daily clock-in is triggered from the workstation bar at the top of the dashboard.
                  </p>
                </div>
              </div>

              {/* Attendance Log Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-600 dark:text-slate-400">
                      {attendanceLogScope === 'own'
                        ? `My Attendance Records (${visibleAttendanceRecords.length})`
                        : attendanceLogScope === 'sourcing_team'
                        ? `Sourcing Team Attendance Records (${visibleAttendanceRecords.length})`
                        : `Daily Staff Attendance Records (${visibleAttendanceRecords.length})`}
                    </h4>
                    <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                      {attendanceLogScope === 'own'
                        ? `Personal Attendance & Workstation Clock-In Log for ${currentUser?.name}`
                        : attendanceLogScope === 'sourcing_team'
                        ? 'Scoped to Sourcing Team (Data Entry, Quality Control & Stop-Sell Duty)'
                        : 'Full Staff Oversight (All Contracting, Supervision & Sourcing Personnel)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="text-xs text-[#8c6910] dark:text-[#DFB746] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Log (CSV)</span>
                  </button>
                </div>

                <div className="border border-neutral-200 dark:border-[#27272A] rounded-xl overflow-hidden bg-white dark:bg-[#121215]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-100 dark:bg-[#18181B] text-neutral-600 dark:text-slate-300 uppercase text-[10px] font-extrabold border-b border-neutral-200 dark:border-[#27272A]">
                      <tr>
                        <th className="py-2.5 px-3">Staff Member</th>
                        <th className="py-2.5 px-3">Scheduled Shift</th>
                        <th className="py-2.5 px-3">Login Time</th>
                        <th className="py-2.5 px-3">Clock-Out Time</th>
                        <th className="py-2.5 px-3">Device / Terminal</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Network IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-[#27272A]">
                      {visibleAttendanceRecords.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 px-3 text-center text-xs text-neutral-500 dark:text-slate-400">
                            No attendance records found for your authorized staff scope.
                          </td>
                        </tr>
                      ) : (
                        visibleAttendanceRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-black/30 transition">
                            <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-white">
                              {rec.memberName}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-neutral-700 dark:text-slate-300">
                              {rec.scheduledShiftStart}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#8c6910] dark:text-[#DFB746] tabular-nums">
                              {rec.loginFormatted}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">
                              {rec.logoutFormatted ? (
                                <span className="font-bold text-sky-700 dark:text-sky-300">{rec.logoutFormatted}</span>
                              ) : rec.status === 'mobile_blocked' ? (
                                <span className="text-[11px] text-neutral-400 dark:text-slate-500">—</span>
                              ) : (
                                <span className="text-[11px] text-emerald-700 dark:text-emerald-400/90 font-medium">On Duty</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="flex items-center gap-1 text-[11px]">
                                {rec.deviceType === 'mobile' ? (
                                  <>
                                    <Smartphone className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                    <span className="text-rose-700 dark:text-rose-300 font-bold">Mobile Phone</span>
                                  </>
                                ) : (
                                  <>
                                    <Monitor className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-neutral-700 dark:text-slate-200">Workstation</span>
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                rec.status === 'present_ontime'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30'
                                  : rec.status === 'present_late'
                                  ? 'bg-amber-50 dark:bg-amber-950/80 text-[#8c6910] dark:text-[#DFB746] border border-[#c59b27]/50 dark:border-[#C59B27]/40'
                                  : 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 font-extrabold'
                              }`}>
                                {rec.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-neutral-500 dark:text-slate-400 font-mono">
                              {rec.networkLocation}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* NEW SHIFT SWAP MODAL */}
      {showNewSwapModal && canSubmitSwap && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-neutral-900/50 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[#121215] border border-[#C59B27]/60 rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-[#27272A] pb-3">
              <h4 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-[#8c6910] dark:text-[#DFB746]" />
                <span>Submit Shift Swap Request</span>
              </h4>
              <button type="button" aria-label="Close shift swap modal" onClick={() => setShowNewSwapModal(false)} className="text-neutral-500 hover:text-neutral-900 dark:text-slate-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateShiftSwap} className="space-y-4 text-xs">
              <div className="p-3 bg-neutral-50 dark:bg-black/50 border border-neutral-200 dark:border-[#27272A] rounded-xl text-neutral-700 dark:text-slate-300 text-[11px] leading-relaxed">
                <strong>Workflow Protocol:</strong> Shift swaps are strictly allowed between Sourcing Team members (Data Entry &amp; Quality Control). Step 1 requires agreement from the selected exchange colleague, followed by final Sourcing Supervision (Youssef Ahmed / Karim Khamis) approval.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Requester (DE / QC Specialist)</label>
                  <select
                    value={swapRequesterId}
                    disabled={canSubmitSwap}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSwapRequesterId(id);
                      const req = sourcingSwapEligibleMembers.find((m) => m.id === id);
                      if (req) {
                        const isEve = req.dutyShift?.includes('13:00') || req.shiftStartTime === '01:00 PM';
                        setSwapRequesterShift(isEve ? '13:00 - 22:00 (Evening)' : '08:30 - 17:30 (Morning)');
                      }
                      if (swapColleagueId === id) {
                        const other = sourcingSwapEligibleMembers.find((m) => m.id !== id);
                        if (other) {
                          setSwapColleagueId(other.id);
                          const collEve = other.dutyShift?.includes('13:00') || other.shiftStartTime === '01:00 PM';
                          setSwapColleagueShift(collEve ? '13:00 - 22:00 (Evening)' : '08:30 - 17:30 (Morning)');
                        }
                      }
                    }}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-bold focus:border-[#C59B27] focus:outline-none disabled:opacity-80"
                  >
                    {sourcingSwapEligibleMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.name} ({m.role === 'sourcing_qc' ? 'QC' : 'DE'} &bull; {m.dutyShift || '08:30'})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Exchange With Staff (Step 1 Agreement)</label>
                  <select
                    value={swapColleagueId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSwapColleagueId(id);
                      const coll = sourcingSwapEligibleMembers.find((m) => m.id === id);
                      if (coll) {
                        const isEve = coll.dutyShift?.includes('13:00') || coll.shiftStartTime === '01:00 PM';
                        setSwapColleagueShift(isEve ? '13:00 - 22:00 (Evening)' : '08:30 - 17:30 (Morning)');
                      }
                    }}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-bold focus:border-[#C59B27] focus:outline-none"
                  >
                    {sourcingSwapEligibleMembers.filter((m) => m.id !== swapRequesterId).map((m) => (
                      <option key={m.id} value={m.id}>{m.name} ({m.role === 'sourcing_qc' ? 'QC' : 'DE'} &bull; {m.dutyShift || '13:00'})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Requester Scheduled Date</label>
                  <input
                    type="date"
                    value={swapDate}
                    onChange={(e) => setSwapDate(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-mono focus:border-[#C59B27] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Target Colleague Date</label>
                  <input
                    type="date"
                    value={swapTargetDate}
                    onChange={(e) => setSwapTargetDate(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-mono focus:border-[#C59B27] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Requester Current Shift</label>
                  <select
                    value={swapRequesterShift}
                    onChange={(e) => setSwapRequesterShift(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none font-medium"
                  >
                    <option value="08:30 - 17:30 (Morning)">08:30 - 17:30 (Morning)</option>
                    <option value="13:00 - 22:00 (Evening)">13:00 - 22:00 (Evening)</option>
                    <option value="Off Day">Off Day</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Colleague Shift to Take</label>
                  <select
                    value={swapColleagueShift}
                    onChange={(e) => setSwapColleagueShift(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none font-medium"
                  >
                    <option value="13:00 - 22:00 (Evening)">13:00 - 22:00 (Evening)</option>
                    <option value="08:30 - 17:30 (Morning)">08:30 - 17:30 (Morning)</option>
                    <option value="Off Day">Off Day</option>
                  </select>
                </div>
              </div>

              {/* Live Mutual Exchange Preview Box */}
              <div className="p-3 bg-neutral-50 dark:bg-black/70 border border-[#C59B27]/50 dark:border-[#C59B27]/40 rounded-xl space-y-1.5 shadow-inner">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8c6910] dark:text-[#DFB746] block">
                  Mutual Shift Exchange Preview
                </span>
                <div className="flex items-center justify-between text-xs text-neutral-700 dark:text-slate-200">
                  <div className="min-w-0">
                    <span className="font-extrabold text-neutral-900 dark:text-white">{teamMembers.find(m => m.id === swapRequesterId)?.name}</span>
                    <div className="font-mono text-amber-700 dark:text-amber-300 text-[11px] font-bold">{swapRequesterShift}</div>
                  </div>
                  <div className="flex items-center gap-1 text-[#8c6910] dark:text-[#DFB746] px-2 shrink-0">
                    <ArrowRightLeft className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 text-right">
                    <span className="font-extrabold text-neutral-900 dark:text-white">{teamMembers.find(m => m.id === swapColleagueId)?.name}</span>
                    <div className="font-mono text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">{swapColleagueShift}</div>
                  </div>
                </div>
                <div className="text-[10px] text-neutral-500 dark:text-slate-400 pt-1 border-t border-neutral-200 dark:border-[#27272A] flex items-center justify-between">
                  <span>Effective Date: <strong className="text-neutral-900 dark:text-white font-mono">{swapDate}</strong></span>
                  <span className="text-amber-700 dark:text-amber-200 font-semibold">2-Step Protocol Enforced</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Reason for Swap Request</label>
                <textarea
                  value={swapReason}
                  onChange={(e) => setSwapReason(e.target.value)}
                  placeholder="Explain why this shift exchange is needed (e.g., medical appointment, family obligation, urgent errand)..."
                  rows={2}
                  className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setShowNewSwapModal(false)}
                  className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-neutral-800 dark:text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold rounded-lg text-xs shadow cursor-pointer transition"
                >
                  Submit for Colleague Approval (Step 1)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LOG LEAVE / SHORT PERMISSION MODAL */}
      {showLeaveModal && (() => {
        const selectedStaff = isPersonalDuty
          ? teamMembers.find((m) => isSamePermissionUser(currentUser, m))
          : teamMembers.find((m) => m.id === leaveStaffId);
        const isSourcingSpecialist = selectedStaff?.role.includes('sourcing') && !selectedStaff?.role.includes('leadership');
        const approvalDestination = isSourcingSpecialist 
          ? 'Sourcing Leadership (Youssef Ahmed & Karim Khamis)'
          : 'Head of Contracting (Amer Alnajjar)';
        const staffPool = isPersonalDuty
          ? teamMembers.filter((m) => isSamePermissionUser(currentUser, m))
          : teamMembers;

        return (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-neutral-900/50 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white dark:bg-[#121215] border border-[#C59B27]/60 rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-[#27272A] pb-3">
                <h4 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-[#8c6910] dark:text-[#DFB746]" />
                  <span>{isPersonalDuty ? 'Request Personal Leave' : 'Submit Staff Leave Request'}</span>
                </h4>
                <button type="button" aria-label="Close leave request modal" onClick={() => setShowLeaveModal(false)} className="text-neutral-500 hover:text-neutral-900 dark:text-slate-400 dark:hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleLogLeave} className="space-y-4 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Staff Member</label>
                  <select
                    value={selectedStaff?.id || leaveStaffId}
                    disabled={isPersonalDuty}
                    onChange={(e) => setLeaveStaffId(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-bold focus:border-[#C59B27] focus:outline-none disabled:opacity-80"
                  >
                    {staffPool.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({formatLeaveDays(getMemberLeaveSnapshot(m).remainingDays)} Days remaining &bull; {m.role.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Hierarchical Approval Routing Notice */}
                <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] flex items-center justify-between text-[11px]">
                  <span className="text-neutral-500 dark:text-slate-400 font-bold">Hierarchical Approval Route:</span>
                  <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold flex items-center gap-1">
                    <span>🛡️</span>
                    <span>{approvalDestination}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Leave Category</label>
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none"
                    >
                      <option value="Annual Leave">Annual Leave</option>
                      <option value="Short Permission">Short Permission (Hours)</option>
                      <option value="Sick Leave">Sick Leave</option>
                      <option value="Emergency Leave">Emergency Leave</option>
                      <option value="Unpaid Leave">Unpaid Leave</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="leave-duration-select" className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Period / Duration (¼, ½, 1–30 Days)</label>
                    <select
                      id="leave-duration-select"
                      value={leavePeriod}
                      onChange={(e) => setLeavePeriod(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white font-bold focus:border-[#C59B27] focus:outline-none"
                    >
                      {LEAVE_PERIOD_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="leave-start-date-btn" className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Start Date (Dropdown Year Calendar)</label>
                    <DropdownYearCalendar
                      id="leave-start-date-btn"
                      label="Start Date"
                      value={leaveStartDate}
                      onChange={setLeaveStartDate}
                    />
                  </div>

                  <div>
                    <label htmlFor="leave-end-date-btn" className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">End Date (Dropdown Year Calendar)</label>
                    <DropdownYearCalendar
                      id="leave-end-date-btn"
                      label="End Date"
                      value={leaveEndDate}
                      onChange={setLeaveEndDate}
                      align="right"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 dark:text-slate-300 mb-1">Notes / Reason</label>
                  <textarea
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Provide brief context or reason for request..."
                    rows={2}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg p-2 text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-[#27272A]">
                  <button
                    type="button"
                    onClick={() => setShowLeaveModal(false)}
                    className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-neutral-800 dark:text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#C59B27] hover:bg-[#DFB746] text-black font-extrabold rounded-lg text-xs shadow cursor-pointer transition flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Submit Leave Request</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
      {showTeamLeaveSummary && canViewLeaveSummary && (
        <TeamLeaveSummaryModal
          isOpen={showTeamLeaveSummary}
          onClose={() => setShowTeamLeaveSummary(false)}
        />
      )}
    </div>
  );
};
