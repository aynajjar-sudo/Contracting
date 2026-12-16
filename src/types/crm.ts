export type ContractType = 
  | 'annual_contract'
  | 'seasonal_renewal'
  | 'new_contract'
  | 'renewal_contract'
  | 'flash_sale_promo'
  | 'early_bird_promo'
  | 'last_minute_promo'
  | 'stay_pay_offer'
  | 'rate_amendment';

export type PipelineStage = 
  | 'contracting_approached'
  | 'missing_points'
  | 'assigned_to_sourcing'
  | 'sourcing_data_entry'
  | 'assigned_to_qc'
  | 'sourcing_qc'
  | 'live_on_platform'
  | 'revision_needed';

export type PriorityLevel = 'urgent' | 'high' | 'medium' | 'low';

export type TeamRole = 
  | 'head_of_contracting'
  | 'contracting'
  | 'sourcing_leadership'
  | 'sourcing_data_entry'
  | 'sourcing_qc'
  | 'stop_sell_duty'
  | 'manager';

/**
 * The 12 Mandatory Market Manager Pre-Handover Checklist Points
 */
export interface MarketManagerChecklist {
  durationChecked: boolean;
  durationSeasonalityNotes?: string;
  currencyChecked: boolean;
  currencyCode?: string;
  marketsChecked: boolean;
  targetMarkets?: 'all_markets' | 'exclusive_specific';
  marketsDescription?: string;
  allotmentChecked: boolean;
  allotmentType?: 'free_sale' | 'allotment_rooms';
  allotmentRoomCount?: number;
  releasePeriodChecked: boolean;
  releaseDays?: number;
  childrenPolicyChecked: boolean;
  childrenPolicyNotes?: string;
  cancellationPolicyChecked: boolean;
  cancellationPolicyNotes?: string;
  extraBedChecked: boolean;
  extraBedNotes?: string;
  mealPlanChecked: boolean;
  mealPlanType?: string;
  paymentMethodChecked: boolean;
  paymentMethod?: 'VCC' | 'Credit Facility';
  taxesAndVatChecked: boolean;
  taxPolicy?: 'inclusive_all' | 'subject_to';
  mailingListChecked: boolean;
  hotelReservationEmail?: string;
}

/**
 * Category 1: Task Flags
 */
export interface TaskFlag {
  id: string;
  label: string;
  colorName: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
}

/**
 * Category 2: Staff Color Flags (for each sourcing team member)
 */
export interface StaffColorFlag {
  staffId: string;
  staffName: string;
  hexCode: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export type ReturnInquiryStatus = 
  | 'pending_supervision_approval' // DE or QC requested return, awaiting Yousef/Karim/Amer approval
  | 'supervision_rejected'        // Sourcing Supervision declined return, kept in DE/QC
  | 'pending_mm_response'         // Sourcing Supervision approved return, sent to MM with alarm
  | 'pending_supervision_reassign'// MM provided feedback, sent back to Sourcing Supervision
  | 'resolved';                   // Sourcing Supervision reassigned ticket to same or new member

export interface MissingPointInquiry {
  id: string;
  missingPoints: string[];
  inquiryNotes: string;
  sentBy: string; // DE or QC specialist name or Sourcing supervisor
  sentAt: string;
  marketManagerName: string;
  marketManagerEmail: string;
  status: ReturnInquiryStatus;
  
  // 1. Sourcing Supervision Approval / Rejection of Ticket Return
  supervisionApprovedBy?: string; // Youssef Ahmed or Karim Khamis
  supervisionApprovedAt?: string;
  supervisionRemarks?: string;
  supervisionRejectedBy?: string; // Youssef Ahmed or Karim Khamis
  supervisionRejectedAt?: string;
  supervisionRejectionRemarks?: string;

  // 2. Market Manager Feedback
  mmResponseNotes?: string;
  mmRespondedAt?: string;

