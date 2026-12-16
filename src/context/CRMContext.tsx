import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { 
  ContractPromotionItem, 
  HotelAccount, 
  TeamMember, 
  StopSellRoster,
  TeamRole,
  DataEntryChecklist,
  QualityControlAudit,
  ContractingEmailTask,
  StaffShiftSchedule,
  TaskFlag,
  StaffColorFlag,
  MissingPointInquiry,
  MarketManagerChecklist,
  StopSellNotice,
  AvoidanceCategory,
  AvoidanceSeverity,
  StaffPenalty,
  ShiftingReportItem,
  PenaltyPointsValue,
  BookingIssueReportItem,
  QCDistakeAlarm,
  AttendanceRecord,
  LeaderboardTimeframe,
  ShiftSwapRequest,
  LeaveRequest,
  QuickNoteItem,
  LostHotelRecord,
  HotelDirectoryUpdateRecord,
  HotelDirectoryYearSnapshot,
} from '../types/crm.ts';
import { 
  SEED_CONTRACTS, 
  SEED_HOTELS, 
  SEED_TEAM_MEMBERS, 
  INITIAL_ROSTER,
  SEED_CONTRACTING_EMAIL_TASKS,
  INITIAL_STAFF_SHIFTS,
  SEED_STAFF_PENALTIES,
  SEED_SHIFTING_REPORTS,
  SEED_BOOKING_ISSUES,
  SEED_QC_MISTAKE_ALARMS,
  SEED_ATTENDANCE_RECORDS,
  SEED_SHIFT_SWAP_REQUESTS,
  SEED_LEAVE_REQUESTS
} from '../data/seedData.ts';
import {
  buildMonthlyShiftPlanDateMap,
  type MonthlyPlanPattern,
  type MonthlyShiftOverrides,
  type ShiftDayCode,
} from '../utils/monthlyShiftCalendar.ts';
import { getMarketManagerForCountry } from '../utils/marketAllocations.ts';
import {
  buildExpiringRenewalNotices,
  type ExpiringNoticeItem,
  type ExpiryWindowDays,
} from '../utils/contractExpiry.ts';
import {
  SEED_LOST_HOTELS,
  validateRemovalReason,
  buildLostHotelRecord,
  restoreLostHotelToAccount,
  type RestoreLostHotelOptions,
} from '../utils/lostHotels.ts';
import {
  buildHotelDirectoryUpdateRecord,
  buildHotelYearSnapshot,
  buildInitial2026DirectorySeed,
} from '../utils/hotelDirectoryUpdates.ts';
import { 
  RESTRICTED_HOTELS_TO_AVOID,
  checkHotelAvoidance
} from '../data/globalHotelsCatalog.ts';
import { 
  isCountryPermitted, 
  canLoadHotelIntoProperties, 
  DEFAULT_TASK_FLAGS,
  calculateExpectedTurnaroundHours,
  normalizeDifficulty
} from '../utils/crmLogic.ts';
import { 
  isAllowedPenaltyPoint, 
  canAssignMistakePenalty 
} from '../utils/performance.ts';
import { 
  CONTRACTING_TRACKER_OCTOBER_2026, 
  type ContractingTrackerRow 
} from '../data/contractingTrackerOctober2026.ts';
import { 
  mapContractToTrackerRow, 
  buildMergedContractingTracker 
} from '../utils/contractingTrackerUtils.ts';
import {
  getMarketManagerAlerts,
  normalizeContractsSupervisionGate,
  resolveReturnDecisionSupervisor,
} from '../utils/missingPointsUtils.ts';
import {
  canViewAnalytics,
  canViewMMTracker,
  canAccessHotelsTab,
  canEditShiftOrLeaveStatus,
  canEditActiveProperties as checkCanEditActiveProperties,
  canEditOrRemoveHotelProperty as checkCanEditOrRemoveHotelProperty,
  canToggleHotelActiveStatus as checkCanToggleHotelActiveStatus,
  canControlOnMailDuty as checkCanControlOnMailDuty,
  canCreateShiftSwapBetween,
  canRespondAsSwapColleague,
  canAuthorizeSwapAsSupervisor,
  canApproveOrRejectLeaveRequest,
  canApproveOrRejectLeaveRecall,
  canRecallLeaveRequest,
  canParticipateInShiftSwap,
  canEditLeaveBalances,
  isSourcingTeamMemberOnly,
  isMarketManagerOnly,
  isSamePermissionUser,
  canAccessLocalVault as checkCanAccessLocalVault,
  canRecallLostHotel as checkCanRecallLostHotel,
  canRecallLostHotelRecord,
} from '../utils/rolePermissions.ts';
import {
  normalizeBaseHotelStatus,
  normalizePortfolioHotelStatus,
  hasOpenSourcingTicket,
  OPEN_SOURCING_TICKET_STAGES,
  type PortfolioHotelStatus,
} from '../utils/hotelStatus.ts';
import {
  applyApprovedLeaveToMemberWithDelta,
  applyTeamRemainingLeaveBalances,
  restoreRecalledLeaveToMember,
  type LeaveBalanceUpdateInput,
} from '../utils/leaveBalanceUtils.ts';
import {
  getDefaultHourlyWindowForShift,
  upsertHourlyOnMailAssignment,
  validateOnMailHourlySlot,
} from '../utils/onMailSchedule.ts';
import {
  MAX_DUTY_BREAK_SECONDS,
  cancelTicketSlaTimer,
  completeTicketSlaTimer,
  createAwaitingOpenSlaState,
  isTicketInSourcingProcessing,
  pauseTicketSlaTimer,
  prepareTicketSlaAwaitingReopen,
  resumeTicketSlaTimer,
  startTicketSlaTimer,
} from '../utils/slaTimerLogic.ts';
import {
  type LocalVaultSnapshot,
  resolveVaultSyncDecision,
} from '../utils/localVaultSync.ts';
import {
  sanitizeContractAttachmentRecord,
  sanitizeContractsAttachmentStorage,
} from '../utils/contractAttachments.ts';
import {
  clearIndexedDbVault,
  clearLocalVaultMeta,
  loadSnapshotFromIndexedDbVault,
  readLocalVaultMeta,
  saveSnapshotToIndexedDbVault,
  writeLocalVaultMeta,
} from '../utils/localVaultStorage.ts';
import {
  reconcileAttendanceSourcingNames,
  reconcileContractsSourcingNames,
  reconcileCurrentUserWithRoster,
  reconcileLeaveRequestsSourcingNames,
  reconcilePenaltiesSourcingNames,
  reconcileQcAlarmsSourcingNames,
  reconcileRosterSourcingNames,
  reconcileShiftSwapsSourcingNames,
  reconcileStaffShiftsSourcingNames,
  reconcileTeamMembersWithSeed,
} from '../utils/teamRosterSync.ts';

interface CRMContextType {
  contracts: ContractPromotionItem[];
  contractingTrackerRows: ContractingTrackerRow[];
  addContractingTrackerRow: (row: Omit<ContractingTrackerRow, 'count'>) => { success: boolean; error?: string };
  hotels: HotelAccount[];
  lostHotels: LostHotelRecord[];
  hotelDirectoryUpdates: HotelDirectoryUpdateRecord[];
  hotelYearSnapshots: HotelDirectoryYearSnapshot[];
  avoidedHotels: HotelAccount[];
  emailTasks: ContractingEmailTask[];
  stopSells: StopSellNotice[];
  staffShifts: StaffShiftSchedule[];
  teamMembers: TeamMember[];
  roster: StopSellRoster;
  penalties: StaffPenalty[];
  shiftingReports: ShiftingReportItem[];
  bookingIssueReports: BookingIssueReportItem[];
  qcMistakeAlarms: QCDistakeAlarm[];
  isWeekendOrHoliday: boolean;
  setIsWeekendOrHoliday: (val: boolean) => void;
  attendanceRecords: AttendanceRecord[];
  shiftSwapRequests: ShiftSwapRequest[];
  leaderboardTimeframe: LeaderboardTimeframe;
  setLeaderboardTimeframe: (tf: LeaderboardTimeframe) => void;
  activeRoleFilter: TeamRole | 'all';
  setActiveRoleFilter: (role: TeamRole | 'all') => void;
  selectedContractId: string | null;
  setSelectedContractId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  
  // Current Authenticated Staff User
  currentUser: TeamMember;
  loginAsStaff: (memberId: string) => void;
  logoutStaff: () => void;

  // Actions
  addContract: (item: Omit<ContractPromotionItem, 'id' | 'approachedDate' | 'lastUpdatedDate' | 'dataEntry' | 'qcAudit' | 'inquiries'>) => { success: boolean; error?: string };
  updateContract: (id: string, updates: Partial<ContractPromotionItem>) => void;
  assignToSourcing: (id: string, dataEntryAgent: string, assignedBy?: string, difficultyScore?: number) => void;
  assignToQC: (id: string, qcAgent: string, assignedBy?: string, difficultyScore?: number) => void;
  addStaffPenalty: (penalty: Omit<StaffPenalty, 'id' | 'assignedAt'>) => { success: boolean; error?: string };
  removeStaffPenalty: (penaltyId: string) => void;
  addShiftingReport: (report: Omit<ShiftingReportItem, 'id' | 'createdAt'>) => { success: boolean; error?: string };
  addBookingIssueReport: (report: Omit<BookingIssueReportItem, 'id' | 'createdAt'>) => { success: boolean; error?: string };
  flagQcMistakeAlarm: (alarm: Omit<QCDistakeAlarm, 'id' | 'flaggedAt' | 'status'>) => void;
  resolveQcMistakeAlarm: (alarmId: string, action: 'penalty_applied' | 'dismissed', penaltyPoints?: PenaltyPointsValue, reviewerName?: string) => void;
  recordAttendanceLogin: (member: TeamMember, isMobileSimulated?: boolean) => AttendanceRecord;
  recordAttendanceLogout: (member: TeamMember) => { success: boolean; record?: AttendanceRecord; error?: string };
  changeStaffPassword: (memberId: string, newPassword: string) => { success: boolean; error?: string };
  requestShiftSwap: (swap: Omit<ShiftSwapRequest, 'id' | 'createdAt' | 'status'>) => { success: boolean; error?: string };
  respondToShiftSwapAsColleague: (swapId: string, approve: boolean, remarks?: string) => void;
  respondToShiftSwapAsSupervisor: (swapId: string, approve: boolean, supervisorName: string, remarks?: string) => void;
  
  // Strict Permission Checkers (Honoring User RBAC Directives)
  canAccessSupervisionPool: () => boolean;
  canAccessMinusPoints: () => boolean;
  canCreateContract: () => boolean;
  canAccessShifting: () => boolean;
  canAccessBookingIssues: () => boolean;
  canAccessLiveContracts: () => boolean;
  canChangePassword: (member?: TeamMember) => boolean;
  canAccessAnalytics: () => boolean;
  canAccessMMTracker: () => boolean;
  canAccessHotels: () => boolean;
  canEditShiftOrLeave: () => boolean;
  canEditActiveProperties: () => boolean;
  canManageHotelProperty: (hotel: Pick<HotelAccount, 'managedBy' | 'recommendedMarketManager'> | null | undefined) => boolean;
  canToggleHotelStatus: () => boolean;
  canControlOnMailDuty: () => boolean;
  canAccessLocalVault: () => boolean;

  distributeTaskWithFlags: (
    id: string, 
    dataEntryAgent: string, 
    taskFlag?: TaskFlag, 
    staffColorFlag?: StaffColorFlag, 
    assignedBy?: string
  ) => void;
  openSourcingTicket: (contractId: string) => void;
  toggleTicketBreakPause: (contractId: string) => void;
  sendMissingPointInquiry: (
    contractId: string, 
    missingPoints: string[], 
    inquiryNotes: string, 
    sentBy: string
  ) => void;
  resolveMissingPointInquiry: (
    contractId: string, 
    inquiryId: string, 
    mmResponseNotes: string
  ) => void;

  // Sourcing Supervision Return Approval & MM Feedback Reassignment Protocol
  requestTicketReturnFromDEorQC: (
    contractId: string, 
    missingPoints: string[], 
    inquiryNotes: string, 
    sentBy: string
  ) => void;
  supervisionApproveTicketReturn: (
    contractId: string, 
    inquiryId: string, 
    supervisorName: string, 
    remarks?: string
  ) => void;
  supervisionRejectTicketReturn: (
    contractId: string, 
    inquiryId: string, 
    supervisorName: string, 
    remarks: string
  ) => void;
  submitMarketManagerFeedback: (
    contractId: string, 
    inquiryId: string, 
    feedbackNotes: string
  ) => void;
  supervisionReassignReturnedTicket: (
    contractId: string, 
    inquiryId: string, 
    targetAgent: string, 
    targetStage: 'sourcing_data_entry' | 'sourcing_qc', 
    supervisorName: string, 
    notes?: string
  ) => void;

  // Monthly Contract Expiration Alarm State
  showMonthlyExpiryModal: boolean;
  setShowMonthlyExpiryModal: (val: boolean) => void;
  dismissedMonthlyExpiryMonth: string | null;
  setDismissedMonthlyExpiryMonth: (val: string | null) => void;
  getContractsExpiringThisMonth: (marketManagerName?: string) => ContractPromotionItem[];
  getExpiringRenewalNotices: (
    marketManagerName?: string,
    windowDays?: ExpiryWindowDays
  ) => ExpiringNoticeItem[];

  // Market Manager Returned Ticket Alert Modal State (triggered ONLY after Supervision approval)
  showMMReturnAlertModal: boolean;
  setShowMMReturnAlertModal: (val: boolean) => void;
  dismissMMReturnAlert: () => void;
  updateDataEntryChecklist: (
    id: string, 
    checklist: Partial<DataEntryChecklist>, 
    submitToQc?: boolean, 
    agentName?: string
  ) => void;
  auditAndReviewQC: (
    id: string, 
    auditUpdates: Partial<QualityControlAudit>, 
    action: 'approve_live' | 'request_revision' | 'return_to_market_manager', 
    qcAgentName: string,
    notes?: string,
    missingPoints?: string[]
  ) => void;
  updateEmailTaskStatus: (id: string, status: ContractingEmailTask['status'], agentName?: string) => void;
  addEmailTask: (task: Omit<ContractingEmailTask, 'id' | 'receivedAt'>) => void;
  addStopSellNotice: (notice: Omit<StopSellNotice, 'id' | 'receivedAt'>) => void;
  rotateStopSellDuty: (
    newAgentId: string,
    shiftName?: string,
    startTime?: string,
    endTime?: string
  ) => void;
  removeOnMailAssignment: (assignmentId: string) => void;
  updateStaffLeave: (memberId: string, status: any, start?: string, end?: string, leavePeriod?: string, reason?: string) => void;
  updateStaffShiftSchedule: (memberId: string, shiftStartTime: string, shiftName: string) => void;
  assignGroupShifts: (
    memberIds: string[], 
    shiftStartTime: string, 
    shiftName: string, 
    weeklySchedule?: Record<string, string>
  ) => { success: boolean; count: number };
  updateStaffWeeklySchedule: (memberId: string, weeklySchedule: Record<string, string>) => void;
  monthlyShiftOverrides: MonthlyShiftOverrides;
  updateStaffMonthlyDateShifts: (
    memberIds: string[],
    isoDates: string[],
    shiftCode: ShiftDayCode | null
  ) => { success: boolean; count: number };
  applyMonthlyShiftPlan: (
    memberIds: string[],
    monthLabel: string,
    pattern: MonthlyPlanPattern,
    targetWeeks?: number[]
  ) => { success: boolean; count: number };
  addHotel: (hotel: Omit<HotelAccount, 'id' | 'activeContractsCount'>) => { success: boolean; error?: string };
  updateHotel: (hotelId: string, updates: Partial<HotelAccount>) => void;
  setHotelActiveStatus: (hotelId: string, status: PortfolioHotelStatus) => { success: boolean; error?: string };
  removeHotel: (hotelId: string, reason: string) => { success: boolean; error?: string; lostRecord?: LostHotelRecord };
  restoreLostHotel: (
    lostRecordId: string,
    options?: RestoreLostHotelOptions & { recallNote?: string }
  ) => { success: boolean; error?: string; restoredHotel?: HotelAccount };
  captureHotelYearBaseline: (year: number, label?: string) => { success: boolean; error?: string; snapshot?: HotelDirectoryYearSnapshot };
  canCaptureHotelYearBaseline: () => boolean;
  