  // 3. Sourcing Supervision Reassignment to Same or New Member
  supervisionReassignedBy?: string;
  supervisionReassignedAt?: string;
  reassignedToAgent?: string;
  reassignmentTargetStage?: 'sourcing_data_entry' | 'sourcing_qc';
  reassignmentNotes?: string;
  resolvedAt?: string;
}

export interface HotelContact {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
}

export type AvoidanceCategory = 
  | 'uae_scope_restriction'
  | 'credit_risk_blacklist'
  | 'safety_non_compliance'
  | 'unresolved_dispute'
  | 'stop_sell_fraud';

export type AvoidanceSeverity = 'prohibited' | 'warning' | 'audit_required';

export interface HotelAccount {
  id: string;
  hotelCode?: string;
  countryCode?: string;
  name: string;
  chain?: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  country: string;
  city: string;
  region: 'EMEA' | 'APAC' | 'Americas' | 'LATAM' | 'Other';
  contacts: HotelContact[];
  contactDetailsRaw?: string;
  address: string;
  activeContractsCount: number;
  contractStartDate?: string;
  contractEndDate?: string;
  contractStatus?: 'Active' | 'Live' | 'Inactive' | 'Under Loading' | string;
  manualStatusOverride?: 'Active' | 'Inactive' | 'Under Loading';
  managedBy?: string;
  contractType?: string;
  
  // Global catalog & avoidance metadata
  isAvoided?: boolean;
  avoidanceReason?: string;
  avoidanceCategory?: AvoidanceCategory;
  avoidanceSeverity?: AvoidanceSeverity;
  avoidanceFlaggedDate?: string;
  avoidanceNotes?: string;
  sourceCatalog?: 'global_catalog' | 'manual_entry';
  currency?: string;
  recommendedMarketManager?: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  mapsVerifiedAt?: string;
  addedAt?: string;
  addedBy?: string;
}

export interface LostHotelRecord {
  id: string;
  hotelId: string;
  hotelCode?: string;
  countryCode?: string;
  hotelName: string;
  chain?: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  country: string;
  city: string;
  region: 'EMEA' | 'APAC' | 'Americas' | 'LATAM' | 'Other';
  address: string;
  contacts: HotelContact[];
  contactDetailsRaw?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractStatus?: string;
  managedBy?: string;
  contractType?: string;
  currency?: string;
  removalReason: string;
  removedBy: string;
  removedByRole: TeamRole;
  removedAt: string;
  monthKey: string;
}

export type HotelDirectoryChangeType = 'added' | 'removed' | 'restored';

export interface HotelDirectoryUpdateRecord {
  id: string;
  eventType: HotelDirectoryChangeType;
  hotelId: string;
  hotelCode?: string;
  countryCode?: string;
  hotelName: string;
  chain?: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  country: string;
  city: string;
  region: 'EMEA' | 'APAC' | 'Americas' | 'LATAM' | 'Other';
  managedBy: string;
  contractStatus?: string;
  contractType?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  eventAt: string;
  monthKey: string;
  quarterKey: string;
  year: number;
  recordedBy: string;
  source: 'catalog_2026' | 'manual_add' | 'contract_auto_add' | 'removal' | 'restore';
  reason?: string;
}

export interface HotelDirectoryBaselineEntry {
  hotelId: string;
  hotelCode?: string;
  countryCode?: string;
  hotelName: string;
  chain?: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  country: string;
  city: string;
  region: 'EMEA' | 'APAC' | 'Americas' | 'LATAM' | 'Other';
  managedBy: string;
  contractStatus?: string;
  contractType?: string;
  contractStartDate?: string;
  contractEndDate?: string;
}

export interface HotelDirectoryYearSnapshot {
  year: number;
  label: string;
  capturedAt: string;
  capturedBy: string;
  isAutoSeeded?: boolean;
  hotels: HotelDirectoryBaselineEntry[];
}

export interface GlobalCatalogHotel extends HotelAccount {
  isCatalogItem: boolean;
  loadedInPortfolio: boolean;
}

export interface DataEntryChecklist {
  ratePlansLoaded: boolean;
  roomCategoriesMapped: boolean;
  inventoryAllotmentsConfigured: boolean;
  mealPlansSet: boolean;
  cancellationPoliciesLoaded: boolean;
  taxesAndServiceChargesVerified: boolean;
  loadedBy?: string;
  loadedAt?: string;
  dataEntryNotes?: string;
}

export interface QualityControlAudit {
  ratesAccurate: boolean;
  allotmentAndCutoffVerified: boolean;
  cancellationPenaltiesChecked: boolean;
  blackoutAndValidityDatesConfirmed?: boolean;
  backOfficeReferenceMatch?: boolean;
  markupAndNetTaxesCalibrated?: boolean;
  channelManagerSynced?: boolean;
  auditedBy?: string;
  auditedAt?: string;
  approvalStatus?: string;
  qcAgent?: string;
  qcAuditedAt?: string;
  qcStatus?: 'pending' | 'passed' | 'rejected_for_revisions' | 'returned_to_market_manager';
  qcFeedbackNotes?: string;
  missingChecklistPoints?: string[];
  returnedToMarketManagerAt?: string;
  returnedToMarketManagerName?: string;
  // QC feedback regarding data entry loading mistakes to alert Amer, Yousef, and Karim
  dataEntryMistakeRemarks?: string;
  mistakeFlaggedForLeadership?: boolean;
  mistakeFlaggedAt?: string;
  mandatoryFieldsChecklist?: Record<string, boolean>;
}

export interface ContractAttachment {
  id: string;
  fileName: string;
  fileFormat: 'pdf' | 'excel' | 'word';
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  storageLocation?: 'pc' | 'server_legacy';
  downloadUrl: string;
  manifestDownloadUrl?: string;
}

export interface ContractPromotionItem {
  id: string;
  title: string;
  hotelId: string;
  hotelName: string;
  destinationCity: string;
  destinationCountry: string;
  contractType: ContractType;
  stage: PipelineStage;
  priority: PriorityLevel;
  
  // Commercial details
  currency: string;
  commissionPercentage: number;
  validFrom: string;
  validTo: string;
  allotmentRoomsPerDay?: number;
  discountPercentage?: number;
  minNightsStay?: number;
  
  // Assignment details
  contractingOwner: string; // Market Manager
  approachedBy?: string;
  assignedBy?: string;
  assignedAt?: string;
  assignedToSourcingBy?: string; // Yousef Ahmed or Karim Khamis
  assignedSourcingAgent?: string;
  sourcingDataEntryAgent?: string; // 8 Loading Specialists
  sourcingQcAgent?: string; // 7 QC Specialists
  assignedToQcBy?: string; // Yousef Ahmed or Karim Khamis
  assignedToQcDate?: string;
  backOfficeCode?: string;

  // Channel received by
  receivedBy?: 'Email' | 'WhatsApp';

  // Channel & timestamp shared to Sourcing Team
  sharedBy?: 'Email' | 'WhatsApp';
  sharedDateTime?: string;

  // Hotel Contact Person & Details (reflected in active contracted properties)
  contactPerson?: string;
  contactDesignation?: string;
  hotelAddress?: string;
  contactEmail?: string;
  contactPhone?: string;

  // Level of Ease / Difficulty (1 to 100) assigned by Yousef Ahmed / Karim Khamis
  difficultyScore?: number; // 1 to 100
  difficultyAssignedBy?: string; // Yousef Ahmed or Karim Khamis
  difficultyAssignedAt?: string;
  qcDifficultyScore?: number; // Post-QC rating adjusted by Sourcing Supervision
  qcDifficultyAdjustedBy?: string;
  qcDifficultyAdjustmentReason?: string;
  qcDifficultyAdjustedAt?: string;
  expectedTurnaroundHours?: number;
  actualTurnaroundHours?: number;

  // Sourcing Two-Category Flags
  taskFlag?: TaskFlag;
  staffColorFlag?: StaffColorFlag;