  // Staff Leave Requests (Two approval paths: Sourcing Team -> Sourcing Leadership; MM & Leadership -> Head of Contracting)
  leaveRequests: LeaveRequest[];
  submitLeaveRequest: (req: Omit<LeaveRequest, 'id' | 'requestedAt' | 'status'>) => { success: boolean; error?: string };
  approveLeaveRequest: (requestId: string, reviewerName: string, reviewNotes?: string) => void;
  rejectLeaveRequest: (requestId: string, reviewerName: string, reviewNotes?: string) => void;
  requestLeaveRecall: (requestId: string, recallReason?: string) => { success: boolean; error?: string };
  approveLeaveRecall: (requestId: string, reviewerName: string, reviewNotes?: string) => { success: boolean; error?: string };
  rejectLeaveRecall: (requestId: string, reviewerName: string, reviewNotes?: string) => { success: boolean; error?: string };
  updateStaffLeaveBalances: (updates: LeaveBalanceUpdateInput[]) => { success: boolean; updatedCount: number; error?: string };
  
  // Avoidance Actions
  flagHotelToAvoid: (
    hotelId: string, 
    reason: string, 
    category: AvoidanceCategory, 
    severity?: AvoidanceSeverity, 
    notes?: string
  ) => void;
  unflagHotelAvoidance: (hotelId: string) => void;
  addNewAvoidedHotel: (
    hotel: Omit<HotelAccount, 'id' | 'activeContractsCount' | 'isAvoided'> & { 
      avoidanceReason: string; 
      avoidanceCategory: AvoidanceCategory; 
      avoidanceSeverity?: AvoidanceSeverity; 
      avoidanceNotes?: string 
    }
  ) => { success: boolean; error?: string };
  resetToDemoData: () => void;

  // Automatic Local Vault (IndexedDB + Server Disk, Zero Firestore Quota)
  localVaultRevision: number;
  localVaultLastSavedAt: string | null;
  localVaultStateBytes: number;
  saveNowToLocalVault: () => Promise<{ saved: boolean; error?: string }>;
  exportLocalVaultSnapshot: () => LocalVaultSnapshot;
  restoreLocalVaultSnapshot: (snapshot: LocalVaultSnapshot) => Promise<{ restored: boolean; error?: string }>;
}

const CRMContext = createContext<CRMContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'nirvana_otw_v6_ip_onmail_';