  // The 12 Pre-Handover Checklist Points
  mmChecklist: MarketManagerChecklist;
  marketManagerChecklist?: MarketManagerChecklist;

  // Inquiries / Returned Missing Points
  inquiries: MissingPointInquiry[];

  // Workflows
  dataEntry: DataEntryChecklist;
  qcAudit: QualityControlAudit;

  // Lifecycle dates
  approachedDate: string;
  assignedToSourcingDate?: string;
  dataEntryCompletedDate?: string;
  setLiveDate?: string;
  lastUpdatedDate: string;
  // Staff Break Time Pauses (Unlimited pauses up to 1-hour total duty cap)
  breakTimeState?: {
    isPaused: boolean;
    totalBreakSeconds: number;
    pauseCount: number;
    lastPausedAt?: string;
  };

  // Independent Per-Ticket Real-Time SLA Timer (starts counting only when opened by specialist)
  slaTimer?: TicketSlaTimerState;

  // Attached copy of the contract/promotion (PDF / Excel / Word)
  attachment?: ContractAttachment;

  notes?: string;
}

export type TicketSlaTimerStatus =
  | 'awaiting_open'
  | 'active'
  | 'paused'
  | 'awaiting_reopen'
  | 'cancelled'
  | 'completed';

export type TicketSlaPauseReason =
  | 'staff_break'
  | 'return_to_mm'
  | 'supervision_rejected_return'
  | 'returned_to_mm_approved';

export interface TicketSlaTimerState {
  status: TicketSlaTimerStatus;
  distributedAt?: string;
  openedAt?: string;
  openedBy?: string;
  lastResumedAt?: string;
  pausedAt?: string;
  cancelledAt?: string;
  accumulatedSeconds: number;
  activeStage?: PipelineStage;
  pauseReason?: TicketSlaPauseReason;
}

/**
 * Staff Action on contracting@nowworld.com
 */
export type ContractingEmailActionType = 
  | 'stop_sell'
  | 'availability_calendar'
  | 'quick_amendment'
  | 'pending_promotion';

export type InboundChannel = 'email' | 'whatsapp';

export interface ContractingEmailTask {
  id: string;
  channel: InboundChannel;
  actionType: ContractingEmailActionType;
  hotelId: string;
  hotelName: string;
  destination: string;
  subjectOrSnippet: string;
  details: string;
  status: 'received' | 'in_progress' | 'completed';
  priority: 'emergency' | 'urgent' | 'standard';
  receivedAt: string;
  handledByAgent?: string;
  completedAt?: string;
  slaDeadlineMinutes: number;
  notes?: string;
}

export interface StaffShiftSchedule {
  id: string;
  memberId: string;
  memberName: string;
  role: TeamRole;
  shiftName: string;
  shiftStartTime: string; // e.g. "08:00 AM", "04:00 PM", "12:00 AM"
  shiftEndTime: string;
  daysOfWeek: string[];
  leaveStatus: 'active_duty' | 'short_leave' | 'yearly_vacation' | 'sick_leave';
  leaveStartDate?: string;
  leaveEndDate?: string;
  isOnEmailDuty: boolean;
}

export type LeavePeriodOption = string;

export const LEAVE_PERIOD_OPTIONS: string[] = [
  '¼ Day (2 Hours Permission)',
  '½ Day (4 Hours Permission)',
  '1 Day',
  ...Array.from({ length: 29 }, (_, idx) => `${idx + 2} Days`),
];

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  title: string;
  region?: string;
  avatar: string;
  monthlyTarget: number;
  shiftsOnDutyStopSell: string[];
  isCurrentStopSellDuty: boolean;
  staffColorHex?: string;
  shiftStartTime?: string;
  leaveStatus?: 'active_duty' | 'short_leave' | 'yearly_vacation' | 'on_annual_leave' | 'on_sick_leave' | 'emergency_permission' | string;
  leavePeriod?: string; // 1/4 Day, 1/2 Day, 1 Full Day, up to 30 Days
  leaveStartDate?: string;
  leaveEndDate?: string;
  leaveReason?: string;
  weeklySchedule?: Record<string, string>; // e.g. { "Sunday": "08:30 - 17:30", "Monday": "08:30 - 17:30", ... }
  // Password and official market assignments
  password?: string;
  assignedCountries?: string[];
  dutyShift?: string; // e.g. "08:30 - 17:30" or "13:00 - 22:00"
  weekendDays?: string[]; // e.g. ["Friday", "Saturday"]
  assignedIpAddress?: string; // Assigned PC IP Address (e.g. 192.168.100.218, 10.100.3.173)
  annualLeaveTotalDays?: number; // Standard 30 days
  annualLeaveUsedDays?: number;
  annualLeaveRemainingDays?: number;
  shortPermissionsUsedHours?: number;
  sickLeaveUsedDays?: number;
}

export interface OnMailHourlyAssignment {
  id: string;
  agentId: string;
  agentName: string;
  agentRole: TeamRole;
  shiftWindow: string;
  startTime: string; // HH:MM 24h within shift
  endTime: string;   // HH:MM 24h within shift
  assignedBy: string;
  assignedAt: string;
}

export interface StopSellRoster {
  currentOnDutyAgentId: string;
  shiftName: string;
  shiftStart: string;
  shiftEnd: string;
  backupAgentId: string;
  lastRotatedAt: string;
  activeTimeSlot?: string;
  hourlyAssignments?: OnMailHourlyAssignment[];
}

export interface PlatformMetrics {
  totalApproachedThisMonth: number;
  inDataEntryLoading: number;
  inQcReview: number;
  liveContractsThisMonth: number;
  avgLoadingTurnaroundHours: number;
  qcFirstTimePassRate: number;
  activeStopSellAlerts: number;
}

export interface MarketManagerPerformance {
  memberId: string;
  name: string;
  title: string;
  region: string;
  avatar: string;
  totalApproached: number;
  contractsCount: number;
  promotionsCount: number;
  avgCommissionRate: number;
  targetProgressPercent: number;
  inSourcingPipelineCount: number;
  liveCount: number;
  checklistComplianceRate: number; // % of contracts with all 12 points checked
}

export type PenaltyPointsValue =
  | -1 | -2 | -3 | -4 | -5 | -6 | -7 | -8 | -9 | -10
  | -11 | -12 | -13 | -14 | -15 | -16 | -17 | -18 | -19 | -20
  | -21 | -22 | -23 | -24 | -25 | -26 | -27 | -28 | -29 | -30;

export interface StaffPenalty {
  id: string;
  staffMemberId: string;
  staffMemberName: string;
  taskRole: 'data_entry' | 'qc';
  contractId?: string;
  contractTitle?: string;
  hotelName?: string;
  points: PenaltyPointsValue;
  reason: string;
  assignedBy: string; // Restricted to 'Yousef Ahmed' or 'Karim Khamis'
  assignedAt: string;
}

export interface ShiftingReportItem {
  id: string;
  bookingId: string;
  destination: string;
  hotelOwner?: string;
  hotelName: string;
  currency?: string;
  originalRoomRate: number;
  numberOfRooms: number;
  totalRoomNights: number;
  bookingRate: number;
  shiftingRoomRate: number;
  totalShiftingRate: number;
  differenceProfitEarned: number;
  submittedByMarketManager: string;
  createdAt: string;
  notes?: string;
}