const HOTELS_CATALOG_VERSION = 'product_list_nov_2026_1084';
const HOTELS_STORAGE_KEY = `${STORAGE_KEY_PREFIX}hotels_v2_nov2026`;
const HOTELS_VERSION_KEY = `${STORAGE_KEY_PREFIX}hotels_catalog_version`;

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [contracts, setContracts] = useState<ContractPromotionItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}contracts`);
      return saved
        ? sanitizeContractsAttachmentStorage(
            reconcileContractsSourcingNames(normalizeContractsSupervisionGate(JSON.parse(saved)))
          )
        : SEED_CONTRACTS;
    } catch {
      return SEED_CONTRACTS;
    }
  });

  const [hotels, setHotels] = useState<HotelAccount[]>(() => {
    try {
      // Purge any legacy cached hotels so old mock properties never reappear
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}hotels`);
      const storedVersion = localStorage.getItem(HOTELS_VERSION_KEY);
      if (storedVersion === HOTELS_CATALOG_VERSION) {
        const saved = localStorage.getItem(HOTELS_STORAGE_KEY);
        if (saved) {
          const parsed: HotelAccount[] = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((h) => ({
              ...h,
              contractStatus: h.manualStatusOverride
                ? normalizePortfolioHotelStatus(h.manualStatusOverride)
                : normalizeBaseHotelStatus(h.contractStatus),
            }));
          }
        }
      }
      localStorage.setItem(HOTELS_VERSION_KEY, HOTELS_CATALOG_VERSION);
      return SEED_HOTELS;
    } catch {
      return SEED_HOTELS;
    }
  });

  const [lostHotels, setLostHotels] = useState<LostHotelRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}lost_hotels`);
      if (saved) {
        const parsed: LostHotelRecord[] = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return SEED_LOST_HOTELS;
    } catch {
      return SEED_LOST_HOTELS;
    }
  });

  const [hotelDirectoryUpdates, setHotelDirectoryUpdates] = useState<HotelDirectoryUpdateRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}hotel_directory_updates`);
      if (saved) {
        const parsed: HotelDirectoryUpdateRecord[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return buildInitial2026DirectorySeed(SEED_HOTELS, SEED_LOST_HOTELS).seededUpdates;
    } catch {
      return buildInitial2026DirectorySeed(SEED_HOTELS, SEED_LOST_HOTELS).seededUpdates;
    }
  });

  const [hotelYearSnapshots, setHotelYearSnapshots] = useState<HotelDirectoryYearSnapshot[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}hotel_year_snapshots`);
      if (saved) {
        const parsed: HotelDirectoryYearSnapshot[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return [buildInitial2026DirectorySeed(SEED_HOTELS, SEED_LOST_HOTELS).baseline2026];
    } catch {
      return [buildInitial2026DirectorySeed(SEED_HOTELS, SEED_LOST_HOTELS).baseline2026];
    }
  });

  const [avoidedHotels, setAvoidedHotels] = useState<HotelAccount[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}avoided_hotels`);
      return saved ? JSON.parse(saved) : RESTRICTED_HOTELS_TO_AVOID;
    } catch {
      return RESTRICTED_HOTELS_TO_AVOID;
    }
  });

  const [emailTasks, setEmailTasks] = useState<ContractingEmailTask[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}email_tasks`);
      return saved ? JSON.parse(saved) : SEED_CONTRACTING_EMAIL_TASKS;
    } catch {
      return SEED_CONTRACTING_EMAIL_TASKS;
    }
  });

  const [staffShifts, setStaffShifts] = useState<StaffShiftSchedule[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}staff_shifts`);
      return saved
        ? reconcileStaffShiftsSourcingNames(JSON.parse(saved), INITIAL_STAFF_SHIFTS)
        : INITIAL_STAFF_SHIFTS;
    } catch {
      return INITIAL_STAFF_SHIFTS;
    }
  });

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}team`);
      return saved ? reconcileTeamMembersWithSeed(JSON.parse(saved), SEED_TEAM_MEMBERS) : SEED_TEAM_MEMBERS;
    } catch {
      return SEED_TEAM_MEMBERS;
    }
  });

  const [roster, setRoster] = useState<StopSellRoster>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}roster`);
      if (!saved) return INITIAL_ROSTER;
      const parsed = JSON.parse(saved) as StopSellRoster;
      return reconcileRosterSourcingNames({
        ...INITIAL_ROSTER,
        ...parsed,
        hourlyAssignments:
          Array.isArray(parsed.hourlyAssignments) && parsed.hourlyAssignments.length > 0
            ? parsed.hourlyAssignments
            : INITIAL_ROSTER.hourlyAssignments,
      });
    } catch {
      return INITIAL_ROSTER;
    }
  });

  const [penalties, setPenalties] = useState<StaffPenalty[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}penalties`);
      return saved ? reconcilePenaltiesSourcingNames(JSON.parse(saved)) : SEED_STAFF_PENALTIES;
    } catch {
      return SEED_STAFF_PENALTIES;
    }
  });

  const [shiftingReports, setShiftingReports] = useState<ShiftingReportItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}shifting_reports`);
      return saved ? JSON.parse(saved) : SEED_SHIFTING_REPORTS;
    } catch {
      return SEED_SHIFTING_REPORTS;
    }
  });

  const [bookingIssueReports, setBookingIssueReports] = useState<BookingIssueReportItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}booking_issues`);
      return saved ? JSON.parse(saved) : SEED_BOOKING_ISSUES;
    } catch {
      return SEED_BOOKING_ISSUES;
    }
  });

  const [qcMistakeAlarms, setQcMistakeAlarms] = useState<QCDistakeAlarm[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}qc_mistake_alarms`);
      return saved ? reconcileQcAlarmsSourcingNames(JSON.parse(saved)) : SEED_QC_MISTAKE_ALARMS;
    } catch {
      return SEED_QC_MISTAKE_ALARMS;
    }
  });

  const [isWeekendOrHoliday, setIsWeekendOrHoliday] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}is_weekend_holiday`);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}attendance_records`);
      return saved ? reconcileAttendanceSourcingNames(JSON.parse(saved)) : SEED_ATTENDANCE_RECORDS;
    } catch {
      return SEED_ATTENDANCE_RECORDS;
    }
  });

  const [shiftSwapRequests, setShiftSwapRequests] = useState<ShiftSwapRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}shift_swap_requests`);
      return saved ? reconcileShiftSwapsSourcingNames(JSON.parse(saved)) : SEED_SHIFT_SWAP_REQUESTS;
    } catch {
      return SEED_SHIFT_SWAP_REQUESTS;
    }
  });

  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}leave_requests`);
      return saved ? reconcileLeaveRequestsSourcingNames(JSON.parse(saved)) : SEED_LEAVE_REQUESTS;
    } catch {
      return SEED_LEAVE_REQUESTS;
    }
  });

  const [monthlyShiftOverrides, setMonthlyShiftOverrides] = useState<MonthlyShiftOverrides>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}monthly_shift_overrides`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [customTrackerRows, setCustomTrackerRows] = useState<ContractingTrackerRow[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}custom_tracker_rows`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [leaderboardTimeframe, setLeaderboardTimeframe] = useState<LeaderboardTimeframe>('monthly');

  const [activeRoleFilter, setActiveRoleFilter] = useState<TeamRole | 'all'>('all');
  const [selectedContractId, setSelectedContractIdRaw] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Monthly Contract Expiry Alarm (Pop-up alarm every first of each month alarming the MM)
  const [showMonthlyExpiryModal, setShowMonthlyExpiryModal] = useState<boolean>(false);
  const [dismissedMonthlyExpiryMonth, setDismissedMonthlyExpiryMonthState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY_PREFIX}dismissed_expiry_month`);
    } catch {
      return null;
    }
  });

  const setDismissedMonthlyExpiryMonth = (monthVal: string | null) => {
    setDismissedMonthlyExpiryMonthState(monthVal);
    if (monthVal) {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}dismissed_expiry_month`, monthVal);
    } else {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}dismissed_expiry_month`);
    }
  };

  // Auto trigger alarm on the 1st of each month if not yet dismissed for this month
  useEffect(() => {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const isFirstOfMonth = now.getDate() === 1;

    if (isFirstOfMonth && dismissedMonthlyExpiryMonth !== currentMonthKey) {
      setShowMonthlyExpiryModal(true);
    }
  }, [dismissedMonthlyExpiryMonth]);

  // Current authenticated staff member
  const [currentUser, setCurrentUser] = useState<TeamMember>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}current_user`);
      return saved
        ? reconcileCurrentUserWithRoster(JSON.parse(saved), teamMembers)
        : teamMembers[0] || SEED_TEAM_MEMBERS[0];
    } catch {
      return teamMembers[0] || SEED_TEAM_MEMBERS[0];
    }
  });

  // Market Manager Returned Ticket Alert Pop-up Modal (triggers only after Supervision sign-off)
  const [showMMReturnAlertModal, setShowMMReturnAlertModal] = useState<boolean>(false);
  const [dismissedMMAlertSignature, setDismissedMMAlertSignatureState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY_PREFIX}dismissed_mm_alert_sig`);
    } catch {
      return null;
    }
  });

  const activeMMAlerts = useMemo(
    () => getMarketManagerAlerts(contracts, currentUser),
    [contracts, currentUser]
  );

  const activeMMAlertSignature = useMemo(
    () =>
      activeMMAlerts
        .map((a) => `${a.contract.id}:${a.inquiry.id}`)
        .sort()
        .join('|'),
    [activeMMAlerts]
  );

  const dismissMMReturnAlert = () => {
    setDismissedMMAlertSignatureState(activeMMAlertSignature);
    try {
      if (activeMMAlertSignature) {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}dismissed_mm_alert_sig`, activeMMAlertSignature);
      }
    } catch {
      // ignore storage errors
    }
    setShowMMReturnAlertModal(false);
  };

  const isAssignedSpecialistForContract = (
    contract: ContractPromotionItem,
    user: TeamMember | null | undefined
  ): boolean => {
    if (!user) return false;
    if (user.role === 'sourcing_data_entry') {
      return contract.sourcingDataEntryAgent === user.name || contract.assignedSourcingAgent === user.name;
    }
    if (user.role === 'sourcing_qc') {
      return contract.sourcingQcAgent === user.name;
    }
    if (user.role === 'stop_sell_duty') {
      return contract.sourcingDataEntryAgent === user.name || contract.sourcingQcAgent === user.name;
    }
    return false;
  };

  const openSourcingTicket = (contractId: string) => {
    const nowIso = new Date().toISOString();
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        if (!isTicketInSourcingProcessing(c.stage)) return c;
        if (!isAssignedSpecialistForContract(c, currentUser)) return c;
        const nextTimer = startTicketSlaTimer(c, currentUser.name, nowIso);
        if (nextTimer === c.slaTimer) return c;
        return {
          ...c,
          slaTimer: nextTimer,
        };
      })
    );
  };

  const toggleTicketBreakPause = (contractId: string) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        if (
          c.slaTimer?.status === 'awaiting_open' ||
          c.slaTimer?.status === 'awaiting_reopen' ||
          c.slaTimer?.status === 'cancelled' ||
          (c.slaTimer?.status === 'paused' && c.slaTimer.pauseReason === 'return_to_mm')
        ) {
          return c;
        }
        const currentBreak = c.breakTimeState || {
          isPaused: false,
          totalBreakSeconds: 0,
          pauseCount: 0,
        };

        if (!currentBreak.isPaused) {
          if (currentBreak.totalBreakSeconds >= MAX_DUTY_BREAK_SECONDS) {
            return c;
          }
          return {
            ...c,
            slaTimer: pauseTicketSlaTimer(c, nowMs, 'staff_break'),
            breakTimeState: {
              ...currentBreak,
              isPaused: true,
              pauseCount: (currentBreak.pauseCount || 0) + 1,
              lastPausedAt: nowIso,
            },
          };
        } else {
          let addedPauseSec = 0;
          if (currentBreak.lastPausedAt) {
            const pausedMs = new Date(currentBreak.lastPausedAt).getTime();
            if (!isNaN(pausedMs)) {
              addedPauseSec = Math.max(0, Math.floor((nowMs - pausedMs) / 1000));
            }
          }
          const nextTotalBreak = Math.min(
            MAX_DUTY_BREAK_SECONDS,
            (currentBreak.totalBreakSeconds || 0) + addedPauseSec
          );
          return {
            ...c,
            slaTimer: resumeTicketSlaTimer(c, nowIso),
            breakTimeState: {
              ...currentBreak,
              isPaused: false,
              totalBreakSeconds: nextTotalBreak,
              lastPausedAt: undefined,
            },
          };
        }
      })
    );
  };

  const setSelectedContractId = (id: string | null) => {
    setSelectedContractIdRaw(id);
    if (id) {
      openSourcingTicket(id);
    }
  };

  useEffect(() => {
    if (
      currentUser?.role === 'contracting' &&
      activeMMAlerts.length > 0 &&
      dismissedMMAlertSignature !== activeMMAlertSignature
    ) {
      setShowMMReturnAlertModal(true);
    }
  }, [currentUser?.id, currentUser?.role, activeMMAlerts.length, activeMMAlertSignature, dismissedMMAlertSignature]);

  const loginAsStaff = (memberId: string) => {
    const member = teamMembers.find((m) => m.id === memberId);
    if (member) {
      setCurrentUser(member);
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}current_user`, JSON.stringify(member));
      } catch {
        // ignore storage quota
      }
    }
  };

  const logoutStaff = () => {
    const defaultUser = teamMembers[0] || SEED_TEAM_MEMBERS[0];
    setCurrentUser(defaultUser);
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}current_user`, JSON.stringify(defaultUser));
    } catch {
      // ignore storage quota
    }
  };

  // LocalStorage Cache Persistence (never throws on browser quota limit)
  const safeSetLocalStorage = (key: string, val: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // IndexedDB & Server Local Vault remain authoritative when browser localStorage is full
    }
  };

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}contracts`, contracts);
  }, [contracts]);

  useEffect(() => {
    try {
      localStorage.setItem(HOTELS_VERSION_KEY, HOTELS_CATALOG_VERSION);
      localStorage.setItem(HOTELS_STORAGE_KEY, JSON.stringify(hotels));
    } catch {
      // ignore localStorage quota limit
    }
  }, [hotels]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}lost_hotels`, lostHotels);
  }, [lostHotels]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}hotel_directory_updates`, hotelDirectoryUpdates);
  }, [hotelDirectoryUpdates]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}hotel_year_snapshots`, hotelYearSnapshots);
  }, [hotelYearSnapshots]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}avoided_hotels`, avoidedHotels);
  }, [avoidedHotels]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}email_tasks`, emailTasks);
  }, [emailTasks]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}staff_shifts`, staffShifts);
  }, [staffShifts]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}team`, teamMembers);
  }, [teamMembers]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}roster`, roster);
  }, [roster]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}penalties`, penalties);
  }, [penalties]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}shifting_reports`, shiftingReports);
  }, [shiftingReports]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}booking_issues`, bookingIssueReports);
  }, [bookingIssueReports]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}qc_mistake_alarms`, qcMistakeAlarms);
  }, [qcMistakeAlarms]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}is_weekend_holiday`, isWeekendOrHoliday);
  }, [isWeekendOrHoliday]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}attendance_records`, attendanceRecords);
  }, [attendanceRecords]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}shift_swap_requests`, shiftSwapRequests);
  }, [shiftSwapRequests]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}leave_requests`, leaveRequests);
  }, [leaveRequests]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}monthly_shift_overrides`, monthlyShiftOverrides);
  }, [monthlyShiftOverrides]);

  useEffect(() => {
    safeSetLocalStorage(`${STORAGE_KEY_PREFIX}custom_tracker_rows`, customTrackerRows);
  }, [customTrackerRows]);

  // =========================================================================
  // AUTOMATIC LOCAL VAULT SYNC (IndexedDB + Server Disk, Zero Firestore Quota)
  // =========================================================================
  const initialVaultMeta = readLocalVaultMeta();
  const [localVaultRevision, setLocalVaultRevision] = useState<number>(initialVaultMeta?.revision || 0);
  const [localVaultLastSavedAt, setLocalVaultLastSavedAt] = useState<string | null>(
    initialVaultMeta?.updatedAt || null
  );
  const [localVaultStateBytes, setLocalVaultStateBytes] = useState<number>(0);

  const vaultRevisionRef = useRef<number>(initialVaultMeta?.revision || 0);
  const vaultResetAtRef = useRef<string | undefined>(initialVaultMeta?.resetAt);
  const isHydratingFromVaultRef = useRef<boolean>(false);
  const hasCompletedInitialSyncRef = useRef<boolean>(false);
  const hasSkippedInitialAutoSaveRef = useRef<boolean>(false);
  const pendingVaultSnapshotRef = useRef<LocalVaultSnapshot | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);

  const buildSnapshot = useCallback(
    (revision: number, updatedAt: string, resetAt?: string): LocalVaultSnapshot => ({
      schemaVersion: 1,
      revision,
      updatedAt,
      resetAt,
      contracts,
      hotels,
      lostHotels,
      avoidedHotels,
      emailTasks,
      staffShifts,
      teamMembers,
      roster,
      penalties,
      shiftingReports,
      bookingIssueReports,
      qcMistakeAlarms,
      isWeekendOrHoliday,
      attendanceRecords,
      shiftSwapRequests,
      leaveRequests,
      monthlyShiftOverrides,
      customTrackerRows,
      hotelDirectoryUpdates,
      hotelYearSnapshots,
      dismissedMonthlyExpiryMonth,
      dismissedMMAlertSignature,
    }),
    [
      contracts,
      hotels,
      lostHotels,
      avoidedHotels,
      emailTasks,
      staffShifts,
      teamMembers,
      roster,
      penalties,
      shiftingReports,
      bookingIssueReports,
      qcMistakeAlarms,
      isWeekendOrHoliday,
      attendanceRecords,
      shiftSwapRequests,
      leaveRequests,
      monthlyShiftOverrides,
      customTrackerRows,
      hotelDirectoryUpdates,
      hotelYearSnapshots,
      dismissedMonthlyExpiryMonth,
      dismissedMMAlertSignature,
    ]
  );

  const buildSnapshotRef = useRef(buildSnapshot);
  buildSnapshotRef.current = buildSnapshot;

  const applyVaultSnapshotToState = useCallback((snapshot: LocalVaultSnapshot) => {
    isHydratingFromVaultRef.current = true;
    vaultRevisionRef.current = snapshot.revision || 0;
    vaultResetAtRef.current = snapshot.resetAt;
    const reconciledTeam = reconcileTeamMembersWithSeed(snapshot.teamMembers, SEED_TEAM_MEMBERS);
    setContracts(
      sanitizeContractsAttachmentStorage(
        reconcileContractsSourcingNames(normalizeContractsSupervisionGate(snapshot.contracts))
      )
    );
    setHotels(
      snapshot.hotels.map((h) => ({
        ...h,
        contractStatus: h.manualStatusOverride
          ? normalizePortfolioHotelStatus(h.manualStatusOverride)
          : normalizeBaseHotelStatus(h.contractStatus),
      }))
    );
    setLostHotels(snapshot.lostHotels);
    setAvoidedHotels(snapshot.avoidedHotels);
    setEmailTasks(snapshot.emailTasks);
    setStaffShifts(reconcileStaffShiftsSourcingNames(snapshot.staffShifts, INITIAL_STAFF_SHIFTS));
    setTeamMembers(reconciledTeam);
    setCurrentUser((prev) => {
      const reconciledUser = reconcileCurrentUserWithRoster(prev, reconciledTeam);
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}current_user`, JSON.stringify(reconciledUser));
      } catch {
        // ignore storage quota
      }
      return reconciledUser;
    });
    setRoster(reconcileRosterSourcingNames(snapshot.roster));
    setPenalties(reconcilePenaltiesSourcingNames(snapshot.penalties));
    setShiftingReports(snapshot.shiftingReports);
    setBookingIssueReports(snapshot.bookingIssueReports);
    setQcMistakeAlarms(reconcileQcAlarmsSourcingNames(snapshot.qcMistakeAlarms));
    setIsWeekendOrHoliday(Boolean(snapshot.isWeekendOrHoliday));
    setAttendanceRecords(reconcileAttendanceSourcingNames(snapshot.attendanceRecords));
    setShiftSwapRequests(reconcileShiftSwapsSourcingNames(snapshot.shiftSwapRequests));
    setLeaveRequests(reconcileLeaveRequestsSourcingNames(snapshot.leaveRequests));
    setMonthlyShiftOverrides(snapshot.monthlyShiftOverrides || {});
    setCustomTrackerRows(snapshot.customTrackerRows || []);
    if (Array.isArray(snapshot.hotelDirectoryUpdates) && snapshot.hotelDirectoryUpdates.length > 0) {
      setHotelDirectoryUpdates(snapshot.hotelDirectoryUpdates);
    }
    if (Array.isArray(snapshot.hotelYearSnapshots) && snapshot.hotelYearSnapshots.length > 0) {
      setHotelYearSnapshots(snapshot.hotelYearSnapshots);
    }
    if (snapshot.dismissedMonthlyExpiryMonth !== undefined) {
      setDismissedMonthlyExpiryMonthState(snapshot.dismissedMonthlyExpiryMonth || null);
    }
    if (snapshot.dismissedMMAlertSignature !== undefined) {
      setDismissedMMAlertSignatureState(snapshot.dismissedMMAlertSignature || null);
    }
    setLocalVaultRevision(snapshot.revision || 0);
    setLocalVaultLastSavedAt(snapshot.updatedAt || new Date().toISOString());
    writeLocalVaultMeta({
      revision: snapshot.revision || 0,
      updatedAt: snapshot.updatedAt || new Date().toISOString(),
      resetAt: snapshot.resetAt,
    });
    window.setTimeout(() => {
      isHydratingFromVaultRef.current = false;
    }, 80);
  }, []);

  const pushSnapshotToServerVault = useCallback(
    async (snapshot: LocalVaultSnapshot): Promise<{ saved: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/local-vault/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshot }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          return { saved: false, error: errBody?.error || 'Failed to save to Local Vault.' };
        }
        const data = (await res.json()) as {
          saved?: boolean;
          conflict?: boolean;
          revision?: number;
          updatedAt?: string;
          sizeBytes?: number;
        };
        if (typeof data.sizeBytes === 'number') {
          setLocalVaultStateBytes(data.sizeBytes);
        }
        if (data.saved) {
          pendingVaultSnapshotRef.current = null;
          setLocalVaultRevision(snapshot.revision);
          setLocalVaultLastSavedAt(snapshot.updatedAt);
        }
        return { saved: Boolean(data.saved || data.conflict) };
      } catch (err) {
        return {
          saved: false,
          error: err instanceof Error ? err.message : 'Unable to reach Local Vault server.',
        };
      }
    },
    []
  );

  // Initial startup reconciliation between Browser IndexedDB Vault and Server Disk Local Vault
  useEffect(() => {
    let cancelled = false;
    const mountResetAt = vaultResetAtRef.current;
    const mountRevision = vaultRevisionRef.current;

    const reconcileOnMount = async () => {
      try {
        const [idbSnapshot, serverRes] = await Promise.all([
          loadSnapshotFromIndexedDbVault(),
          fetch('/api/local-vault/state')
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        if (
          cancelled ||
          vaultResetAtRef.current !== mountResetAt ||
          vaultRevisionRef.current !== mountRevision
        ) {
          return;
        }

        const storedMeta = readLocalVaultMeta();
        const effectiveLocalMeta = idbSnapshot
          ? {
              exists: true,
              revision: Math.max(idbSnapshot.revision || 0, storedMeta?.revision || 0),
              updatedAt: idbSnapshot.updatedAt || storedMeta?.updatedAt || new Date().toISOString(),
              resetAt: idbSnapshot.resetAt || storedMeta?.resetAt,
            }
          : storedMeta
          ? {
              exists: true,
              revision: storedMeta.revision,
              updatedAt: storedMeta.updatedAt,
              resetAt: storedMeta.resetAt,
            }
          : { exists: false, revision: 0, updatedAt: '' };

        const serverExists = Boolean(serverRes?.exists && serverRes?.snapshot);
        const serverMeta = serverExists
          ? {
              exists: true,
              revision: Number(serverRes.revision || serverRes.snapshot.revision || 0),
              updatedAt: String(serverRes.updatedAt || serverRes.snapshot.updatedAt || ''),
              resetAt: serverRes.resetAt || serverRes.snapshot.resetAt,
            }
          : { exists: false, revision: 0, updatedAt: '' };

        if (typeof serverRes?.sizeBytes === 'number') {
          setLocalVaultStateBytes(serverRes.sizeBytes);
        }

        const decision = resolveVaultSyncDecision(effectiveLocalMeta, serverMeta);

        if (decision === 'use_server' && serverRes?.snapshot) {
          applyVaultSnapshotToState(serverRes.snapshot as LocalVaultSnapshot);
          await saveSnapshotToIndexedDbVault(serverRes.snapshot as LocalVaultSnapshot);
        } else if (decision === 'push_local') {
          const snapshotToPush =
            idbSnapshot && idbSnapshot.revision >= vaultRevisionRef.current
              ? idbSnapshot
              : buildSnapshotRef.current(
                  Math.max(1, vaultRevisionRef.current),
                  new Date().toISOString(),
                  vaultResetAtRef.current
                );
          if (idbSnapshot && idbSnapshot.revision > vaultRevisionRef.current) {
            applyVaultSnapshotToState(idbSnapshot);
          } else {
            vaultRevisionRef.current = snapshotToPush.revision;
            writeLocalVaultMeta({
              revision: snapshotToPush.revision,
              updatedAt: snapshotToPush.updatedAt,
              resetAt: snapshotToPush.resetAt,
            });
            await saveSnapshotToIndexedDbVault(snapshotToPush);
          }
          await pushSnapshotToServerVault(snapshotToPush);
        } else if (idbSnapshot && idbSnapshot.revision >= (storedMeta?.revision || 0)) {
          // Ensure IndexedDB state is active even if localStorage hit quota limit
          applyVaultSnapshotToState(idbSnapshot);
        }
      } finally {
        if (!cancelled) {
          hasCompletedInitialSyncRef.current = true;
        }
      }
    };

    reconcileOnMount();
    return () => {
      cancelled = true;
    };
  }, [applyVaultSnapshotToState, pushSnapshotToServerVault]);

  // Automatic continuous save to Browser IndexedDB + Debounced Server Local Vault whenever CRM state changes
  useEffect(() => {
    if (!hasSkippedInitialAutoSaveRef.current) {
      hasSkippedInitialAutoSaveRef.current = true;
      return;
    }
    if (isHydratingFromVaultRef.current || !hasCompletedInitialSyncRef.current) {
      return;
    }

    const nextRevision = vaultRevisionRef.current + 1;
    const nowIso = new Date().toISOString();
    vaultRevisionRef.current = nextRevision;

    const snapshot = buildSnapshot(nextRevision, nowIso, vaultResetAtRef.current);
    pendingVaultSnapshotRef.current = snapshot;

    setLocalVaultRevision(nextRevision);
    setLocalVaultLastSavedAt(nowIso);
    writeLocalVaultMeta({
      revision: nextRevision,
      updatedAt: nowIso,
      resetAt: vaultResetAtRef.current,
    });
    void saveSnapshotToIndexedDbVault(snapshot);

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      void pushSnapshotToServerVault(snapshot);
    }, 450);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [buildSnapshot, pushSnapshotToServerVault]);

  // Flush pending Local Vault writes when closing or backgrounding the browser tab
  useEffect(() => {
    const flushPendingVault = () => {
      const pending = pendingVaultSnapshotRef.current;
      if (!pending) return;
      try {
        void fetch('/api/local-vault/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshot: pending }),
          keepalive: true,
        });
      } catch {
        // IndexedDB already saved synchronously before unload
      }
    };

    window.addEventListener('pagehide', flushPendingVault);
    window.addEventListener('beforeunload', flushPendingVault);
    return () => {
      window.removeEventListener('pagehide', flushPendingVault);
      window.removeEventListener('beforeunload', flushPendingVault);
    };
  }, []);

  const saveNowToLocalVault = useCallback(async (): Promise<{ saved: boolean; error?: string }> => {
    if (!checkCanAccessLocalVault(currentUser)) {
      return {
        saved: false,
        error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
      };
    }
    const nextRevision = Math.max(1, vaultRevisionRef.current + 1);
    const nowIso = new Date().toISOString();
    vaultRevisionRef.current = nextRevision;
    const snapshot = buildSnapshot(nextRevision, nowIso, vaultResetAtRef.current);
    pendingVaultSnapshotRef.current = snapshot;
    writeLocalVaultMeta({
      revision: nextRevision,
      updatedAt: nowIso,
      resetAt: vaultResetAtRef.current,
    });
    await saveSnapshotToIndexedDbVault(snapshot);
    return pushSnapshotToServerVault(snapshot);
  }, [buildSnapshot, currentUser, pushSnapshotToServerVault]);

  const exportLocalVaultSnapshot = useCallback((): LocalVaultSnapshot => {
    return buildSnapshot(
      Math.max(1, vaultRevisionRef.current),
      new Date().toISOString(),
      vaultResetAtRef.current
    );
  }, [buildSnapshot]);

  const restoreLocalVaultSnapshot = useCallback(
    async (snapshot: LocalVaultSnapshot): Promise<{ restored: boolean; error?: string }> => {
      if (!checkCanAccessLocalVault(currentUser)) {
        return {
          restored: false,
          error: 'Access denied: Only Head of Contracting has access to the Local Vault.',
        };
      }
      const nextRevision = Math.max(vaultRevisionRef.current + 1, (snapshot.revision || 0) + 1);
      const nowIso = new Date().toISOString();
      const normalized: LocalVaultSnapshot = {
        ...snapshot,
        schemaVersion: 1,
        revision: nextRevision,
        updatedAt: nowIso,
      };
      applyVaultSnapshotToState(normalized);
      await saveSnapshotToIndexedDbVault(normalized);
      const result = await pushSnapshotToServerVault(normalized);
      return { restored: result.saved, error: result.error };
    },
    [applyVaultSnapshotToState, currentUser, pushSnapshotToServerVault]
  );

  // Dynamically merge official October 2026 Contracting Tracker with live approached deals sent by Market Managers
  const contractingTrackerRows = useMemo(() => {
    return buildMergedContractingTracker(CONTRACTING_TRACKER_OCTOBER_2026, contracts, customTrackerRows);
  }, [contracts, customTrackerRows]);

  const addContractingTrackerRow = (row: Omit<ContractingTrackerRow, 'count'>): { success: boolean; error?: string } => {
    const newRow: ContractingTrackerRow = {
      ...row,
      count: contractingTrackerRows.length + 1,
      isLiveApproached: true,
    };
    setCustomTrackerRows((prev) => [newRow, ...prev]);

    // If row doesn't have a linked sourceContractId, also record in CRM pipeline
    if (!row.sourceContractId) {
      addContract({
        title: row.contractType === 'Promotion' ? 'Promotion' : 'Contract',
        hotelId: `custom-hotel-${Date.now()}`,
        hotelName: row.hotelName,
        destinationCity: 'Destination City',
        destinationCountry: row.country,
        contractType: row.contractType === 'Promotion' ? 'flash_sale_promo' : row.contractType === 'Renewal' ? 'seasonal_renewal' : 'annual_contract',
        priority: 'high',
        currency: 'USD',
        commissionPercentage: 0,
        validFrom: '2026-11-01',
        validTo: '2027-10-31',
        contractingOwner: row.contractorName,
        approachedBy: row.contractorName,
        stage: 'assigned_to_sourcing',
        assignedToSourcingBy: 'Youssef Ahmed',
        assignedToSourcingDate: new Date().toISOString().split('T')[0],
        notes: row.contractorNotes,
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
      });
    }

    return { success: true };
  };

  // RBAC Permission Checkers
  const canAccessSupervisionPool = (): boolean => {
    const name = currentUser.name;
    const role = currentUser.role;
    return (
      name === 'Amer Alnajjar' ||
      name === 'Youssef Ahmed' ||
      name === 'Yousef Ahmed' ||
      name === 'Karim Khamis' ||
      role === 'head_of_contracting' ||
      role === 'sourcing_leadership'
    );
  };

  const canAccessMinusPoints = (): boolean => {
    const name = currentUser.name;
    const role = currentUser.role;
    return (
      name === 'Amer Alnajjar' ||
      name === 'Youssef Ahmed' ||
      name === 'Yousef Ahmed' ||
      name === 'Karim Khamis' ||
      role === 'head_of_contracting' ||
      role === 'sourcing_leadership'
    );
  };

  const canCreateContract = (): boolean => {
    if (currentUser.role === 'head_of_contracting' || currentUser.role === 'contracting') {
      return true;
    }
    // During weekends and public holidays, QC specialists are authorized to create tickets
    if (isWeekendOrHoliday && currentUser.role === 'sourcing_qc') {
      return true;
    }
    return false;
  };

  const canAccessShifting = (): boolean => {
    return currentUser.role === 'head_of_contracting' || currentUser.role === 'contracting';
  };

  const canAccessBookingIssues = (): boolean => {
    return currentUser.role === 'head_of_contracting' || currentUser.role === 'contracting';
  };

  const canAccessLiveContracts = (): boolean => {
    return (
      currentUser.name === 'Amer Alnajjar' ||
      currentUser.role === 'head_of_contracting' ||
      currentUser.role === 'contracting' ||
      currentUser.name === 'Youssef Ahmed' ||
      currentUser.name === 'Yousef Ahmed' ||
      currentUser.name === 'Karim Khamis' ||
      currentUser.role === 'sourcing_leadership'
    );
  };

  const canChangePassword = (member?: TeamMember): boolean => {
    const target = member || currentUser;
    // Sourcing desk (contracting@nowworld.com) password is centrally governed
    return target.email !== 'contracting@nowworld.com';
  };

  const canAccessAnalytics = (): boolean => canViewAnalytics(currentUser);
  const canAccessMMTracker = (): boolean => canViewMMTracker(currentUser);
  const canAccessHotels = (): boolean => canAccessHotelsTab(currentUser);
  const canEditShiftOrLeave = (): boolean => canEditShiftOrLeaveStatus(currentUser);
  const canEditActiveProperties = (): boolean => checkCanEditActiveProperties(currentUser);
  const canManageHotelProperty = (
    hotel: Pick<HotelAccount, 'managedBy' | 'recommendedMarketManager'> | null | undefined
  ): boolean => checkCanEditOrRemoveHotelProperty(currentUser, hotel);
  const canToggleHotelStatus = (): boolean => checkCanToggleHotelActiveStatus(currentUser);
  const canControlOnMailDuty = (): boolean => checkCanControlOnMailDuty(currentUser);

  const addStaffPenalty = (penalty: Omit<StaffPenalty, 'id' | 'assignedAt'>) => {
    const supervisor = penalty.assignedBy || currentUser.name || 'Youssef Ahmed';
    if (!canAssignMistakePenalty(supervisor)) {
      return { 
        success: false, 
        error: 'Unauthorized: Only Amer Alnajjar, Youssef Ahmed, and Karim Khamis have authority to assign minus points.' 
      };
    }
    if (!isAllowedPenaltyPoint(penalty.points)) {
      return {
        success: false,
        error: `Invalid penalty value (${penalty.points}). Allowed minus points are strictly integers from -1 to -30.`
      };
    }

    const newPenalty: StaffPenalty = {
      ...penalty,
      id: `pen-${Date.now()}`,
      assignedBy: supervisor,
      assignedAt: new Date().toISOString(),
    };

    setPenalties((prev) => [newPenalty, ...prev]);
    return { success: true };
  };

  const removeStaffPenalty = (penaltyId: string) => {
    setPenalties((prev) => prev.filter((p) => p.id !== penaltyId));
  };

  const addShiftingReport = (report: Omit<ShiftingReportItem, 'id' | 'createdAt'>) => {
    const newReport: ShiftingReportItem = {
      ...report,
      submittedByMarketManager:
        currentUser?.role === 'contracting' && currentUser.name
          ? currentUser.name
          : report.submittedByMarketManager,
      id: `shift-rep-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setShiftingReports((prev) => [newReport, ...prev]);
    return { success: true };
  };

  const addBookingIssueReport = (report: Omit<BookingIssueReportItem, 'id' | 'createdAt'>) => {
    const newReport: BookingIssueReportItem = {
      ...report,
      marketManager:
        currentUser?.role === 'contracting' && currentUser.name
          ? currentUser.name
          : report.marketManager,
      createdBy:
        currentUser?.role === 'contracting' && currentUser.name
          ? currentUser.name
          : report.createdBy,
      id: `bkir-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setBookingIssueReports((prev) => [newReport, ...prev]);
    return { success: true };
  };

  const flagQcMistakeAlarm = (alarm: Omit<QCDistakeAlarm, 'id' | 'flaggedAt' | 'status'>) => {
    const newAlarm: QCDistakeAlarm = {
      ...alarm,
      id: `qca-${Date.now()}`,
      flaggedAt: new Date().toISOString(),
      status: 'pending_review',
    };
    setQcMistakeAlarms((prev) => [newAlarm, ...prev]);
  };

  const resolveQcMistakeAlarm = (
    alarmId: string, 
    action: 'penalty_applied' | 'dismissed', 
    penaltyPoints?: PenaltyPointsValue, 
    reviewerName?: string
  ) => {
    setQcMistakeAlarms((prev) =>
      prev.map((a) =>
        a.id === alarmId
          ? {
              ...a,
              status: action,
              penaltyPointsAssigned: penaltyPoints,
              reviewedBy: reviewerName || currentUser.name,
              reviewedAt: new Date().toISOString(),
            }
          : a
      )
    );
  };

  const recordAttendanceLogin = (member: TeamMember, isMobileSimulated: boolean = false): AttendanceRecord => {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeFormatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    const dateFormatted = now.toISOString().split('T')[0];

    // Check scheduled shift: standard 08:30 AM
    // Grace period up to 08:40 AM
    const isLate = hours > 8 || (hours === 8 && minutes > 40);
    const status: AttendanceRecord['status'] = isMobileSimulated 
      ? 'mobile_blocked' 
      : isLate 
      ? 'present_late' 
      : 'present_ontime';

    const newRecord: AttendanceRecord = {
      id: `att-${Date.now()}`,
      memberId: member.id,
      memberName: member.name,
      role: member.role,
      loginTime: now.toISOString(),
      loginFormatted: timeFormatted,
      date: dateFormatted,
      deviceType: isMobileSimulated ? 'mobile' : 'desktop',
      userAgentSnippet: isMobileSimulated 
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4) Mobile Safari/604.1'
        : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Desktop Workstation',
      isMobileAttempt: isMobileSimulated,
      isLate,
      scheduledShiftStart: member.dutyShift?.split(' - ')[0] || '08:30 AM',
      status,
      networkLocation: isMobileSimulated 
        ? 'Cellular Public Gateway (Mobile IP - Blocked)' 
        : member.assignedIpAddress 
        ? `Nirvana Workstation IP (${member.assignedIpAddress})`
        : 'Nirvana HQ Office LAN (10.10.4.52)',
    };

    setAttendanceRecords((prev) => [newRecord, ...prev]);
    return newRecord;
  };

  const recordAttendanceLogout = (
    member: TeamMember
  ): { success: boolean; record?: AttendanceRecord; error?: string } => {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeFormatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    const localTodayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const utcTodayISO = now.toISOString().split('T')[0];

    const matchingOpen = attendanceRecords
      .filter(
        (rec) =>
          rec.memberId === member.id &&
          (rec.date === localTodayISO || rec.date === utcTodayISO) &&
          !rec.isMobileAttempt &&
          rec.status !== 'mobile_blocked' &&
          !rec.logoutTime
      )
      .sort((a, b) => (b.loginTime || '').localeCompare(a.loginTime || ''))[0];

    if (!matchingOpen) {
      return {
        success: false,
        error: 'Please Clock-In on Office Desktop before recording your end-of-duty Clock-Out.',
      };
    }

    const updatedRecord: AttendanceRecord = {
      ...matchingOpen,
      logoutTime: now.toISOString(),
      logoutFormatted: timeFormatted,
    };

    setAttendanceRecords((prev) =>
      prev.map((rec) => (rec.id === matchingOpen.id ? updatedRecord : rec))
    );
    return { success: true, record: updatedRecord };
  };

  const changeStaffPassword = (memberId: string, newPassword: string): { success: boolean; error?: string } => {
    const member = teamMembers.find((m) => m.id === memberId);
    if (!member) {
      return { success: false, error: 'Staff member not found.' };
    }
    if (member.email === 'contracting@nowworld.com') {
      return { 
        success: false, 
        error: 'Sourcing team desk password (contracting@nowworld.com) is centrally controlled by Nirvana Sourcing Leadership and cannot be modified by individual staff.' 
      };
    }
    if (!newPassword || newPassword.trim().length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    setTeamMembers((prev) =>
      prev.map((m) =>
        m.id === memberId ? { ...m, password: newPassword.trim() } : m
      )
    );

    if (currentUser.id === memberId) {
      setCurrentUser((prev) => ({ ...prev, password: newPassword.trim() }));
    }

    return { success: true };
  };

  // 2-Step Shift Swap Request Protocol (Restricted strictly to DE & QC staff)
  const requestShiftSwap = (swapData: Omit<ShiftSwapRequest, 'id' | 'createdAt' | 'status'>): { success: boolean; error?: string } => {
    if (!canParticipateInShiftSwap(currentUser)) {
      return {
        success: false,
        error: 'Shift swap requests are restricted strictly to Sourcing Team members (Data Entry & QC) only.',
      };
    }
    if (!swapData.targetColleagueId || !swapData.swapDate) {
      return { success: false, error: 'Please choose target colleague and scheduled swap date.' };
    }
    const requesterMember = teamMembers.find((m) => m.id === swapData.requesterId || m.name === swapData.requesterName);
    const colleagueMember = teamMembers.find((m) => m.id === swapData.targetColleagueId || m.name === swapData.targetColleagueName);
    if (!requesterMember || (requesterMember.id !== currentUser.id && requesterMember.name !== currentUser.name)) {
      return {
        success: false,
        error: 'Sourcing specialists may only submit shift swap requests for themselves.',
      };
    }
    const eligibility = canCreateShiftSwapBetween(requesterMember, colleagueMember);
    if (!eligibility.allowed) {
      return { success: false, error: eligibility.reason };
    }

    const newSwap: ShiftSwapRequest = {
      ...swapData,
      id: `swap-${Date.now()}`,
      status: 'pending_colleague_approval',
      createdAt: new Date().toISOString(),
    };
    setShiftSwapRequests((prev) => [newSwap, ...prev]);
    return { success: true };
  };

  const respondToShiftSwapAsColleague = (swapId: string, approve: boolean, remarks?: string) => {
    const targetSwap = shiftSwapRequests.find((s) => s.id === swapId);
    if (!targetSwap || !canRespondAsSwapColleague(currentUser, targetSwap)) {
      return;
    }

    setShiftSwapRequests((prev) =>
      prev.map((s) => {
        if (s.id !== swapId) return s;
        return {
          ...s,
          status: approve ? 'pending_supervisor_approval' : 'colleague_rejected',
          colleagueActionAt: new Date().toISOString(),
          colleagueRemarks: remarks || (approve ? `Approved by ${currentUser.name}. Forwarded to Sourcing Supervision.` : `Declined by ${currentUser.name}.`),
        };
      })
    );
  };

  const respondToShiftSwapAsSupervisor = (swapId: string, approve: boolean, supervisorName: string, remarks?: string) => {
    const targetSwap = shiftSwapRequests.find((s) => s.id === swapId);
    if (!targetSwap || !canAuthorizeSwapAsSupervisor(currentUser, targetSwap)) {
      return;
    }
    const effectiveSupervisor = currentUser.name || supervisorName;

    setShiftSwapRequests((prev) =>
      prev.map((s) => {
        if (s.id !== swapId) return s;
        return {
          ...s,
          status: approve ? 'supervisor_approved' : 'supervisor_rejected',
          supervisorActionBy: effectiveSupervisor,
          supervisorActionAt: new Date().toISOString(),
          supervisorRemarks: remarks || (approve ? `Approved by Sourcing Supervision (${effectiveSupervisor}). Shifts updated.` : `Rejected by Sourcing Supervision (${effectiveSupervisor}).`),
        };
      })
    );

    // If supervisor approved, execute the shift exchange on the live roster
    if (approve && targetSwap) {
      const requester = teamMembers.find((m) => m.id === targetSwap.requesterId);
      const colleague = teamMembers.find((m) => m.id === targetSwap.targetColleagueId);

      if (requester && colleague) {
        const normalizeShift = (str: string) => {
          if (str.includes('13:00') || str.toLowerCase().includes('evening')) {
            return { shiftName: '13:00 - 22:00', startTime: '01:00 PM' };
          }
          return { shiftName: '08:30 - 17:30', startTime: '08:30 AM' };
        };

        const reqTarget = normalizeShift(targetSwap.targetCurrentShift);
        const colTarget = normalizeShift(targetSwap.requesterCurrentShift);

        const requesterNewShift = reqTarget.shiftName;
        const requesterNewStart = reqTarget.startTime;

        const colleagueNewShift = colTarget.shiftName;
        const colleagueNewStart = colTarget.startTime;

        setTeamMembers((prev) =>
          prev.map((m) => {
            if (m.id === requester.id) {
              return { ...m, dutyShift: requesterNewShift, shiftStartTime: requesterNewStart };
            }
            if (m.id === colleague.id) {
              return { ...m, dutyShift: colleagueNewShift, shiftStartTime: colleagueNewStart };
            }
            return m;
          })
        );

        setStaffShifts((prev) =>
          prev.map((s) => {
            if (s.memberId === requester.id) {
              return { ...s, shiftName: requesterNewShift, shiftStartTime: requesterNewStart };
            }
            if (s.memberId === colleague.id) {
              return { ...s, shiftName: colleagueNewShift, shiftStartTime: colleagueNewStart };
            }
            return s;
          })
        );
      }
    }
  };

  // Staff Leave Request Management
  // 1. Sourcing Team -> Final approval by Sourcing Leadership (Yousef Ahmed & Karim Khamis)
  // 2. Market Managers & Sourcing Leadership -> Final approval by Head of Contracting (Amer Alnajjar)
  const submitLeaveRequest = (req: Omit<LeaveRequest, 'id' | 'requestedAt' | 'status'>): { success: boolean; error?: string } => {
    if (!req.staffId || !req.startDate || !req.endDate) {
      return { success: false, error: 'Please specify the staff member, leave period, and dates.' };
    }
    if (
      (isSourcingTeamMemberOnly(currentUser) || isMarketManagerOnly(currentUser)) &&
      !isSamePermissionUser(currentUser, { id: req.staffId, name: req.staffName })
    ) {
      return { success: false, error: 'Staff members can submit leave requests only for themselves.' };
    }

    const isSourcingTeam = req.department === 'sourcing_team' || req.staffRole === 'sourcing_data_entry' || req.staffRole === 'sourcing_qc';
    const status: LeaveRequest['status'] = isSourcingTeam 
      ? 'pending_sourcing_leadership' 
      : 'pending_head_of_contracting';

    const newLeave: LeaveRequest = {
      ...req,
      id: `leave-${Date.now()}`,
      status,
      requestedAt: new Date().toISOString(),
    };

    setLeaveRequests((prev) => [newLeave, ...prev]);
    return { success: true };
  };

  const approveLeaveRequest = (requestId: string, reviewerName: string, reviewNotes?: string) => {
    const target = leaveRequests.find((r) => r.id === requestId);
    if (!target || target.status === 'approved' || !canApproveOrRejectLeaveRequest(currentUser, target)) return;
    const effectiveReviewer = currentUser.name || reviewerName;

    const matchedMember =
      teamMembers.find((m) => m.id === target.staffId) ||
      teamMembers.find((m) => m.name === target.staffName);

    const delta = matchedMember
      ? applyApprovedLeaveToMemberWithDelta(matchedMember, target)
      : null;

    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'approved',
              reviewedBy: effectiveReviewer,
              reviewedAt: new Date().toISOString(),
              reviewNotes: reviewNotes || `Officially approved by ${effectiveReviewer}.`,
              deductedDays: delta ? delta.deductedDays : r.deductedDays,
              deductedHours: delta ? delta.deductedHours : r.deductedHours,
              deductedSickDays: delta ? delta.deductedSickDays : r.deductedSickDays,
            }
          : r
      )
    );

    const nextLeaveStatus =
      target.leaveType === 'short_permission'
        ? 'short_leave'
        : target.leaveType === 'sick_leave'
        ? 'on_sick_leave'
        : 'on_annual_leave';

    // Automatically deduct approved leave duration from team member's remaining balance and update status
    setTeamMembers((prev) =>
      prev.map((m) => {
        const isMatch = matchedMember ? m.id === matchedMember.id : (m.id === target.staffId || m.name === target.staffName);
        return isMatch ? applyApprovedLeaveToMemberWithDelta(m, target).updatedMember : m;
      })
    );

    if (matchedMember && currentUser?.id === matchedMember.id) {
      setCurrentUser((prev) => applyApprovedLeaveToMemberWithDelta(prev, target).updatedMember);
    }

    setStaffShifts((prev) =>
      prev.map((s) => {
        const isMatch = matchedMember
          ? s.memberId === matchedMember.id || s.memberName === matchedMember.name
          : s.memberId === target.staffId;
        return isMatch
          ? { ...s, leaveStatus: nextLeaveStatus as any, leaveStartDate: target.startDate, leaveEndDate: target.endDate }
          : s;
      })
    );
  };

  const updateStaffLeaveBalances = (
    updates: LeaveBalanceUpdateInput[]
  ): { success: boolean; updatedCount: number; error?: string } => {
    if (!canEditLeaveBalances(currentUser)) {
      return {
        success: false,
        updatedCount: 0,
        error: 'Only the Head of Contracting can set starting remaining leave balances for the team.',
      };
    }
    if (!updates || updates.length === 0) {
      return { success: false, updatedCount: 0, error: 'No team leave balance changes to save.' };
    }

    const updatedIds = new Set(updates.map((u) => u.memberId));
    setTeamMembers((prev) => applyTeamRemainingLeaveBalances(prev, updates));
    if (currentUser?.id && updatedIds.has(currentUser.id)) {
      setCurrentUser((prev) => applyTeamRemainingLeaveBalances([prev], updates)[0]);
    }
    return { success: true, updatedCount: updates.length };
  };

  const rejectLeaveRequest = (requestId: string, reviewerName: string, reviewNotes?: string) => {
    const target = leaveRequests.find((r) => r.id === requestId);
    if (!target || !canApproveOrRejectLeaveRequest(currentUser, target)) return;
    const effectiveReviewer = currentUser.name || reviewerName;

    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'rejected',
              reviewedBy: effectiveReviewer,
              reviewedAt: new Date().toISOString(),
              reviewNotes: reviewNotes || `Declined by ${effectiveReviewer}.`,
            }
          : r
      )
    );
  };

  const requestLeaveRecall = (
    requestId: string,
    recallReason?: string
  ): { success: boolean; error?: string } => {
    const target = leaveRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, error: 'Leave request could not be found.' };
    }
    if (!canRecallLeaveRequest(currentUser, target)) {
      return {
        success: false,
        error: 'Only the staff member who submitted this active or pending leave request can request a recall.',
      };
    }

    const isSourcingTeam =
      target.department === 'sourcing_team' ||
      target.staffRole === 'sourcing_data_entry' ||
      target.staffRole === 'sourcing_qc';
    const nextRecallStatus: LeaveRequest['status'] = isSourcingTeam
      ? 'recall_pending_sourcing_leadership'
      : 'recall_pending_head_of_contracting';

    const nowIso = new Date().toISOString();
    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              previousStatusBeforeRecall: r.status,
              status: nextRecallStatus,
              recallRequestedAt: nowIso,
              recallReason: recallReason?.trim() || 'Requested by staff member to recall leave and return to duty.',
            }
          : r
      )
    );
    return { success: true };
  };

  const approveLeaveRecall = (
    requestId: string,
    reviewerName: string,
    reviewNotes?: string
  ): { success: boolean; error?: string } => {
    const target = leaveRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, error: 'Leave request not found.' };
    }
    if (!canApproveOrRejectLeaveRecall(currentUser, target)) {
      return {
        success: false,
        error:
          target.status === 'recall_pending_sourcing_leadership'
            ? 'Only Sourcing Supervision can approve or reject sourcing team leave recalls.'
            : 'Only the Head of Contracting can approve or reject Market Manager or Sourcing Supervision leave recalls.',
      };
    }
    if (target.balanceRestoredAt) {
      return { success: false, error: 'This leave recall has already been finalized.' };
    }

    const effectiveReviewer = currentUser.name || reviewerName;
    const nowIso = new Date().toISOString();

    const matchedMember =
      teamMembers.find((m) => m.id === target.staffId) ||
      teamMembers.find((m) => m.name === target.staffName);

    const remainingActiveApprovedLeave = leaveRequests.find(
      (r) =>
        r.id !== requestId &&
        r.status === 'approved' &&
        (r.staffId === target.staffId || r.staffName === target.staffName)
    );

    const restoreResult = matchedMember
      ? restoreRecalledLeaveToMember(matchedMember, target, remainingActiveApprovedLeave)
      : null;

    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'recalled',
              recallReviewedBy: effectiveReviewer,
              recallReviewedAt: nowIso,
              recallReviewNotes:
                reviewNotes?.trim() ||
                (restoreResult && (restoreResult.restoredDays > 0 || restoreResult.restoredHours > 0)
                  ? `Recall approved by ${effectiveReviewer}. Deducted leave restored to balance.`
                  : `Recall approved by ${effectiveReviewer}.`),
              balanceRestoredAt: nowIso,
            }
          : r
      )
    );

    const wasApprovedBeforeRecall =
      !target.previousStatusBeforeRecall || target.previousStatusBeforeRecall === 'approved';

    if (wasApprovedBeforeRecall) {
      setTeamMembers((prev) =>
        prev.map((m) => {
          const isMatch = matchedMember
            ? m.id === matchedMember.id
            : m.id === target.staffId || m.name === target.staffName;
          return isMatch
            ? restoreRecalledLeaveToMember(m, target, remainingActiveApprovedLeave).updatedMember
            : m;
        })
      );

      if (matchedMember && currentUser?.id === matchedMember.id) {
        setCurrentUser((prev) =>
          restoreRecalledLeaveToMember(prev, target, remainingActiveApprovedLeave).updatedMember
        );
      }

      const fallbackStatus = remainingActiveApprovedLeave
        ? remainingActiveApprovedLeave.leaveType === 'short_permission'
          ? 'short_leave'
          : remainingActiveApprovedLeave.leaveType === 'sick_leave'
          ? 'on_sick_leave'
          : 'on_annual_leave'
        : 'active_duty';

      setStaffShifts((prev) =>
        prev.map((s) => {
          const isMatch = matchedMember
            ? s.memberId === matchedMember.id || s.memberName === matchedMember.name
            : s.memberId === target.staffId;
          return isMatch
            ? {
                ...s,
                leaveStatus: fallbackStatus as any,
                leaveStartDate: remainingActiveApprovedLeave?.startDate,
                leaveEndDate: remainingActiveApprovedLeave?.endDate,
              }
            : s;
        })
      );
    }

    return { success: true };
  };

  const rejectLeaveRecall = (
    requestId: string,
    reviewerName: string,
    reviewNotes?: string
  ): { success: boolean; error?: string } => {
    const target = leaveRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, error: 'Leave request not found.' };
    }
    if (!canApproveOrRejectLeaveRecall(currentUser, target)) {
      return {
        success: false,
        error: 'You do not have manager authority to reject this leave recall request.',
      };
    }

    const effectiveReviewer = currentUser.name || reviewerName;
    const nowIso = new Date().toISOString();
    const restoredStatus: LeaveRequest['status'] =
      target.previousStatusBeforeRecall ||
      (target.reviewedBy ? 'approved' : target.department === 'sourcing_team' ? 'pending_sourcing_leadership' : 'pending_head_of_contracting');

    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: restoredStatus,
              recallReviewedBy: effectiveReviewer,
              recallReviewedAt: nowIso,
              recallReviewNotes:
                reviewNotes?.trim() || `Recall declined by ${effectiveReviewer}. Original leave remains active.`,
            }
          : r
      )
    );
    return { success: true };
  };

  const addContract = (item: Omit<ContractPromotionItem, 'id' | 'approachedDate' | 'lastUpdatedDate' | 'dataEntry' | 'qcAudit' | 'inquiries'>) => {
    // Validate worldwide scope: excluding UAE!
    const check = isCountryPermitted(item.destinationCountry);
    if (!check.permitted) {
      return { success: false, error: check.reason };
    }

    const newId = `item-${Date.now()}`;
    const today = new Date().toISOString().split('T')[0];
    
    let finalOwner =
      currentUser?.role === 'contracting' && currentUser.name
        ? currentUser.name
        : item.contractingOwner;
    let finalApproachedBy =
      currentUser?.role === 'contracting' && currentUser.name
        ? currentUser.name
        : item.approachedBy;
    let finalNotes = item.notes;

    // Weekend & Public Holiday QC Exception:
    // When MM is off duty, QC creates ticket; automatically credit under the designated Market Manager
    if (isWeekendOrHoliday && currentUser.role === 'sourcing_qc') {
      const resolvedMM = getMarketManagerForCountry(item.destinationCountry);
      finalOwner = resolvedMM.managerName;
      finalApproachedBy = resolvedMM.managerName;
      finalNotes = [
        finalNotes,
        `⚠️ Weekend/Holiday Duty Ticket: Created by QC Specialist ${currentUser.name}. Credited to Market Manager ${resolvedMM.managerName} (${item.destinationCountry}).`
      ].filter(Boolean).join(' | ');
    }

    const newContract: ContractPromotionItem = {
      ...item,
      attachment: sanitizeContractAttachmentRecord(item.attachment),
      id: newId,
      contractingOwner: finalOwner,
      approachedBy: finalApproachedBy,
      notes: finalNotes,
      approachedDate: today,
      lastUpdatedDate: today,
      stage: item.stage || 'assigned_to_sourcing',
      assignedToSourcingBy: item.assignedToSourcingBy || 'Youssef Ahmed',
      assignedToSourcingDate: item.assignedToSourcingDate || (item.stage === 'assigned_to_sourcing' || !item.stage ? today : undefined),
      difficultyScore: normalizeDifficulty(item.difficultyScore || 5),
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
        blackoutAndValidityDatesConfirmed: false,
        backOfficeReferenceMatch: false,
        qcStatus: 'pending',
      },
    };

    setContracts((prev) => [newContract, ...prev]);

    const existingHotelMatch = hotels.some(
      (h) => h.id === item.hotelId || h.name.trim().toLowerCase() === item.hotelName.trim().toLowerCase()
    );
    const createdHotelId = item.hotelId || `hotel-${Date.now()}`;
    const createdHotelAtIso = new Date().toISOString();
    const newAutoHotelAccount: HotelAccount | null = existingHotelMatch
      ? null
      : {
          id: createdHotelId,
          name: item.hotelName,
          chain: 'Independent Hotel',
          starRating: 5,
          country: item.destinationCountry,
          city: item.destinationCity,
          region: item.destinationCountry.toLowerCase().includes('emirates') ? 'EMEA' : 'EMEA',
          address: item.hotelAddress || `${item.destinationCity}, ${item.destinationCountry}`,
          contractStatus: 'Active',
          contractStartDate: item.validFrom || today,
          contractEndDate: item.validTo,
          contractType: 'New',
          managedBy: finalOwner,
          recommendedMarketManager: finalOwner,
          activeContractsCount: 1,
          sourceCatalog: 'manual_entry',
          addedAt: createdHotelAtIso,
          addedBy: finalApproachedBy || currentUser?.name || finalOwner,
          contacts: [
            {
              id: `hc-${Date.now()}`,
              name: item.contactPerson || 'Contracting Partner',
              role: item.contactDesignation || 'Director of Sales',
              email: item.contactEmail || 'contracting@hotel.com',
              phone: item.contactPhone || '+971 4 000 0000',
            },
          ],
        };

    // Sync hotel information & contact details to Active Contracted Properties
    setHotels((prev) => {
      const matchIdx = prev.findIndex(
        (h) => h.id === item.hotelId || h.name.trim().toLowerCase() === item.hotelName.trim().toLowerCase()
      );

      if (matchIdx >= 0) {
        return prev.map((h, idx) => {
          if (idx !== matchIdx) return h;
          const currentContacts = h.contacts || [];
          const primaryContact = currentContacts[0] || {
            id: `hc-${Date.now()}`,
            name: '',
            role: '',
            email: '',
            phone: '',
          };

          const updatedContact = {
            ...primaryContact,
            name: item.contactPerson || primaryContact.name || 'Contracting Partner',
            role: item.contactDesignation || primaryContact.role || 'Director of Sales',
            email: item.contactEmail || primaryContact.email || 'contracting@hotel.com',
            phone: item.contactPhone || primaryContact.phone || '+971 4 000 0000',
          };

          const hasOpenTicket = OPEN_SOURCING_TICKET_STAGES.has(newContract.stage);
          return {
            ...h,
            activeContractsCount: h.activeContractsCount + 1,
            contractStatus: hasOpenTicket ? 'Active' : normalizeBaseHotelStatus(h.contractStatus),
            manualStatusOverride: hasOpenTicket ? undefined : h.manualStatusOverride,
            address: item.hotelAddress || h.address,
            contacts: [updatedContact, ...currentContacts.slice(1)],
          };
        });
      } else if (newAutoHotelAccount) {
        return [newAutoHotelAccount, ...prev];
      }
      return prev;
    });

    if (newAutoHotelAccount) {
      const addedRecord = buildHotelDirectoryUpdateRecord(newAutoHotelAccount, {
        eventType: 'added',
        eventAt: createdHotelAtIso,
        recordedBy: finalApproachedBy || currentUser?.name || finalOwner,
        source: 'contract_auto_add',
        reason: `Auto-added via ${newContract.title}`,
      });
      setHotelDirectoryUpdates((prev) => [addedRecord, ...prev]);
    }

    return { success: true };
  };

  const updateHotel = (hotelId: string, updates: Partial<HotelAccount>) => {
    if (!checkCanEditActiveProperties(currentUser)) return;
    const canChangeStatus = checkCanToggleHotelActiveStatus(currentUser);
    setHotels((prev) =>
      prev.map((h) => {
        if (h.id !== hotelId) return h;
        if (!checkCanEditOrRemoveHotelProperty(currentUser, h)) return h;
        const isMM = currentUser?.role === 'contracting';
        const nextManagedBy = isMM
          ? (h.managedBy || currentUser.name)
          : updates.managedBy !== undefined
          ? updates.managedBy
          : h.managedBy;
        const nextContractStatus =
          canChangeStatus && updates.contractStatus !== undefined
            ? normalizePortfolioHotelStatus(updates.contractStatus)
            : h.manualStatusOverride || normalizeBaseHotelStatus(h.contractStatus);
        return {
          ...h,
          ...updates,
          contractStatus: nextContractStatus,
          manualStatusOverride:
            canChangeStatus && updates.contractStatus !== undefined
              ? nextContractStatus
              : h.manualStatusOverride,
          managedBy: nextManagedBy,
          recommendedMarketManager: isMM
            ? (nextManagedBy || h.recommendedMarketManager)
            : updates.recommendedMarketManager !== undefined
            ? updates.recommendedMarketManager
            : nextManagedBy || h.recommendedMarketManager,
          contacts: updates.contacts || h.contacts,
        };
      })
    );
  };

  const setHotelActiveStatus = (
    hotelId: string,
    status: PortfolioHotelStatus
  ): { success: boolean; error?: string } => {
    if (!checkCanToggleHotelActiveStatus(currentUser)) {
      return {
        success: false,
        error: 'Only Sourcing Supervision and Head of Contracting have authority to update contracted property status.',
      };
    }
    const targetHotel = hotels.find((h) => h.id === hotelId);
    if (!targetHotel) {
      return {
        success: false,
        error: 'The selected hotel was not found in the contracted properties portfolio.',
      };
    }
    const normalizedStatus = normalizePortfolioHotelStatus(status);
    setHotels((prev) =>
      prev.map((h) =>
        h.id === hotelId
          ? { ...h, contractStatus: normalizedStatus, manualStatusOverride: normalizedStatus }
          : h
      )
    );
    return { success: true };
  };

  const removeHotel = (
    hotelId: string,
    reason: string
  ): { success: boolean; error?: string; lostRecord?: LostHotelRecord } => {
    if (!checkCanEditActiveProperties(currentUser)) {
      return {
        success: false,
        error: 'Only Market Managers, Head of Contracting, and Sourcing Supervision can remove contracted properties.',
      };
    }

    const targetHotel = hotels.find((h) => h.id === hotelId);
    if (!targetHotel) {
      return {
        success: false,
        error: 'The selected hotel was not found in the active contracted properties list.',
      };
    }

    if (!checkCanEditOrRemoveHotelProperty(currentUser, targetHotel)) {
      const assignedMgr = targetHotel.managedBy || targetHotel.recommendedMarketManager || 'another Market Manager';
      return {
        success: false,
        error: `You can only edit or remove properties managed by ${currentUser.name}. "${targetHotel.name}" is managed by ${assignedMgr}.`,
      };
    }

    const validation = validateRemovalReason(reason);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error,
      };
    }

    const lostRecord = buildLostHotelRecord(targetHotel, validation.trimmed, {
      name: currentUser.name,
      role: currentUser.role,
    });

    setHotels((prev) => prev.filter((h) => h.id !== hotelId));
    setLostHotels((prev) => [lostRecord, ...prev]);
    const removedUpdate = buildHotelDirectoryUpdateRecord(targetHotel, {
      eventType: 'removed',
      eventAt: lostRecord.removedAt,
      recordedBy: currentUser.name,
      source: 'removal',
      reason: validation.trimmed,
    });
    setHotelDirectoryUpdates((prev) => [removedUpdate, ...prev]);

    return { success: true, lostRecord };
  };

  const restoreLostHotel = (
    lostRecordId: string,
    options?: RestoreLostHotelOptions & { recallNote?: string }
  ): { success: boolean; error?: string; restoredHotel?: HotelAccount } => {
    if (!checkCanRecallLostHotel(currentUser)) {
      return {
        success: false,
        error: 'Unauthorized to recall removed properties.',
      };
    }
    const targetRecord = lostHotels.find((r) => r.id === lostRecordId);
    if (!targetRecord) {
      return {
        success: false,
        error: 'Lost hotel record not found.',
      };
    }
    if (!canRecallLostHotelRecord(currentUser, targetRecord)) {
      return {
        success: false,
        error: 'You can only recall lost properties managed by yourself.',
      };
    }

    const assignedManager =
      currentUser?.role === 'contracting' && currentUser.name
        ? currentUser.name
        : options?.managedBy?.trim() || targetRecord.managedBy;

    const restoredAccount = restoreLostHotelToAccount(targetRecord, {
      ...options,
      managedBy: assignedManager,
    });
    setHotels((prev) => {
      if (prev.some((h) => h.id === restoredAccount.id)) return prev;
      return [restoredAccount, ...prev];
    });
    setLostHotels((prev) => prev.filter((r) => r.id !== lostRecordId));

    const recallReasonText =
      options?.recallNote?.trim() ||
      `Recalled from Lost Hotels Report (${targetRecord.removalReason})`;

    setHotelDirectoryUpdates((prev) => {
      const next = [...prev];
      // Preserve historical removal event if this record came from seed lost hotels without an explicit update row
      const hasRemovalEvent = next.some(
        (u) =>
          u.eventType === 'removed' &&
          u.hotelId === targetRecord.hotelId &&
          u.eventAt.slice(0, 10) === (targetRecord.removedAt || '').slice(0, 10)
      );
      if (!hasRemovalEvent && targetRecord.removedAt) {
        next.unshift(
          buildHotelDirectoryUpdateRecord(
            {
              id: targetRecord.hotelId,
              hotelCode: targetRecord.hotelCode,
              countryCode: targetRecord.countryCode,
              name: targetRecord.hotelName,
              chain: targetRecord.chain,
              starRating: targetRecord.starRating,
              country: targetRecord.country,
              city: targetRecord.city,
              region: targetRecord.region,
              managedBy: targetRecord.managedBy,
              contractStatus: targetRecord.contractStatus,
              contractType: targetRecord.contractType,
              contractStartDate: targetRecord.contractStartDate,
              contractEndDate: targetRecord.contractEndDate,
            },
            {
              eventType: 'removed',
              eventAt: targetRecord.removedAt,
              recordedBy: targetRecord.removedBy,
              source: 'removal',
              reason: targetRecord.removalReason,
              idSuffix: `lost-pres-${targetRecord.id}`,
            }
          )
        );
      }

      const restoredUpdate = buildHotelDirectoryUpdateRecord(restoredAccount, {
        eventType: 'restored',
        recordedBy: currentUser.name,
        source: 'restore',
        reason: recallReasonText,
      });
      return [restoredUpdate, ...next];
    });

    return { success: true, restoredHotel: restoredAccount };
  };

  const canCaptureHotelYearBaseline = () => {
    return (
      currentUser?.role === 'head_of_contracting' ||
      currentUser?.role === 'sourcing_leadership'
    );
  };

  const captureHotelYearBaseline = (
    year: number,
    label?: string
  ): { success: boolean; error?: string; snapshot?: HotelDirectoryYearSnapshot } => {
    if (!canCaptureHotelYearBaseline()) {
      return {
        success: false,
        error: 'Only Head of Contracting or Sourcing Supervision can lock or save a Year-Start Directory Baseline.',
      };
    }
    if (!Number.isFinite(year) || year < 2020 || year > 2100) {
      return {
        success: false,
        error: 'Invalid year specified for directory snapshot.',
      };
    }
    const snapshot = buildHotelYearSnapshot(
      year,
      hotels,
      currentUser?.name || 'Amer Alnajjar',
      {
        label: label?.trim() || `Beginning of ${year} Directory (Jan 1, ${year})`,
        isAutoSeeded: false,
      }
    );
    setHotelYearSnapshots((prev) => {
      const filtered = prev.filter((s) => s.year !== year);
      return [snapshot, ...filtered].sort((a, b) => b.year - a.year);
    });
    return { success: true, snapshot };
  };

  const updateContract = (id: string, updates: Partial<ContractPromotionItem>) => {
    const normalizedUpdates =
      updates.attachment !== undefined
        ? { ...updates, attachment: sanitizeContractAttachmentRecord(updates.attachment) }
        : updates;
    setContracts((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              ...normalizedUpdates,
              difficultyScore:
                normalizedUpdates.difficultyScore !== undefined
                  ? normalizeDifficulty(normalizedUpdates.difficultyScore)
                  : c.difficultyScore,
              lastUpdatedDate: new Date().toISOString().split('T')[0],
            }
          : c
      )
    );
  };

  const assignToSourcing = (
    id: string, 
    dataEntryAgent: string, 
    assignedBy?: string,
    difficultyScore?: number
  ) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const isPromo = c.title === 'Promotion' || c.contractType.includes('promo') || c.contractType === 'stay_pay_offer';
        const finalDiff = normalizeDifficulty(difficultyScore !== undefined ? difficultyScore : (c.difficultyScore || 5));
        const expectedHours = calculateExpectedTurnaroundHours(finalDiff, isPromo);
        const distributor = assignedBy || currentUser?.name || 'Youssef Ahmed';

        return {
          ...c,
          stage: 'sourcing_data_entry',
          sourcingDataEntryAgent: dataEntryAgent,
          assignedToSourcingBy: distributor,
          assignedToSourcingDate: today,
          lastUpdatedDate: today,
          difficultyScore: finalDiff,
          difficultyAssignedBy: distributor,
          difficultyAssignedAt: nowIso,
          expectedTurnaroundHours: expectedHours,
          slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', nowIso),
          breakTimeState: undefined,
          dataEntry: {
            ...c.dataEntry,
            loadedBy: dataEntryAgent,
          },
        };
      })
    );
  };

  const assignToQC = (
    id: string, 
    qcAgent: string, 
    assignedBy?: string,
    difficultyScore?: number
  ) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const isPromo = c.title === 'Promotion' || c.contractType.includes('promo') || c.contractType === 'stay_pay_offer';
        const finalDiff = normalizeDifficulty(difficultyScore !== undefined ? difficultyScore : (c.difficultyScore || 5));
        const expectedHours = calculateExpectedTurnaroundHours(finalDiff, isPromo);
        const distributor = assignedBy || currentUser?.name || 'Youssef Ahmed';

        return {
          ...c,
          stage: 'sourcing_qc',
          sourcingQcAgent: qcAgent,
          assignedToQcBy: distributor,
          assignedToQcDate: today,
          lastUpdatedDate: today,
          difficultyScore: finalDiff,
          difficultyAssignedBy: distributor,
          difficultyAssignedAt: nowIso,
          expectedTurnaroundHours: expectedHours,
          slaTimer: createAwaitingOpenSlaState('sourcing_qc', nowIso),
          breakTimeState: undefined,
          qcAudit: {
            ...c.qcAudit,
            qcAgent,
          },
        };
      })
    );
  };

  const distributeTaskWithFlags = (
    id: string, 
    dataEntryAgent: string, 
    taskFlag?: TaskFlag, 
    staffColorFlag?: StaffColorFlag, 
    assignedBy: string = 'Youssef Ahmed'
  ) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    setContracts((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              stage: 'sourcing_data_entry',
              sourcingDataEntryAgent: dataEntryAgent,
              assignedToSourcingBy: assignedBy,
              taskFlag: taskFlag || c.taskFlag,
              staffColorFlag: staffColorFlag || c.staffColorFlag,
              assignedToSourcingDate: today,
              lastUpdatedDate: today,
              slaTimer: createAwaitingOpenSlaState('sourcing_data_entry', nowIso),
              breakTimeState: undefined,
              dataEntry: {
                ...c.dataEntry,
                loadedBy: dataEntryAgent,
              },
            }
          : c
      )
    );
  };

  // Sourcing Supervision Return Approval & MM Feedback Reassignment Protocol
  const requestTicketReturnFromDEorQC = (
    contractId: string, 
    missingPoints: string[], 
    inquiryNotes: string, 
    sentBy: string
  ) => {
    const target = contracts.find((c) => c.id === contractId);
    if (!target) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const newInquiry: MissingPointInquiry = {
      id: `inq-${Date.now()}`,
      missingPoints,
      inquiryNotes,
      sentBy,
      sentAt: nowIso,
      marketManagerName: target.contractingOwner,
      marketManagerEmail: `${target.contractingOwner.toLowerCase().replace(/\s+/g, '.')}@nowworld.com`,
      // Returned tickets due to missing points MUST enter Supervision Pool for approval BEFORE alerting MM
      status: 'pending_supervision_approval',
    };

    setContracts((prev) =>
      prev.map((c) =>
        c.id === contractId
          ? {
              ...c,
              taskFlag: DEFAULT_TASK_FLAGS[5], // Missing Point Inquired (Red flag)
              inquiries: [newInquiry, ...(c.inquiries || [])],
              lastUpdatedDate: nowIso.split('T')[0],
              slaTimer: pauseTicketSlaTimer(c, nowMs, 'return_to_mm'),
              breakTimeState: c.breakTimeState
                ? { ...c.breakTimeState, isPaused: false, lastPausedAt: undefined }
                : undefined,
              qcAudit: {
                ...c.qcAudit,
                qcStatus: 'pending',
                qcFeedbackNotes: `Return requested by ${sentBy} (Awaiting Supervision Approval): ${missingPoints.join('; ')}`,
                missingChecklistPoints: missingPoints,
              },
            }
          : c
      )
    );
  };

  const supervisionApproveTicketReturn = (
    contractId: string, 
    inquiryId: string, 
    supervisorName: string, 
    remarks?: string
  ) => {
    const verifiedSupervisor = resolveReturnDecisionSupervisor(supervisorName, currentUser?.name);

    const nowIso = new Date().toISOString();
    const targetContract = contracts.find((c) => c.id === contractId);
    const targetInquiry = targetContract?.inquiries?.find((inq) => inq.id === inquiryId);

    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedInquiries = (c.inquiries || []).map((inq) =>
          inq.id === inquiryId
            ? {
                ...inq,
                status: 'pending_mm_response' as const,
                supervisionApprovedBy: verifiedSupervisor,
                supervisionApprovedAt: nowIso,
                supervisionRemarks: remarks || `Approved by Sourcing Supervision (${verifiedSupervisor}) for Market Manager clarification.`,
              }
            : inq
        );
        return {
          ...c,
          stage: c.stage === 'missing_points' ? 'sourcing_qc' : c.stage,
          taskFlag: DEFAULT_TASK_FLAGS[5], // Missing Point Inquired (Red flag)
          inquiries: updatedInquiries,
          lastUpdatedDate: nowIso.split('T')[0],
          slaTimer: cancelTicketSlaTimer(c, nowIso),
          breakTimeState: undefined,
          qcAudit: {
            ...c.qcAudit,
            qcStatus: 'returned_to_market_manager',
            qcFeedbackNotes: remarks || `Return to Market Manager ${c.contractingOwner} approved by Sourcing Supervision (${verifiedSupervisor}).`,
            returnedToMarketManagerAt: nowIso,
            returnedToMarketManagerName: c.contractingOwner,
          },
        };
      })
    );

    // Trigger Market Manager alert ONLY AFTER Sourcing Supervision approves the ticket return
    setDismissedMMAlertSignatureState(null);
    try {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}dismissed_mm_alert_sig`);
    } catch {
      // ignore storage errors
    }

    if (targetContract && typeof window !== 'undefined') {
      const mmMember = teamMembers.find(
        (m) => m.name.toLowerCase() === targetContract.contractingOwner.toLowerCase()
      );
      const summaryPoints = targetInquiry?.missingPoints?.join('; ') || 'Missing Contract Conditions';
      const newNote: QuickNoteItem = {
        id: `alert-${targetContract.id}-${Date.now()}`,
        title: `⚡ [${targetContract.hotelName}] Returned to MM (Supervision Approved)`,
        content: `Sourcing Supervision (${verifiedSupervisor}) approved returning "${targetContract.hotelName}" to Market Manager ${targetContract.contractingOwner}. Missing Points: ${summaryPoints}. ${remarks || targetInquiry?.inquiryNotes || ''}`.trim(),
        category: 'contract_issue',
        priority: 'urgent',
        authorName: verifiedSupervisor,
        authorRole: 'Sourcing Supervision',
        authorId: currentUser?.id || 'sourcing-lead-1',
        assignedStaffId: mmMember ? mmMember.id : 'mm-1',
        assignedStaffName: targetContract.contractingOwner,
        hotelName: targetContract.hotelName,
        isPrivateToStaff: false,
        createdAt: nowIso,
        isCompleted: false,
        isPinned: true,
      };
      try {
        const raw = localStorage.getItem('now_crm_quick_notes_v3_staff_custom');
        const existing: QuickNoteItem[] = raw ? JSON.parse(raw) : [];
        localStorage.setItem('now_crm_quick_notes_v3_staff_custom', JSON.stringify([newNote, ...existing]));
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent('now_contract_status_alert', { detail: newNote }));
      window.dispatchEvent(
        new CustomEvent('now_mm_return_approved_alert', {
          detail: {
            contractId,
            inquiryId,
            marketManagerName: targetContract.contractingOwner,
            supervisorName: verifiedSupervisor,
            hotelName: targetContract.hotelName,
          },
        })
      );
    }
  };

  const supervisionRejectTicketReturn = (
    contractId: string, 
    inquiryId: string, 
    supervisorName: string, 
    remarks: string
  ) => {
    const verifiedSupervisor = resolveReturnDecisionSupervisor(supervisorName, currentUser?.name);
    const cleanedRemarks = remarks?.trim() || 'Return rejected by supervision. Continue loading.';
    const nowIso = new Date().toISOString();
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedInquiries = (c.inquiries || []).map((inq) =>
          inq.id === inquiryId
            ? {
                ...inq,
                status: 'supervision_rejected' as const,
                supervisionRejectedBy: verifiedSupervisor,
                supervisionRejectedAt: nowIso,
                supervisionRejectionRemarks: cleanedRemarks,
              }
            : inq
        );
        return {
          ...c,
          inquiries: updatedInquiries,
          lastUpdatedDate: nowIso.split('T')[0],
          slaTimer: prepareTicketSlaAwaitingReopen(c, nowIso),
          breakTimeState: undefined,
          qcAudit: {
            ...c.qcAudit,
            qcStatus: c.qcAudit.qcStatus === 'returned_to_market_manager' ? 'pending' : c.qcAudit.qcStatus,
            qcFeedbackNotes: `Return rejected by Sourcing Supervision (${verifiedSupervisor}): ${cleanedRemarks}`,
          },
        };
      })
    );
  };

  const submitMarketManagerFeedback = (
    contractId: string, 
    inquiryId: string, 
    feedbackNotes: string
  ) => {
    const nowIso = new Date().toISOString();
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedInquiries = (c.inquiries || []).map((inq) =>
          inq.id === inquiryId
            ? {
                ...inq,
                status: 'pending_supervision_reassign' as const,
                mmResponseNotes: feedbackNotes,
                mmRespondedAt: nowIso,
              }
            : inq
        );
        return {
          ...c,
          inquiries: updatedInquiries,
          lastUpdatedDate: nowIso.split('T')[0],
        };
      })
    );
  };

  const supervisionReassignReturnedTicket = (
    contractId: string, 
    inquiryId: string, 
    targetAgent: string, 
    targetStage: 'sourcing_data_entry' | 'sourcing_qc', 
    supervisorName: string, 
    notes?: string
  ) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];

    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedInquiries = (c.inquiries || []).map((inq) =>
          inq.id === inquiryId
            ? {
                ...inq,
                status: 'resolved' as const,
                resolvedAt: nowIso,
                supervisionReassignedBy: supervisorName,
                supervisionReassignedAt: nowIso,
                reassignedToAgent: targetAgent,
                reassignmentTargetStage: targetStage,
                reassignmentNotes: notes || `Reassigned by ${supervisorName} to ${targetAgent} following MM feedback.`,
              }
            : inq
        );

        const isDE = targetStage === 'sourcing_data_entry';

        return {
          ...c,
          stage: targetStage,
          sourcingDataEntryAgent: isDE ? targetAgent : c.sourcingDataEntryAgent,
          sourcingQcAgent: !isDE ? targetAgent : c.sourcingQcAgent,
          inquiries: updatedInquiries,
          lastUpdatedDate: today,
          slaTimer: createAwaitingOpenSlaState(targetStage, nowIso),
          breakTimeState: undefined,
          dataEntry: isDE ? { ...c.dataEntry, loadedBy: targetAgent } : c.dataEntry,
          qcAudit: !isDE ? { ...c.qcAudit, qcAgent: targetAgent, qcStatus: 'pending' } : c.qcAudit,
        };
      })
    );
  };

  const sendMissingPointInquiry = (
    contractId: string, 
    missingPoints: string[], 
    inquiryNotes: string, 
    sentBy: string
  ) => {
    requestTicketReturnFromDEorQC(contractId, missingPoints, inquiryNotes, sentBy);
  };

  const resolveMissingPointInquiry = (
    contractId: string, 
    inquiryId: string, 
    mmResponseNotes: string
  ) => {
    submitMarketManagerFeedback(contractId, inquiryId, mmResponseNotes);
  };

  const getContractsExpiringThisMonth = (marketManagerName?: string) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    return contracts.filter((c) => {
      if (marketManagerName && c.contractingOwner !== marketManagerName) return false;
      if (!c.validTo) return false;
      const expiry = new Date(c.validTo);
      if (isNaN(expiry.getTime())) return false;
      // Expires within current calendar month or within 30 days
      return (
        (expiry.getFullYear() === currentYear && expiry.getMonth() === currentMonth) ||
        (expiry.getTime() >= now.getTime() && expiry.getTime() - now.getTime() <= 30 * 24 * 3600 * 1000)
      );
    });
  };

  const getExpiringRenewalNotices = (
    marketManagerName?: string,
    windowDays: ExpiryWindowDays = 30
  ) => {
    return buildExpiringRenewalNotices(contracts, hotels, {
      marketManagerName,
      windowDays,
    });
  };

  const updateDataEntryChecklist = (
    id: string,
    checklistUpdates: Partial<DataEntryChecklist>,
    submitToQc: boolean = false,
    agentName?: string
  ) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const today = nowIso.split('T')[0];

    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;

        const updatedChecklist: DataEntryChecklist = {
          ...c.dataEntry,
          ...checklistUpdates,
          loadedBy: agentName || c.dataEntry.loadedBy || c.sourcingDataEntryAgent || 'Ezz Ayman',
          loadedAt: submitToQc ? nowIso : c.dataEntry.loadedAt,
        };

        const willAdvance = submitToQc;
        let nextSlaTimer = c.slaTimer;

        if (willAdvance) {
          nextSlaTimer = completeTicketSlaTimer(c, nowMs);
        } else if (
          c.slaTimer?.status === 'awaiting_open' &&
          isAssignedSpecialistForContract(c, currentUser)
        ) {
          nextSlaTimer = startTicketSlaTimer(c, currentUser.name, nowIso);
        }

        return {
          ...c,
          dataEntry: updatedChecklist,
          stage: willAdvance ? 'assigned_to_qc' : c.stage,
          slaTimer: nextSlaTimer,
          dataEntryCompletedDate: willAdvance ? today : c.dataEntryCompletedDate,
          lastUpdatedDate: today,
        };
      })
    );
  };

  const auditAndReviewQC = (
    id: string,
    auditUpdates: Partial<QualityControlAudit>,
    action: 'approve_live' | 'request_revision' | 'return_to_market_manager',
    qcAgentName: string,
    notes?: string,
    missingPoints?: string[]
  ) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];

    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;

        if (action === 'approve_live') {
          const completedTimer = completeTicketSlaTimer(c, Date.now());
          const elapsedHrs =
            completedTimer.accumulatedSeconds > 0
              ? Math.max(0.1, Math.round((completedTimer.accumulatedSeconds / 3600) * 10) / 10)
              : c.actualTurnaroundHours;

          return {
            ...c,
            stage: 'live_on_platform',
            setLiveDate: today,
            lastUpdatedDate: today,
            actualTurnaroundHours: elapsedHrs,
            slaTimer: completedTimer,
            backOfficeCode: c.backOfficeCode || `NOW-LIVE-${Math.floor(1000 + Math.random() * 9000)}`,
            qcAudit: {
              ...c.qcAudit,
              ...auditUpdates,
              qcAgent: qcAgentName,
              qcAuditedAt: nowIso,
              qcStatus: 'passed',
              qcFeedbackNotes: notes || 'All checks passed. Live bookable on platform.',
            },
          };
        } else if (action === 'return_to_market_manager') {
          const nowMs = Date.now();
          const points = missingPoints && missingPoints.length > 0 ? missingPoints : ['Checklist condition verification'];
          const feedback = notes || `Return requested by QC Auditor ${qcAgentName} due to missing points: ${points.join(', ')}`;

          const newInquiry: MissingPointInquiry = {
            id: `inq-${nowMs}`,
            missingPoints: points,
            inquiryNotes: feedback,
            sentBy: `${qcAgentName} (Quality Control Specialist)`,
            sentAt: nowIso,
            marketManagerName: c.contractingOwner,
            marketManagerEmail: `${c.contractingOwner.toLowerCase().replace(/\s+/g, '.')}@nowworld.com`,
            // Always route returned tickets through Supervision Pool for approval BEFORE alerting MM
            status: 'pending_supervision_approval',
          };

          return {
            ...c,
            taskFlag: DEFAULT_TASK_FLAGS[5], // Missing Point Inquired (Red Flag)
            inquiries: [newInquiry, ...(c.inquiries || [])],
            lastUpdatedDate: today,
            slaTimer: pauseTicketSlaTimer(c, nowMs, 'return_to_mm'),
            breakTimeState: c.breakTimeState
              ? { ...c.breakTimeState, isPaused: false, lastPausedAt: undefined }
              : undefined,
            qcAudit: {
              ...c.qcAudit,
              ...auditUpdates,
              qcAgent: qcAgentName,
              qcAuditedAt: nowIso,
              qcStatus: 'pending',
              qcFeedbackNotes: feedback,
              missingChecklistPoints: points,
            },
          };
        } else {
          return {
            ...c,
            stage: 'revision_needed',
            lastUpdatedDate: today,
            slaTimer: createAwaitingOpenSlaState('revision_needed', nowIso),
            breakTimeState: undefined,
            qcAudit: {
              ...c.qcAudit,
              ...auditUpdates,
              qcAgent: qcAgentName,
              qcAuditedAt: nowIso,
              qcStatus: 'rejected_for_revisions',
              qcFeedbackNotes: notes || 'Revision required by Data Entry loading team before going live.',
            },
          };
        }
      })
    );

    if (action === 'approve_live') {
      const nextContracts = contracts.map((c) =>
        c.id === id ? { ...c, stage: 'live_on_platform' as const } : c
      );
      const liveTarget = contracts.find((c) => c.id === id);
      if (liveTarget) {
        setHotels((prev) =>
          prev.map((h) => {
            const matches =
              (liveTarget.hotelId && h.id === liveTarget.hotelId) ||
              h.name.trim().toLowerCase() === (liveTarget.hotelName || '').trim().toLowerCase();
            if (!matches) return h;
            if (hasOpenSourcingTicket(h, nextContracts)) return h;
            if (h.contractStatus === 'Inactive' || h.manualStatusOverride === 'Inactive') return h;
            return {
              ...h,
              contractStatus: 'Active',
              manualStatusOverride: undefined,
            };
          })
        );
      }
    }
  };

  const updateEmailTaskStatus = (
    id: string, 
    status: ContractingEmailTask['status'], 
    agentName?: string
  ) => {
    const nowIso = new Date().toISOString();
    setEmailTasks((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              status,
              handledByAgent: agentName || s.handledByAgent,
              completedAt: status === 'completed' ? nowIso : s.completedAt,
            }
          : s
      )
    );
  };

  const addEmailTask = (task: Omit<ContractingEmailTask, 'id' | 'receivedAt'>) => {
    const newTask: ContractingEmailTask = {
      ...task,
      id: `cet-${Date.now()}`,
      receivedAt: new Date().toISOString(),
    };
    setEmailTasks((prev) => [newTask, ...prev]);
  };

  const stopSells: StopSellNotice[] = emailTasks.map((t) => ({
    id: t.id,
    hotelId: t.hotelId,
    hotelName: t.hotelName,
    destination: t.destination,
    roomTypesAffected: ['All Contracted Inventory'],
    dateRangeStart: new Date().toISOString().split('T')[0],
    dateRangeEnd: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    reason: 'fully_booked',
    priority: t.priority,
    status: t.status === 'completed' ? 'executed_in_extranet' : t.status,
    receivedAt: t.receivedAt,
    executedAt: t.completedAt,
    handledByAgent: t.handledByAgent,
    slaDeadlineMinutes: t.slaDeadlineMinutes,
    inboundEmailSnippet: t.subjectOrSnippet,
  }));

  const addStopSellNotice = (notice: Omit<StopSellNotice, 'id' | 'receivedAt'>) => {
    addEmailTask({
      hotelId: notice.hotelId,
      hotelName: notice.hotelName,
      destination: notice.destination,
      actionType: 'stop_sell',
      channel: 'email',
      subjectOrSnippet: notice.rawEmailSubject || notice.inboundEmailSnippet || 'Stop Sell Notice',
      details: notice.rawEmailSnippet || `Stop sell: ${notice.roomTypesAffected.join(', ')} (${notice.dateRangeStart} to ${notice.dateRangeEnd})`,
      status: 'received',
      priority: notice.priority,
      handledByAgent: notice.handledByAgent,
      slaDeadlineMinutes: notice.slaDeadlineMinutes,
    });
  };

  const rotateStopSellDuty = (
    newAgentId: string,
    shiftName?: string,
    startTime?: string,
    endTime?: string
  ) => {
    if (!checkCanControlOnMailDuty(currentUser)) return;
    const agent = teamMembers.find((m) => m.id === newAgentId);
    if (!agent) return;

    const shiftWindow = agent.dutyShift || '08:30 - 17:30';
    const fallbackWindow = getDefaultHourlyWindowForShift(shiftWindow);
    const chosenStart = startTime || fallbackWindow.startTime;
    const chosenEnd = endTime || fallbackWindow.endTime;

    const validation = validateOnMailHourlySlot(shiftWindow, chosenStart, chosenEnd);
    if (!validation.valid) return;

    const existingSlots = roster.hourlyAssignments || [];
    const updatedSlots = upsertHourlyOnMailAssignment(existingSlots, {
      agentId: agent.id,
      agentName: agent.name,
      agentRole: agent.role,
      shiftWindow,
      startTime: chosenStart,
      endTime: chosenEnd,
      assignedBy: currentUser.name,
    });

    const activeIds = new Set(updatedSlots.map((slot) => slot.agentId));

    setRoster((prev) => ({
      ...prev,
      backupAgentId: prev.currentOnDutyAgentId,
      currentOnDutyAgentId: newAgentId,
      shiftStart: chosenStart,
      shiftEnd: chosenEnd,
      activeTimeSlot: `${chosenStart} - ${chosenEnd}`,
      shiftName: shiftName || `${agent.name} On Mail Duty (${chosenStart} - ${chosenEnd})`,
      lastRotatedAt: new Date().toISOString(),
      hourlyAssignments: updatedSlots,
    }));

    setTeamMembers((prev) =>
      prev.map((m) => ({
        ...m,
        isCurrentStopSellDuty: activeIds.has(m.id),
      }))
    );
  };

  const removeOnMailAssignment = (assignmentId: string) => {
    if (!checkCanControlOnMailDuty(currentUser)) return;
    const remainingSlots = (roster.hourlyAssignments || []).filter(
      (slot) => slot.id !== assignmentId
    );
    const activeIds = new Set(remainingSlots.map((slot) => slot.agentId));
    const nextPrimary = remainingSlots[0];

    setRoster((prev) => ({
      ...prev,
      currentOnDutyAgentId: nextPrimary ? nextPrimary.agentId : '',
      shiftStart: nextPrimary ? nextPrimary.startTime : '',
      shiftEnd: nextPrimary ? nextPrimary.endTime : '',
      activeTimeSlot: nextPrimary ? `${nextPrimary.startTime} - ${nextPrimary.endTime}` : '',
      shiftName: nextPrimary
        ? `${nextPrimary.agentName} On Mail Duty (${nextPrimary.startTime} - ${nextPrimary.endTime})`
        : 'Unassigned On Mail Duty',
      lastRotatedAt: new Date().toISOString(),
      hourlyAssignments: remainingSlots,
    }));

    setTeamMembers((prev) =>
      prev.map((m) => ({
        ...m,
        isCurrentStopSellDuty: activeIds.has(m.id),
      }))
    );
  };

  const updateStaffLeave = (
    memberId: string, 
    status: any, 
    start?: string, 
    end?: string,
    leavePeriod?: string,
    reason?: string
  ) => {
    if (!canEditShiftOrLeaveStatus(currentUser)) return;
    setTeamMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { 
              ...m, 
              leaveStatus: status, 
              leaveStartDate: start, 
              leaveEndDate: end, 
              leavePeriod: leavePeriod || m.leavePeriod,
              leaveReason: reason || m.leaveReason 
            }
          : m
      )
    );

    setStaffShifts((prev) =>
      prev.map((s) =>
        s.memberId === memberId
          ? { ...s, leaveStatus: status, leaveStartDate: start, leaveEndDate: end }
          : s
      )
    );
  };

  const updateStaffWeeklySchedule = (memberId: string, weeklySchedule: Record<string, string>) => {
    if (!canEditShiftOrLeaveStatus(currentUser)) return;
    setTeamMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, weeklySchedule }
          : m
      )
    );
  };

  const updateStaffShiftSchedule = (memberId: string, shiftStartTime: string, shiftName: string) => {
    if (!canEditShiftOrLeaveStatus(currentUser)) return;
    setTeamMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, shiftStartTime, dutyShift: shiftName }
          : m
      )
    );

    setStaffShifts((prev) =>
      prev.map((s) =>
        s.memberId === memberId
          ? { ...s, shiftStartTime, shiftName }
          : s
      )
    );
  };

  const assignGroupShifts = (
    memberIds: string[], 
    shiftStartTime: string, 
    shiftName: string, 
    weeklySchedule?: Record<string, string>
  ) => {
    if (!canEditShiftOrLeaveStatus(currentUser)) {
      return { success: false, count: 0 };
    }
    setTeamMembers((prev) =>
      prev.map((m) =>
        memberIds.includes(m.id)
          ? { 
              ...m, 
              shiftStartTime, 
              dutyShift: shiftName,
              ...(weeklySchedule ? { weeklySchedule: { ...m.weeklySchedule, ...weeklySchedule } } : {})
            }
          : m
      )
    );

    setStaffShifts((prev) =>
      prev.map((s) =>
        memberIds.includes(s.memberId)
          ? { ...s, shiftStartTime, shiftName }
          : s
      )
    );

    return { success: true, count: memberIds.length };
  };

  const updateStaffMonthlyDateShifts = (
    memberIds: string[],
    isoDates: string[],
    shiftCode: ShiftDayCode | null
  ) => {
    if (!canEditShiftOrLeaveStatus(currentUser) || memberIds.length === 0 || isoDates.length === 0) {
      return { success: false, count: 0 };
    }
    setMonthlyShiftOverrides((prev) => {
      const next: MonthlyShiftOverrides = { ...prev };
      for (const memberId of memberIds) {
        const existing = { ...(next[memberId] || {}) };
        for (const iso of isoDates) {
          if (shiftCode === null) {
            delete existing[iso];
          } else {
            existing[iso] = shiftCode;
          }
        }
        if (Object.keys(existing).length === 0) {
          delete next[memberId];
        } else {
          next[memberId] = existing;
        }
      }
      return next;
    });
    return { success: true, count: memberIds.length };
  };

  const applyMonthlyShiftPlan = (
    memberIds: string[],
    monthLabel: string,
    pattern: MonthlyPlanPattern,
    targetWeeks: number[] = [1, 2, 3, 4, 5]
  ) => {
    if (!canEditShiftOrLeaveStatus(currentUser) || memberIds.length === 0) {
      return { success: false, count: 0 };
    }

    const plan = buildMonthlyShiftPlanDateMap(monthLabel, pattern, targetWeeks);
    const weeklyFallback = {
      sunday: plan.defaultShiftName,
      monday: plan.defaultShiftName,
      tuesday: plan.defaultShiftName,
      wednesday: plan.defaultShiftName,
      thursday: plan.defaultShiftName,
      friday: 'Weekend Off',
      saturday: 'Weekend Off',
    };

    setTeamMembers((prev) =>
      prev.map((m) =>
        memberIds.includes(m.id)
          ? {
              ...m,
              shiftStartTime: plan.defaultShiftStart,
              dutyShift: plan.defaultShiftName,
              weeklySchedule: { ...m.weeklySchedule, ...weeklyFallback },
            }
          : m
      )
    );

    setStaffShifts((prev) =>
      prev.map((s) =>
        memberIds.includes(s.memberId)
          ? { ...s, shiftStartTime: plan.defaultShiftStart, shiftName: plan.defaultShiftName }
          : s
      )
    );

    setMonthlyShiftOverrides((prev) => {
      const next: MonthlyShiftOverrides = { ...prev };
      for (const memberId of memberIds) {
        next[memberId] = {
          ...(next[memberId] || {}),
          ...plan.dateShifts,
        };
      }
      return next;
    });

    return { success: true, count: memberIds.length };
  };

  const addHotel = (hotel: Omit<HotelAccount, 'id' | 'activeContractsCount'>) => {
    if (!checkCanEditActiveProperties(currentUser)) {
      return { success: false, error: 'Only Head of Contracting, Market Managers, and Sourcing Supervision can edit active contracted properties.' };
    }
    const isMM = currentUser?.role === 'contracting';
    const scopedManagedBy = isMM ? currentUser.name : hotel.managedBy;
    const canSetStatus = checkCanToggleHotelActiveStatus(currentUser);
    const initialStatus = canSetStatus
      ? normalizePortfolioHotelStatus(hotel.contractStatus)
      : 'Active';
    const manualStatusOverride: PortfolioHotelStatus | undefined =
      canSetStatus && initialStatus === 'Under Loading' ? 'Under Loading' : undefined;
    const scopedHotel = {
      ...hotel,
      contractStatus: initialStatus,
      manualStatusOverride,
      managedBy: scopedManagedBy,
      recommendedMarketManager: isMM ? currentUser.name : hotel.recommendedMarketManager || scopedManagedBy,
    };

    const check = canLoadHotelIntoProperties(scopedHotel, hotels);
    if (!check.canLoad) {
      return { success: false, error: check.reason };
    }

    const nowIso = new Date().toISOString();
    const newHotel: HotelAccount = {
      ...scopedHotel,
      id: `hotel-${Date.now()}`,
      activeContractsCount: 0,
      sourceCatalog: hotel.sourceCatalog || 'manual_entry',
      addedAt: nowIso,
      addedBy: currentUser?.name || scopedManagedBy || 'System',
    };
    setHotels((prev) => [...prev, newHotel]);
    const addedRecord = buildHotelDirectoryUpdateRecord(newHotel, {
      eventType: 'added',
      eventAt: nowIso,
      recordedBy: currentUser?.name || scopedManagedBy || 'System',
      source: 'manual_add',
      reason: hotel.contractType ? `${hotel.contractType} Property Addition` : 'Manual Property Addition',
    });
    setHotelDirectoryUpdates((prev) => [addedRecord, ...prev]);
    return { success: true };
  };

  const flagHotelToAvoid = (
    hotelId: string, 
    reason: string, 
    category: AvoidanceCategory, 
    severity: AvoidanceSeverity = 'prohibited', 
    notes?: string
  ) => {
    const today = new Date().toISOString().split('T')[0];

    const target = hotels.find((h) => h.id === hotelId);
    if (!target) return;

    const avoidedEntry: HotelAccount = {
      ...target,
      isAvoided: true,
      avoidanceReason: reason,
      avoidanceCategory: category,
      avoidanceSeverity: severity,
      avoidanceFlaggedDate: today,
      avoidanceNotes: notes || '',
    };

    setAvoidedHotels((prev) => {
      const filtered = prev.filter((h) => h.id !== target.id && h.name.toLowerCase() !== target.name.toLowerCase());
      return [avoidedEntry, ...filtered];
    });

    // Also update active hotels list if present
    setHotels((prev) =>
      prev.map((h) =>
        h.id === hotelId
          ? {
              ...h,
              isAvoided: true,
              avoidanceReason: reason,
              avoidanceCategory: category,
              avoidanceSeverity: severity,
              avoidanceFlaggedDate: today,
              avoidanceNotes: notes,
            }
          : h
      )
    );
  };

  const unflagHotelAvoidance = (hotelId: string) => {
    setAvoidedHotels((prev) => prev.filter((h) => h.id !== hotelId));

    setHotels((prev) =>
      prev.map((h) =>
        h.id === hotelId
          ? {
              ...h,
              isAvoided: false,
              avoidanceReason: undefined,
              avoidanceCategory: undefined,
              avoidanceSeverity: undefined,
              avoidanceFlaggedDate: undefined,
              avoidanceNotes: undefined,
            }
          : h
      )
    );
  };

  const addNewAvoidedHotel = (
    hotel: Omit<HotelAccount, 'id' | 'activeContractsCount' | 'isAvoided'> & { 
      avoidanceReason: string; 
      avoidanceCategory: AvoidanceCategory; 
      avoidanceSeverity?: AvoidanceSeverity; 
      avoidanceNotes?: string 
    }
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const newAvoided: HotelAccount = {
      ...hotel,
      id: `avoid-custom-${Date.now()}`,
      activeContractsCount: 0,
      isAvoided: true,
      avoidanceSeverity: hotel.avoidanceSeverity || 'prohibited',
      avoidanceFlaggedDate: today,
    };

    setAvoidedHotels((prev) => [newAvoided, ...prev]);
    return { success: true };
  };

  const resetToDemoData = () => {
    const resetIso = new Date().toISOString();
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    isHydratingFromVaultRef.current = true;
    vaultRevisionRef.current = 0;
    vaultResetAtRef.current = resetIso;
    pendingVaultSnapshotRef.current = null;

    const seeded2026 = buildInitial2026DirectorySeed(SEED_HOTELS, SEED_LOST_HOTELS);

    setContracts(SEED_CONTRACTS);
    setHotels(SEED_HOTELS);
    setLostHotels(SEED_LOST_HOTELS);
    setHotelDirectoryUpdates(seeded2026.seededUpdates);
    setHotelYearSnapshots([seeded2026.baseline2026]);
    setAvoidedHotels(RESTRICTED_HOTELS_TO_AVOID);
    setEmailTasks(SEED_CONTRACTING_EMAIL_TASKS);
    setStaffShifts(INITIAL_STAFF_SHIFTS);
    setTeamMembers(SEED_TEAM_MEMBERS);
    setRoster(INITIAL_ROSTER);
    setPenalties(SEED_STAFF_PENALTIES);
    setShiftingReports(SEED_SHIFTING_REPORTS);
    setBookingIssueReports(SEED_BOOKING_ISSUES);
    setQcMistakeAlarms(SEED_QC_MISTAKE_ALARMS);
    setAttendanceRecords(SEED_ATTENDANCE_RECORDS);
    setShiftSwapRequests(SEED_SHIFT_SWAP_REQUESTS);
    setLeaveRequests(SEED_LEAVE_REQUESTS);
    setMonthlyShiftOverrides({});
    setCustomTrackerRows([]);
    setIsWeekendOrHoliday(false);
    setSelectedContractId(null);
    setSearchQuery('');
    setShowMMReturnAlertModal(false);
    setDismissedMMAlertSignatureState(null);
    setLocalVaultRevision(0);
    setLocalVaultLastSavedAt(resetIso);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}contracts`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}hotels`);
    localStorage.removeItem(HOTELS_STORAGE_KEY);
    localStorage.removeItem(HOTELS_VERSION_KEY);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}lost_hotels`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}hotel_directory_updates`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}hotel_year_snapshots`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}global_catalog`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}avoided_hotels`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}email_tasks`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}staff_shifts`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}team`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}roster`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}penalties`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}shifting_reports`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}booking_issues`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}qc_mistake_alarms`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}attendance_records`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}shift_swap_requests`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}leave_requests`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}monthly_shift_overrides`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}custom_tracker_rows`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}is_weekend_holiday`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}dismissed_mm_alert_sig`);
    clearLocalVaultMeta();
    void clearIndexedDbVault();

    const cleanResetSnapshot: LocalVaultSnapshot = {
      schemaVersion: 1,
      revision: 0,
      updatedAt: resetIso,
      resetAt: resetIso,
      contracts: SEED_CONTRACTS,
      hotels: SEED_HOTELS,
      lostHotels: SEED_LOST_HOTELS,
      hotelDirectoryUpdates: seeded2026.seededUpdates,
      hotelYearSnapshots: [seeded2026.baseline2026],
      avoidedHotels: RESTRICTED_HOTELS_TO_AVOID,
      emailTasks: SEED_CONTRACTING_EMAIL_TASKS,
      staffShifts: INITIAL_STAFF_SHIFTS,
      teamMembers: SEED_TEAM_MEMBERS,
      roster: INITIAL_ROSTER,
      penalties: SEED_STAFF_PENALTIES,
      shiftingReports: SEED_SHIFTING_REPORTS,
      bookingIssueReports: SEED_BOOKING_ISSUES,
      qcMistakeAlarms: SEED_QC_MISTAKE_ALARMS,
      isWeekendOrHoliday: false,
      attendanceRecords: SEED_ATTENDANCE_RECORDS,
      shiftSwapRequests: SEED_SHIFT_SWAP_REQUESTS,
      leaveRequests: SEED_LEAVE_REQUESTS,
      monthlyShiftOverrides: {},
      customTrackerRows: [],
      dismissedMonthlyExpiryMonth: null,
      dismissedMMAlertSignature: null,
    };

    void fetch('/api/local-vault/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: cleanResetSnapshot }),
    });

    window.setTimeout(() => {
      isHydratingFromVaultRef.current = false;
    }, 100);
  };

  return (
    <CRMContext.Provider
      value={{
        contracts,
        contractingTrackerRows,
        addContractingTrackerRow,
        hotels,
        lostHotels,
        hotelDirectoryUpdates,
        hotelYearSnapshots,
        avoidedHotels,
        emailTasks,
        stopSells,
        staffShifts,
        teamMembers,
        roster,
        penalties,
        shiftingReports,
        bookingIssueReports,
        qcMistakeAlarms,
        isWeekendOrHoliday,
        setIsWeekendOrHoliday,
        attendanceRecords,
        shiftSwapRequests,
        leaderboardTimeframe,
        setLeaderboardTimeframe,
        activeRoleFilter,
        setActiveRoleFilter,
        selectedContractId,
        setSelectedContractId,
        searchQuery,
        setSearchQuery,
        currentUser,
        loginAsStaff,
        logoutStaff,
        addContract,
        updateContract,
        assignToSourcing,
        assignToQC,
        addStaffPenalty,
        removeStaffPenalty,
        addShiftingReport,
        addBookingIssueReport,
        flagQcMistakeAlarm,
        resolveQcMistakeAlarm,
        recordAttendanceLogin,
        recordAttendanceLogout,
        changeStaffPassword,
        requestShiftSwap,
        respondToShiftSwapAsColleague,
        respondToShiftSwapAsSupervisor,
        canAccessSupervisionPool,
        canAccessMinusPoints,
        canCreateContract,
        canAccessShifting,
        canAccessBookingIssues,
        canAccessLiveContracts,
        canChangePassword,
        canAccessAnalytics,
        canAccessMMTracker,
        canAccessHotels,
        canEditShiftOrLeave,
        canEditActiveProperties,
        canManageHotelProperty,
        canToggleHotelStatus,
        canControlOnMailDuty,
        canAccessLocalVault: () => checkCanAccessLocalVault(currentUser),
        distributeTaskWithFlags,
        openSourcingTicket,
        toggleTicketBreakPause,
        sendMissingPointInquiry,
        resolveMissingPointInquiry,
        requestTicketReturnFromDEorQC,
        supervisionApproveTicketReturn,
        supervisionRejectTicketReturn,
        submitMarketManagerFeedback,
        supervisionReassignReturnedTicket,
        showMonthlyExpiryModal,
        setShowMonthlyExpiryModal,
        dismissedMonthlyExpiryMonth,
        setDismissedMonthlyExpiryMonth,
        getContractsExpiringThisMonth,
        getExpiringRenewalNotices,
        showMMReturnAlertModal,
        setShowMMReturnAlertModal,
        dismissMMReturnAlert,
        updateDataEntryChecklist,
        auditAndReviewQC,
        updateEmailTaskStatus,
        addEmailTask,
        addStopSellNotice,
        rotateStopSellDuty,
        removeOnMailAssignment,
        updateStaffLeave,
        updateStaffShiftSchedule,
        assignGroupShifts,
        updateStaffWeeklySchedule,
        monthlyShiftOverrides,
        updateStaffMonthlyDateShifts,
        applyMonthlyShiftPlan,
        addHotel,
        updateHotel,
        setHotelActiveStatus,
        removeHotel,
        restoreLostHotel,
        captureHotelYearBaseline,
        canCaptureHotelYearBaseline,
        leaveRequests,
        submitLeaveRequest,
        approveLeaveRequest,
        rejectLeaveRequest,
        requestLeaveRecall,
        approveLeaveRecall,
        rejectLeaveRecall,
        updateStaffLeaveBalances,
        flagHotelToAvoid,
        unflagHotelAvoidance,
        addNewAvoidedHotel,
        resetToDemoData,
        localVaultRevision,
        localVaultLastSavedAt,
        localVaultStateBytes,
        saveNowToLocalVault,
        exportLocalVaultSnapshot,
        restoreLocalVaultSnapshot,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
};

export const useCRM = () => {
  const context = useContext(CRMContext);
  if (!context) {
    throw new Error('useCRM must be used within a CRMProvider');
  }
  return context;
};