export interface SourcingStaffPerformance {
  memberId: string;
  name: string;
  title: string;
  avatar: string;
  roleType: 'data_entry' | 'qc';
  staffColorHex?: string;
  // For data entry
  currentlyLoading: number;
  contractsLoadingCount?: number;
  promotionsLoadingCount?: number;
  completedAndLoaded: number;
  contractsLoadedCount?: number;
  promotionsLoadedCount?: number;
  revisionRequiredCount: number;
  targetProgressPercent: number;
  // For QC
  auditedCount: number;
  setLiveCount: number;
  returnedForRevisionCount: number;
  firstTimePassRate: number;
  // Difficulty (1 to 10 scale)
  avgDifficultyHandled: number;
  totalDifficultyPoints: number;
  // Stop Sell contribution (10 actions = 1 point)
  stopSellActionsHandled: number;
  stopSellPoints: number;
  // Minus Points assigned by Yousef & Karim (-1 to -30)
  penaltiesTotal: number;
  penaltiesList: StaffPenalty[];
  // Combined performance calculation score
  totalPerformanceScore: number;
  slaTurnaroundEfficiency: number;
  topAchieverPoints: number;
  isTopAchiever?: boolean;
  achieverCategory?: 'data_entry' | 'qc';
  achieverRank?: number;
}

export interface StopSellNotice {
  id: string;
  hotelId: string;
  hotelName: string;
  destination: string;
  roomTypesAffected: string[];
  dateRangeStart: string;
  dateRangeEnd: string;
  reason: 'fully_booked' | 'maintenance' | 'system_cutoff' | 'force_majeure' | 'rate_dispute';
  priority: 'emergency' | 'urgent' | 'standard';
  status: 'received' | 'in_progress' | 'executed_in_extranet';
  receivedAt: string;
  executedAt?: string;
  handledByAgent?: string;
  slaDeadlineMinutes: number;
  inboundEmailSnippet?: string;
  rawEmailSubject?: string;
  rawEmailSnippet?: string;
}

/**
 * Booking Issues Report Task (For Market Managers & Amer - No Ticket Needed)
 */
export type BookingIssueStatus = 'cancelled' | 'confirmed_with_loss' | 'confirmed_without_loss';

export interface BookingIssueReportItem {
  id: string;
  bookingRef: string;
  marketManager: string; // MM name from dropdown
  hotelName: string;
  country: string;
  city: string;
  numberOfBookings: number;
  totalRoomNights: number;
  sellingPrice: number;
  currency: string; // USD, AED, EUR, GBP, SAR
  loss: number;
  createdBy: string;
  bookingStatus: BookingIssueStatus;
  errorDescription: string;
  remarks?: string;
  createdAt: string;
}

/**
 * QC Flagged Data Entry Mistake Alarm (Sent to Amer, Yousef, and Karim)
 */
export interface QCDistakeAlarm {
  id: string;
  contractId: string;
  contractTitle: string;
  hotelName: string;
  destinationCountry?: string;
  flaggedByQcName: string;
  dataEntryAgentName: string;
  mistakeRemarks: string;
  flaggedAt: string;
  status: 'pending_review' | 'penalty_applied' | 'dismissed';
  penaltyPointsAssigned?: PenaltyPointsValue;
  reviewedBy?: string; // Amer Alnajjar, Yousef Ahmed, or Karim Khamis
  reviewedAt?: string;
}

/**
 * Staff Attendance Tracking Record (Captures login time & flags mobile device attempts)
 */
export interface AttendanceRecord {
  id: string;
  memberId: string;
  memberName: string;
  role: TeamRole;
  loginTime: string; // ISO string
  loginFormatted: string; // e.g. "08:24 AM"
  logoutTime?: string; // ISO string when clocked out at end of duty
  logoutFormatted?: string; // e.g. "17:30"
  date: string; // YYYY-MM-DD
  deviceType: 'desktop' | 'mobile' | 'tablet';
  userAgentSnippet: string;
  isMobileAttempt: boolean;
  isLate: boolean;
  scheduledShiftStart: string; // e.g. "08:30 AM" or "13:00 PM"
  status: 'present_ontime' | 'present_late' | 'mobile_blocked';
  networkLocation: string; // e.g. "Office Workstation IP"
}

export type LeaderboardTimeframe = 'weekly' | 'monthly' | 'quarterly';

/**
 * Ad-Hoc Shift Quick Notes & Reminders
 */
export type QuickNoteCategory = 
  | 'reminder' 
  | 'contract_issue' 
  | 'shift_handover' 
  | 'booking_problem' 
  | 'qc_notice' 
  | 'general';

export type QuickNotePriority = 'low' | 'medium' | 'high' | 'urgent';

export interface QuickNoteItem {
  id: string;
  title: string;
  content: string;
  category: QuickNoteCategory;
  priority: QuickNotePriority;
  authorName: string;
  authorRole: string;
  authorId?: string;
  assignedStaffId?: string; // Target team member ID, or 'all' for team-wide
  assignedStaffName?: string;
  isPrivateToStaff?: boolean; // If true, only visible to assigned staff member
  createdAt: string;
  updatedAt?: string;
  isCompleted: boolean;
  isPinned?: boolean;
  contractId?: string;
  contractTitle?: string;
  hotelName?: string;
  acknowledgedBy?: {
    staffId: string;
    staffName: string;
    acknowledgedAt: string;
  }[];
}

/**
 * 2-Step Shift Swap Protocol:
 * Step 1: Requester sends swap to Colleague (pending_colleague_approval)
 * Step 2: Once Colleague approves, forwarded to Supervisor for Final Approval (pending_supervisor_approval)
 */
export type ShiftSwapStatus = 
  | 'pending_colleague_approval' 
  | 'colleague_rejected' 
  | 'pending_supervisor_approval' 
  | 'supervisor_approved' 
  | 'supervisor_rejected';

export interface ShiftSwapRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterRole: TeamRole;
  targetColleagueId: string;
  targetColleagueName: string;
  targetColleagueRole: TeamRole;
  swapDate: string; // e.g. "2026-11-08"
  requesterCurrentShift: string; // e.g. "08:30 - 17:30"
  targetCurrentShift: string; // e.g. "13:00 - 22:00"
  reason: string;
  status: ShiftSwapStatus;
  createdAt: string;
  colleagueActionAt?: string;
  colleagueRemarks?: string;
  supervisorActionBy?: string; // Yousef Ahmed, Karim Khamis, or Amer Alnajjar
  supervisorActionAt?: string;
  supervisorRemarks?: string;
}

export interface SpecialistLeaveProfile {
  memberId: string;
  memberName: string;
  role: TeamRole;
  annualLeaveAllowance: number; // Standard 30 days
  annualLeaveUsed: number;
  annualLeaveRemaining: number;
  shortPermissionUsedHours: number;
  sickLeaveUsedDays: number;
  emergencyLeaveUsedDays: number;
  activeLeaveStatus: string;
  lastLeavePeriod?: string;
}

/**
 * Staff Leave Request with Two Hierarchical Approval Paths:
 * 1. Sourcing Team Specialists -> Final Approval by Sourcing Leadership (Yousef Ahmed & Karim Khamis)
 * 2. Market Managers & Sourcing Leadership -> Final Approval by Head of Contracting (Amer Alnajjar)
 */
export type LeaveApprovalStatus = 
  | 'pending_sourcing_leadership' 
  | 'pending_head_of_contracting' 
  | 'approved' 
  | 'rejected'
  | 'recall_pending_sourcing_leadership'
  | 'recall_pending_head_of_contracting'
  | 'recalled';

export interface LeaveRequest {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: TeamRole;
  department: 'sourcing_team' | 'market_manager' | 'sourcing_leadership';
  leaveType: 'annual_leave' | 'short_permission' | 'sick_leave' | 'emergency_leave' | 'unpaid_leave';
  leavePeriod: LeavePeriodOption | string;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveApprovalStatus;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  deductedDays?: number;
  deductedHours?: number;
  deductedSickDays?: number;
  previousStatusBeforeRecall?: LeaveApprovalStatus;
  recallRequestedAt?: string;
  recallReason?: string;
  recallReviewedBy?: string;
  recallReviewedAt?: string;
  recallReviewNotes?: string;
  balanceRestoredAt?: string;
}


