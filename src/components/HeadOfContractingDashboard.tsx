import React, { useEffect, useState } from 'react';
import { 
  Briefcase, 
  Users, 
  TrendingUp, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Building, 
  Calendar, 
  ArrowUpRight, 
  Target, 
  FileSignature, 
  Database, 
  ShieldCheck, 
  ChevronRight,
  Filter,
  Award,
  Sparkles,
  UserCheck,
  Palmtree,
  Save,
  ShieldAlert,
  ArrowRightLeft,
  AlertTriangle,
  Layers,
  Shield,
  Radio,
  Eye,
  MapPin,
  User,
  Tag,
  Download,
  Search,
  ArrowUpDown,
  Flame,
  ClipboardList
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { TeamMember, ContractPromotionItem, LeaderboardTimeframe, LeavePeriodOption } from '../types/crm.ts';
import { LEAVE_PERIOD_OPTIONS } from '../types/crm.ts';
import { 
  calculateMarketManagerPerformances, 
  calculateSourcingStaffPerformances
} from '../utils/crmLogic.ts';
import {
  sortContracts,
  getContractUrgencyScore,
  getContractDeadlineDays,
  type PipelineSortMode,
} from '../utils/pipelineSorting.ts';
import {
  buildHeadFullTeamSummary,
  getHeadStaffContracts,
} from '../utils/headTeamPerformance.ts';
import { calculateContractValidity } from '../utils/validityHelper.ts';
import { LiveContractsReportModal } from './LiveContractsReportModal.tsx';
import { MMShiftingReportModal } from './MMShiftingReportModal.tsx';
import { BookingIssuesReportModal } from './BookingIssuesReportModal.tsx';
import { DirectSupervisionPoolModal } from './DirectSupervisionPoolModal.tsx';
import { AssignPenaltyModal } from './AssignPenaltyModal.tsx';
import { AttendanceDutyModal } from './AttendanceDutyModal.tsx';
import { MMTrackerReportModal } from './MMTrackerReportModal.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import { MarketManagerDashboard } from './MarketManagerDashboard.tsx';
import { TeamLeaveBalanceEditor } from './TeamLeaveBalanceEditor.tsx';
import { TeamLeaveSummaryModal } from './TeamLeaveSummaryModal.tsx';
import { TeamAbsenceForecastWidget } from './TeamAbsenceForecastWidget.tsx';
import { SourcingMemberShiftSwapsCard } from './SourcingMemberShiftSwapsCard.tsx';
import {
  isSourcingTeamMemberOnly,
  canViewMarketManagerFollowUp,
  canViewOtherStaffPerformance,
  canViewTeamLeaveSummary,
  canViewQcMistakeAlarms,
} from '../utils/rolePermissions.ts';
import { matchesContractNavigationSearch } from '../utils/globalNavigationSearch.ts';

interface HeadOfContractingDashboardProps {
  onSelectContract: (id: string) => void;
  onOpenNewContract: () => void;
}

export const HeadOfContractingDashboard: React.FC<HeadOfContractingDashboardProps> = ({
  onSelectContract,
  onOpenNewContract,
}) => {
  const { 
    teamMembers, 
    contracts, 
    updateStaffLeave, 
    updateStaffShiftSchedule,
    penalties,
    stopSells,
    emailTasks,
    currentUser,
    leaderboardTimeframe,
    setLeaderboardTimeframe,
    qcMistakeAlarms,
    resolveQcMistakeAlarm,
    shiftSwapRequests,
    leaveRequests,
    canAccessSupervisionPool,
    canAccessMinusPoints,
    canAccessShifting,
    canAccessBookingIssues,
    canAccessMMTracker,
    searchQuery,
  } = useCRM();

  const isHeadOfContracting = currentUser?.role === 'head_of_contracting';
  const showTeamLeaveSummaryButton = canViewTeamLeaveSummary(currentUser);
  const isSourcingMember = isSourcingTeamMemberOnly(currentUser);
  const canViewMMFollowUp = canViewMarketManagerFollowUp(currentUser);
  const canViewOthersPerf = canViewOtherStaffPerformance(currentUser);

  const defaultSourcingTab =
    currentUser?.role === 'sourcing_qc' ? 'sourcing_qc' : 'sourcing_data_entry';

  const [activeSubTab, setActiveSubTab] = useState<
    | 'market_managers'
    | 'team_directory_performance'
    | 'sourcing_data_entry'
    | 'sourcing_qc'
    | 'supervision_governance'
    | 'live_contracts'
  >(() => (isSourcingMember ? defaultSourcingTab : 'market_managers'));
  const [selectedStaffMember, setSelectedStaffMember] = useState<TeamMember | null>(null);
  const [headSortMode, setHeadSortMode] = useState<PipelineSortMode>('auto_priority');
  const [priorityQueueFilter, setPriorityQueueFilter] = useState<'active' | 'urgent' | 'all'>('active');
  const [showAllPriorityQueue, setShowAllPriorityQueue] = useState(false);
  const [teamDirRoleFilter, setTeamDirRoleFilter] = useState<
    'all' | 'sourcing_leadership' | 'contracting' | 'sourcing_data_entry' | 'sourcing_qc'
  >('all');
  const [teamDirSearch, setTeamDirSearch] = useState('');

  useEffect(() => {
    if (isSourcingMember) {
      setActiveSubTab(currentUser?.role === 'sourcing_qc' ? 'sourcing_qc' : 'sourcing_data_entry');
      setSelectedStaffMember((prev) =>
        prev && (prev.id === currentUser?.id || prev.name === currentUser?.name) ? prev : null
      );
    } else if (!isHeadOfContracting && activeSubTab === 'team_directory_performance') {
      setActiveSubTab('market_managers');
    }
    if (!showTeamLeaveSummaryButton) {
      setShowTeamLeaveSummary(false);
    }
  }, [isSourcingMember, isHeadOfContracting, showTeamLeaveSummaryButton, activeSubTab, currentUser?.id, currentUser?.role, currentUser?.name]);

  // Modals for Commercial & Leadership operations
  const [showShiftingModal, setShowShiftingModal] = useState(false);
  const [showBookingIssuesModal, setShowBookingIssuesModal] = useState(false);
  const [showSupervisionModal, setShowSupervisionModal] = useState(false);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [attendanceInitialTab, setAttendanceInitialTab] = useState<'schedule' | 'swaps' | 'leave' | 'clockin'>('schedule');
  const [showMMTrackerModal, setShowMMTrackerModal] = useState(false);
  const [showLiveContractsModal, setShowLiveContractsModal] = useState(false);
  const [showTeamLeaveSummary, setShowTeamLeaveSummary] = useState(false);
  const [teamLeaveModalInitialView, setTeamLeaveModalInitialView] = useState<'balances' | 'ledger' | 'calendar'>('balances');

  // Amer Alnajjar Direct Governance State
  const [selectedGovMemberId, setSelectedGovMemberId] = useState<string>('mm-1');
  const [govShiftStartTime, setGovShiftStartTime] = useState('08:30 AM');
  const [govShiftName, setGovShiftName] = useState('08:30 - 17:30 (1 Hour Break Included)');
  const [govLeaveStatus, setGovLeaveStatus] = useState<'active_duty' | 'short_leave' | 'yearly_vacation'>('active_duty');
  const [govLeavePeriod, setGovLeavePeriod] = useState<LeavePeriodOption>('1 Day');
  const [govLeaveStartDate, setGovLeaveStartDate] = useState('');
  const [govLeaveEndDate, setGovLeaveEndDate] = useState('');
  const [govSuccessMsg, setGovSuccessMsg] = useState('');

  if (currentUser?.role === 'contracting') {
    return (
      <MarketManagerDashboard
        onSelectContract={onSelectContract}
        onOpenNewContract={onOpenNewContract}
      />
    );
  }

  const marketManagers = teamMembers.filter((m) => m.role === 'contracting');
  const sourcingLeads = teamMembers.filter((m) => m.role === 'sourcing_leadership');
  const supervisedExecutiveStaff = [...marketManagers, ...sourcingLeads];

  const mmPerformances = canViewMMFollowUp
    ? calculateMarketManagerPerformances(teamMembers, contracts, leaderboardTimeframe)
    : [];
  const sourcingPerformances = calculateSourcingStaffPerformances(teamMembers, contracts, penalties, stopSells || emailTasks, leaderboardTimeframe);

  // Aggregated totals (for Head & Supervision only)
  const totalApproached = contracts.length;
  const totalPromos = contracts.filter((c) => c.contractType?.includes('promo') || c.contractType === 'stay_pay_offer').length;
  const totalStandardContracts = totalApproached - totalPromos;

  // Sourcing loading counts
  const loadedItems = contracts.filter((c) => ['sourcing_qc', 'live_on_platform'].includes(c.stage));
  const totalLoadedBySourcing = loadedItems.length;
  const totalContractsLoaded = loadedItems.filter((c) => !c.contractType?.includes('promo') && c.contractType !== 'stay_pay_offer').length;
  const totalPromosLoaded = loadedItems.filter((c) => c.contractType?.includes('promo') || c.contractType === 'stay_pay_offer').length;

  const loadingItems = contracts.filter((c) => c.stage === 'sourcing_data_entry');
  const totalCurrentlyLoading = loadingItems.length;
  const totalLive = contracts.filter((c) => c.stage === 'live_on_platform').length;

  const dataEntryStaff = sourcingPerformances.filter((s) => s.roleType === 'data_entry');
  const qcStaff = sourcingPerformances.filter((s) => s.roleType === 'qc');

  const visibleDataEntryStaff = canViewOthersPerf
    ? dataEntryStaff
    : dataEntryStaff.filter((s) => s.memberId === currentUser?.id || s.name === currentUser?.name);

  const visibleQcStaff = canViewOthersPerf
    ? qcStaff
    : qcStaff.filter((s) => s.memberId === currentUser?.id || s.name === currentUser?.name);

  const myOwnSourcingPerformance = !canViewOthersPerf
    ? sourcingPerformances.find((s) => s.memberId === currentUser?.id || s.name === currentUser?.name)
    : undefined;

  // Full team directory summary (Head of Contracting exclusive)
  const teamDirectorySummary = buildHeadFullTeamSummary(
    teamMembers,
    contracts,
    penalties,
    stopSells || emailTasks,
    qcMistakeAlarms,
    shiftSwapRequests,
    leaveRequests,
    leaderboardTimeframe
  );

  // Auto-sorted priority contracts queue for Head & Leadership view
  const filteredPriorityBase = contracts.filter((c) => {
    if (searchQuery.trim() && !matchesContractNavigationSearch(c, searchQuery)) {
      return false;
    }
    if (priorityQueueFilter === 'active') return c.stage !== 'live_on_platform';
    if (priorityQueueFilter === 'urgent') {
      const days = getContractDeadlineDays(c);
      return (
        c.priority === 'urgent' ||
        c.priority === 'high' ||
        c.stage === 'revision_needed' ||
        c.stage === 'missing_points' ||
        (days !== 9999 && days <= 7)
      );
    }
    return true;
  });
  const sortedPriorityContracts = sortContracts(filteredPriorityBase, headSortMode);
  const displayedPriorityContracts = showAllPriorityQueue
    ? sortedPriorityContracts
    : sortedPriorityContracts.slice(0, 8);

  // Contracts for selected staff drill-down (auto-priority sorted)
  const getStaffContracts = (member: TeamMember) => {
    return getHeadStaffContracts(member, contracts);
  };

  // Helper to trigger browser download for CSV with UTF-8 BOM
  const triggerCSVDownload = (rows: (string | number)[][], fileName: string) => {
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map((row) => 
      row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Data Entry Leaderboard & Loading Metrics
  const handleExportDataEntryCSV = () => {
    const headers = [
      'Quarter',
      'Rank',
      'Staff Member Name',
      'Role Level',
      'Job Title',
      'Monthly Target',
      'Loaded Deals Count',
      'Contracts Loaded',
      'Promotions Loaded',
      'Currently Loading',
      'Revisions Flagged',
      'Avg Task Difficulty (1-10)',
      'Difficulty Points (+)',
      'Stop-Sell Duty Actions',
      'Stop-Sell Bonus (+1/10 actions)',
      'Mistake Minus Points (-)',
      'Final Net Performance Score',
      'Target Progress (%)',
      'Top Achiever Status',
      'Penalties Log'
    ];

    const rows = dataEntryStaff.map((staff, idx) => {
      const fullMember = teamMembers.find((m) => m.id === staff.memberId);
      const penaltiesStr = (staff.penaltiesList || []).map((p) => `${p.points}pts: ${p.reason}`).join('; ');
      return [
        'Q4 2026',
        `#${idx + 1}`,
        staff.name,
        'Level 1: Sourcing Data Entry Specialist',
        staff.title || 'Data Entry Specialist',
        fullMember?.monthlyTarget || 8,
        staff.completedAndLoaded,
        staff.contractsLoadedCount || 0,
        staff.promotionsLoadedCount || 0,
        staff.currentlyLoading,
        staff.revisionRequiredCount,
        staff.avgDifficultyHandled,
        staff.totalDifficultyPoints,
        staff.stopSellActionsHandled,
        staff.stopSellPoints,
        staff.penaltiesTotal > 0 ? -staff.penaltiesTotal : 0,
        staff.totalPerformanceScore,
        `${staff.targetProgressPercent}%`,
        staff.isTopAchiever ? '🏆 TOP ACHIEVER (DATA ENTRY)' : 'Ranked Specialist',
        penaltiesStr || 'None'
      ];
    });

    triggerCSVDownload([headers, ...rows], `NOW_DataEntry_Leaderboard_Quarterly_Review_${new Date().toISOString().split('T')[0]}.csv`);
  };

  // Export Quality Control Leaderboard & Audit Metrics
  const handleExportQcCSV = () => {
    const headers = [
      'Quarter',
      'Rank',
      'Staff Member Name',
      'Role Level',
      'Job Title',
      'Monthly Target',
      'Set LIVE Deals',
      'Under QC Review',
      'Revisions Returned',
      'Audit First-Time Pass Rate (%)',
      'Avg Task Difficulty (1-10)',
      'Difficulty Points (+)',
      'Stop-Sell Duty Actions',
      'Stop-Sell Bonus (+1/10 actions)',
      'Mistake Minus Points (-)',
      'Final Net Performance Score',
      'SLA Turnaround Efficiency (%)',
      'Top Achiever Status',
      'Penalties Log'
    ];

    const rows = qcStaff.map((qc, idx) => {
      const fullMember = teamMembers.find((m) => m.id === qc.memberId);
      const penaltiesStr = (qc.penaltiesList || []).map((p) => `${p.points}pts: ${p.reason}`).join('; ');
      return [
        'Q4 2026',
        `#${idx + 1}`,
        qc.name,
        'Level 2: Sourcing Quality Control Specialist',
        qc.title || 'Quality Control Lead',
        fullMember?.monthlyTarget || 8,
        qc.setLiveCount,
        qc.auditedCount - qc.setLiveCount,
        qc.returnedForRevisionCount,
        `${qc.firstTimePassRate}%`,
        qc.avgDifficultyHandled,
        qc.totalDifficultyPoints,
        qc.stopSellActionsHandled,
        qc.stopSellPoints,
        qc.penaltiesTotal > 0 ? -qc.penaltiesTotal : 0,
        qc.totalPerformanceScore,
        `${qc.slaTurnaroundEfficiency}%`,
        qc.isTopAchiever ? '🏆 TOP ACHIEVER (QUALITY CONTROL)' : 'Ranked Specialist',
        penaltiesStr || 'None'
      ];
    });

    triggerCSVDownload([headers, ...rows], `NOW_QC_Leaderboard_Quarterly_Review_${new Date().toISOString().split('T')[0]}.csv`);
  };

  // Export Market Managers Performance
  const handleExportMMCSV = () => {
    const headers = [
      'Quarter',
      'Market Manager',
      'Territory Region',
      'Job Title',
      'Monthly Target',
      'Total Approached Deals',
      'Contracts Approached',
      'Promotions Approached',
      'Live Deals on Extranet',
      'In Sourcing Pipeline',
      'Target Progress (%)',
      'Performance Status'
    ];

    const rows = mmPerformances.map((mm) => {
      const fullMember = teamMembers.find((m) => m.id === mm.memberId);
      const target = fullMember?.monthlyTarget || 6;
      return [
        'Q4 2026',
        mm.name,
        mm.region,
        mm.title || 'Market Manager',
        target,
        mm.totalApproached,
        mm.contractsCount,
        mm.promotionsCount,
        mm.liveCount,
        mm.inSourcingPipelineCount,
        `${mm.targetProgressPercent}%`,
        mm.totalApproached >= target ? 'Target Met' : 'In Progress'
      ];
    });

    triggerCSVDownload([headers, ...rows], `NOW_MarketManagers_Quarterly_Review_${new Date().toISOString().split('T')[0]}.csv`);
  };

  // Comprehensive Export for Quarterly Reviews (All Staff Roles Combined)
  const handleExportAllStaffCSV = () => {
    const headers = [
      'Quarter',
      'Department / Team',
      'Rank in Team',
      'Staff Member Name',
      'Role & Level',
      'Job Title',
      'Target Deals',
      'Primary Deliverables (Loaded / Set Live / Approached)',
      'In Progress / Under Review',
      'Revisions / Flagged',
      'Avg Difficulty (1-10)',
      'Difficulty Points (+)',
      'Stop-Sell Duty Actions',
      'Stop-Sell Bonus Points (+)',
      'Mistake Minus Points (-)',
      'Final Net Performance Score',
      'Efficiency / Attainment (%)',
      'Top Achiever Award',
      'Penalties & Notes'
    ];

    const rows: (string | number)[][] = [];

    // 1. Data Entry
    dataEntryStaff.forEach((s, idx) => {
      const fullMember = teamMembers.find((m) => m.id === s.memberId);
      const penaltiesStr = (s.penaltiesList || []).map((p) => `${p.points}pts: ${p.reason}`).join('; ');
      rows.push([
        'Q4 2026',
        'Sourcing Data Entry (Level 1)',
        `#${idx + 1}`,
        s.name,
        'Data Entry Specialist',
        s.title || 'Data Entry Specialist',
        fullMember?.monthlyTarget || 8,
        `${s.completedAndLoaded} Loaded (${s.contractsLoadedCount || 0} Contracts, ${s.promotionsLoadedCount || 0} Promos)`,
        `${s.currentlyLoading} Active Loading`,
        `${s.revisionRequiredCount} Revisions`,
        s.avgDifficultyHandled,
        s.totalDifficultyPoints,
        s.stopSellActionsHandled,
        s.stopSellPoints,
        s.penaltiesTotal > 0 ? -s.penaltiesTotal : 0,
        s.totalPerformanceScore,
        `${s.targetProgressPercent}%`,
        s.isTopAchiever ? '🏆 TOP ACHIEVER (DATA ENTRY)' : 'Ranked Specialist',
        penaltiesStr || 'No penalties'
      ]);
    });

    // 2. QC
    qcStaff.forEach((qc, idx) => {
      const fullMember = teamMembers.find((m) => m.id === qc.memberId);
      const penaltiesStr = (qc.penaltiesList || []).map((p) => `${p.points}pts: ${p.reason}`).join('; ');
      rows.push([
        'Q4 2026',
        'Sourcing Quality Control (Level 2)',
        `#${idx + 1}`,
        qc.name,
        'Quality Control Specialist',
        qc.title || 'Quality Control Lead',
        fullMember?.monthlyTarget || 8,
        `${qc.setLiveCount} Set LIVE`,
        `${qc.auditedCount - qc.setLiveCount} Under QC`,
        `${qc.returnedForRevisionCount} Returned`,
        qc.avgDifficultyHandled,
        qc.totalDifficultyPoints,
        qc.stopSellActionsHandled,
        qc.stopSellPoints,
        qc.penaltiesTotal > 0 ? -qc.penaltiesTotal : 0,
        qc.totalPerformanceScore,
        `${qc.slaTurnaroundEfficiency}%`,
        qc.isTopAchiever ? '🏆 TOP ACHIEVER (QUALITY CONTROL)' : 'Ranked Specialist',
        penaltiesStr || 'No penalties'
      ]);
    });

    // 3. Market Managers
    mmPerformances.forEach((mm, idx) => {
      const fullMember = teamMembers.find((m) => m.id === mm.memberId);
      const target = fullMember?.monthlyTarget || 6;
      rows.push([
        'Q4 2026',
        'Market Management (Commercial)',
        `#${idx + 1}`,
        mm.name,
        'Market Manager',
        mm.title || 'Market Manager',
        target,
        `${mm.totalApproached} Approached (${mm.contractsCount} Contracts, ${mm.promotionsCount} Promos)`,
        `${mm.inSourcingPipelineCount} In Sourcing Queue`,
        '0',
        'N/A',
        'N/A',
        'N/A',
        'N/A',
        0,
        mm.totalApproached,
        `${mm.targetProgressPercent}%`,
        mm.totalApproached >= target ? 'Target Met' : 'In Progress',
        `Region: ${mm.region}`
      ]);
    });

    triggerCSVDownload([headers, ...rows], `NOW_Staff_Performance_Complete_Quarterly_Review_${new Date().toISOString().split('T')[0]}.csv`);
  };

  // Full Team Directory CSV export (including Sourcing Supervision)
  const handleExportFullTeamDirectoryCSV = () => {
    const headers = [
      'Department / Operational Team',
      'Staff Member',
      'Title',
      'Shift',
      'Leave Status',
      'Primary Output / Distributed / Approached',
      'Active Queue / In Progress',
      'Quality / Conversion / Revisions',
      'Avg Difficulty / Comm %',
      'Net Score / Quota %',
    ];
    const rows: (string | number)[][] = [];

    teamDirectorySummary.supervisionPerformances.forEach((sup) => {
      rows.push([
        'Sourcing Supervision',
        sup.name,
        sup.title,
        sup.dutyShift,
        sup.leaveStatus.replace(/_/g, ' '),
        `${sup.totalDistributed} Distributed (${sup.deTicketsDistributed} DE / ${sup.qcTicketsDistributed} QC)`,
        `${sup.livePoolAwaitingDistribution} Pool Awaiting`,
        `${sup.returnsApproved} Approved / ${sup.reassignmentsExecuted} Reassigned`,
        `Avg Diff ${sup.avgDifficultyAssigned}`,
        `${sup.penaltiesAssigned} Penalties / ${sup.qcAlarmsReviewed} Alarms`,
      ]);
    });

    teamDirectorySummary.mmPerformances.forEach((mm) => {
      rows.push([
        'Market Managers',
        mm.name,
        mm.title || 'Market Manager',
        mm.dutyShift,
        mm.leaveStatus.replace(/_/g, ' '),
        `${mm.totalApproached} Approached (${mm.contractsCount}C / ${mm.promotionsCount}P)`,
        `${mm.inSourcingPipelineCount} In Sourcing`,
        `${mm.liveCount} LIVE (${mm.conversionRatePercent}% Conv)`,
        `Avg Comm ${mm.avgCommissionRate}%`,
        `${mm.targetProgressPercent}% Quota`,
      ]);
    });

    teamDirectorySummary.dataEntryPerformances.forEach((de) => {
      rows.push([
        'Sourcing Level 1: Data Entry',
        de.name,
        de.title || 'Data Entry Specialist',
        de.dutyShift,
        de.leaveStatus.replace(/_/g, ' '),
        `${de.completedAndLoaded} Loaded (${de.contractsLoadedCount}C / ${de.promotionsLoadedCount}P)`,
        `${de.currentlyLoading} Loading (${de.activeTimerCount} Opened / ${de.awaitingOpenCount} Awaiting)`,
        `${de.revisionRequiredCount} Revisions`,
        `Avg Diff ${de.avgDifficultyHandled}`,
        `${de.totalPerformanceScore} Net Pts (${de.targetProgressPercent}%)`,
      ]);
    });

    teamDirectorySummary.qcPerformances.forEach((qc) => {
      rows.push([
        'Sourcing Level 2: Quality Control',
        qc.name,
        qc.title || 'Quality Control Specialist',
        qc.dutyShift,
        qc.leaveStatus.replace(/_/g, ' '),
        `${qc.setLiveCount} Set LIVE (${qc.auditedCount} Audited)`,
        `${qc.activeTimerCount} Active QC / ${qc.awaitingOpenCount} Awaiting`,
        `${qc.returnedForRevisionCount} Returned (${qc.firstTimePassRate}% Pass)`,
        `Avg Diff ${qc.avgDifficultyHandled}`,
        `${qc.totalPerformanceScore} Net Pts (${qc.slaTurnaroundEfficiency}% SLA)`,
      ]);
    });

    triggerCSVDownload(
      [headers, ...rows],
      `NOW_Head_Full_Team_Performance_${new Date().toISOString().split('T')[0]}.csv`
    );
  };

  // Dynamic context export button
  const handleExportCurrentViewCSV = () => {
    if (activeSubTab === 'team_directory_performance') {
      handleExportFullTeamDirectoryCSV();
    } else if (activeSubTab === 'sourcing_data_entry') {
      handleExportDataEntryCSV();
    } else if (activeSubTab === 'sourcing_qc') {
      handleExportQcCSV();
    } else if (activeSubTab === 'market_managers') {
      handleExportMMCSV();
    } else {
      handleExportAllStaffCSV();
    }
  };

  return (
    <div className="space-y-6">
      {/* Leadership Header Banner (Sleek Light & Dark Obsidian Dual Palette) */}
      <div className="bg-white dark:bg-gradient-to-r dark:from-black dark:via-[#14120e] dark:to-[#1c1913] border border-neutral-200 dark:border-[#c59b27]/40 rounded-3xl p-6 text-neutral-900 dark:text-white shadow-sm dark:shadow-xl relative overflow-hidden">
        {/* Subtle decorative gold light glow in top-right */}
        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#c59b27]/10 blur-2xl pointer-events-none" />

        {/* 4 Big Executive KPI Numbers (Scoped to personal performance for sourcing team members) */}
        {isSourcingMember ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 relative z-10">
            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">
                {currentUser?.role === 'sourcing_qc' ? 'My Set LIVE Deals' : 'My Loaded Deals'}
              </span>
              <div className="text-2xl font-black text-[#8c6910] dark:text-[#dfb746] mt-1 flex items-baseline gap-2">
                <span>
                  {currentUser?.role === 'sourcing_qc'
                    ? myOwnSourcingPerformance?.setLiveCount ?? 0
                    : myOwnSourcingPerformance?.completedAndLoaded ?? 0}
                </span>
                <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                  Target: {currentUser?.monthlyTarget || 8}
                </span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">
                {currentUser?.role === 'sourcing_qc' ? 'My Audited Total' : 'Currently Loading'}
              </span>
              <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-baseline gap-2">
                <span>
                  {currentUser?.role === 'sourcing_qc'
                    ? myOwnSourcingPerformance?.auditedCount ?? 0
                    : myOwnSourcingPerformance?.currentlyLoading ?? 0}
                </span>
                <span className="text-[11px] text-[#8c6910] dark:text-[#dfb746] font-bold">Personal Queue</span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">
                {currentUser?.role === 'sourcing_qc' ? 'QC First-Time Pass' : 'Stop-Sell Actions'}
              </span>
              <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-baseline gap-2">
                <span>
                  {currentUser?.role === 'sourcing_qc'
                    ? `${myOwnSourcingPerformance?.firstTimePassRate ?? 100}%`
                    : myOwnSourcingPerformance?.stopSellActionsHandled ?? 0}
                </span>
                <span className="text-[11px] text-[#8c6910] dark:text-[#dfb746] font-bold">
                  {currentUser?.role === 'sourcing_qc' ? 'Audit Accuracy' : `+${myOwnSourcingPerformance?.stopSellPoints ?? 0} pts`}
                </span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">
                My Net Performance Score
              </span>
              <div className="text-2xl font-black text-[#8c6910] dark:text-[#dfb746] mt-1 flex items-baseline gap-2">
                <span>{myOwnSourcingPerformance?.totalPerformanceScore ?? 0} pts</span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium">
                  {currentUser?.name}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 relative z-10">
            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">Total Approached Deals</span>
              <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-baseline gap-2">
                <span>{totalApproached}</span>
                <span className="text-[11px] font-bold text-[#8c6910] dark:text-[#dfb746]">
                  {totalStandardContracts} Contracts / {totalPromos} Promos
                </span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">Total Back-Office Loaded</span>
              <div className="text-2xl font-black text-[#8c6910] dark:text-[#dfb746] mt-1 flex items-baseline gap-2">
                <span>{totalLoadedBySourcing}</span>
                <span className="text-[11px] font-bold text-[#9a7212] dark:text-[#c59b27]">
                  {totalContractsLoaded} Contracts / {totalPromosLoaded} Promos
                </span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">Quality Controlled & Set LIVE</span>
              <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-baseline gap-2">
                <span>{totalLive} Live</span>
                <span className="text-[11px] text-[#8c6910] dark:text-[#dfb746] font-bold bg-[#c59b27]/15 dark:bg-[#c59b27]/20 px-2 py-0.5 rounded-full border border-[#c59b27]/35">
                  {Math.round((totalLive / (totalApproached || 1)) * 100)}% Conversion
                </span>
              </div>
            </div>

            <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-4 rounded-2xl border border-neutral-200 dark:border-[#c59b27]/25 shadow-xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block font-semibold uppercase tracking-wider">Active Staff Tracked</span>
              <div className="text-2xl font-black text-neutral-900 dark:text-white mt-1 flex items-baseline gap-2">
                <span>{teamMembers.length} Members</span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium">
                  6 MMs + Sourcing Leads
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Involved Shift Swap Requests (Visible on Dashboard for Involved Sourcing Team Members) */}
      {isSourcingMember && (
        <SourcingMemberShiftSwapsCard
          onOpenSwapDesk={() => {
            setAttendanceInitialTab('swaps');
            setShowAttendanceModal(true);
          }}
        />
      )}

      {/* Role Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2 gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {canViewMMFollowUp && (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('market_managers');
                setSelectedStaffMember(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'market_managers'
                  ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <FileSignature className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
              <span>1. Market Managers Follow-Up ({mmPerformances.length})</span>
            </button>
          )}

          {(!isSourcingMember || currentUser?.role === 'sourcing_data_entry' || currentUser?.role === 'stop_sell_duty') && (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('sourcing_data_entry');
                setSelectedStaffMember(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'sourcing_data_entry'
                  ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <Database className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
              <span>
                {isSourcingMember
                  ? `My Data Entry Performance (${currentUser?.name})`
                  : `2. Sourcing: Data Entry (${visibleDataEntryStaff.length})`}
              </span>
            </button>
          )}

          {(!isSourcingMember || currentUser?.role === 'sourcing_qc') && (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('sourcing_qc');
                setSelectedStaffMember(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'sourcing_qc'
                  ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
              <span>
                {isSourcingMember
                  ? `My Quality Control Performance (${currentUser?.name})`
                  : `3. Sourcing: Quality Control (${visibleQcStaff.length})`}
              </span>
            </button>
          )}

          {!isSourcingMember && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('supervision_governance');
                  setSelectedStaffMember(null);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSubTab === 'supervision_governance'
                    ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
                }`}
              >
                <Clock className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                <span>4. Shifts & Leaves Governance (Amer Alnajjar)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('live_contracts');
                  setSelectedStaffMember(null);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSubTab === 'live_contracts'
                    ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
                }`}
              >
                <Radio className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746] animate-pulse" />
                <span>5. Live Contracts & Promos ({totalLive})</span>
              </button>
            </>
          )}

          {isHeadOfContracting && (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('team_directory_performance');
                setSelectedStaffMember(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'team_directory_performance'
                  ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27] shadow-sm font-black'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-transparent'
              }`}
            >
              <Users className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
              <span>6. Team Performance & Numbers ({teamDirectorySummary.totals.totalStaffCount})</span>
            </button>
          )}
        </div>

        {showTeamLeaveSummaryButton && (
          <button
            type="button"
            onClick={() => {
              setTeamLeaveModalInitialView('balances');
              setShowTeamLeaveSummary(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black shadow-xs transition whitespace-nowrap shrink-0 cursor-pointer"
            title="Open comprehensive Team Leave Summary report (Head of Contracting Only)"
          >
            <ClipboardList className="w-4 h-4" />
            <span>Team Leave Summary</span>
          </button>
        )}
      </div>

      {/* Timeframe Filter Bar & Mode Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/25 rounded-2xl p-3.5 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-neutral-800 dark:text-white flex items-center gap-1.5 uppercase tracking-wider">
            <Filter className="w-3.5 h-3.5 text-[#dfb746]" />
            Performance View:
          </span>
          <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-neutral-800 text-xs">
            {(['weekly', 'monthly', 'quarterly'] as LeaderboardTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setLeaderboardTimeframe(tf)}
                className={`px-3 py-1 font-bold rounded-lg transition capitalize cursor-pointer ${
                  leaderboardTimeframe === tf
                    ? 'bg-[#c59b27] text-black shadow-xs font-black'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tf === 'weekly' ? 'Weekly (7 Days)' : tf === 'monthly' ? 'Monthly (Current)' : 'Quarterly (Q4 Review)'}
              </button>
            ))}
          </div>
        </div>

        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#dfb746] animate-pulse" />
          <span>Active Window: <strong className="text-black dark:text-white font-bold capitalize">{leaderboardTimeframe}</strong> scoring (Leaderboard + Difficulty + Minus Points)</span>
        </div>
      </div>

      {/* QC Mistake Alarms for Sourcing Supervision (Youssef & Karim) — hidden on Head Dashboard */}
      {canViewQcMistakeAlarms(currentUser) && qcMistakeAlarms.filter(a => a.status === 'pending_review').length > 0 && (
        <div className="bg-gradient-to-r from-rose-50 via-red-50 to-rose-100/80 dark:from-rose-950/90 dark:via-red-950/70 dark:to-rose-900/50 border-2 border-rose-400 dark:border-rose-600/70 rounded-xl p-4 text-rose-950 dark:text-white shadow-md">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-rose-600 dark:bg-rose-500 text-white font-extrabold text-[11px] uppercase tracking-wider animate-pulse flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  QC Mistake Alarm
                </span>
                <span className="text-xs text-rose-800 dark:text-rose-200 font-bold">
                  {qcMistakeAlarms.filter(a => a.status === 'pending_review').length} Data Entry Error(s) Awaiting Supervision Review
                </span>
              </div>
              <p className="text-xs text-rose-900/80 dark:text-slate-300">
                QC specialists flagged data entry loading errors during quality audit. Sourcing Supervision (Youssef Ahmed & Karim Khamis) can review and assign minus points (-1 to -30) to deduct from staff performance scores.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPenaltyModal(true)}
              className="bg-rose-600 hover:bg-rose-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-md transition flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-rose-100" />
              <span>Review & Assign Minus Points</span>
            </button>
          </div>

          <div className="mt-3 space-y-2 border-t border-rose-200 dark:border-rose-800/60 pt-3">
            {qcMistakeAlarms.filter(a => a.status === 'pending_review').map((alarm) => (
              <div key={alarm.id} className="bg-white/90 dark:bg-slate-900/70 border border-rose-200 dark:border-rose-800/50 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-amber-800 dark:text-amber-300">{alarm.hotelName}</span>
                    <span className="text-slate-600 dark:text-slate-400">({alarm.contractTitle})</span>
                    <span className="text-[10px] bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300 px-1.5 py-0.5 rounded font-mono">
                      Data Entry: <strong>{alarm.dataEntryAgentName}</strong>
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Flagged by:</span> {alarm.flaggedByQcName} &bull; <span className="text-rose-700 dark:text-rose-300 italic font-medium">"{alarm.mistakeRemarks}"</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      resolveQcMistakeAlarm(alarm.id, 'dismissed');
                    }}
                    className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-medium transition cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPenaltyModal(true);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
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

      {/* Management Proactive Resource Planning: Team Absence Forecast Widget */}
      {!isSourcingMember && (
        <TeamAbsenceForecastWidget
          teamMembers={teamMembers}
          leaveRequests={leaveRequests}
          onOpenCalendarView={
            showTeamLeaveSummaryButton
              ? () => {
                  setTeamLeaveModalInitialView('calendar');
                  setShowTeamLeaveSummary(true);
                }
              : undefined
          }
        />
      )}

      {/* Priority Contract Queue (Auto-Sorted by Priority, Task Flags & Deadline Proximity) */}
      {!isSourcingMember && activeSubTab !== 'team_directory_performance' && activeSubTab !== 'live_contracts' && (
        <div
          className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 shadow-xs space-y-3"
          data-testid="head-priority-contract-queue"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-black border border-[#c59b27]/40 text-[#8c6910] dark:text-[#dfb746]">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <span>Priority Contract Queue</span>
                  <span className="text-[10px] font-extrabold bg-[#c59b27]/15 text-[#c59b27] dark:text-[#dfb746] border border-[#c59b27]/30 px-2 py-0.5 rounded-full tabular-nums">
                    {sortedPriorityContracts.length} Deals
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Auto-sorted by default to keep urgent, high-priority, flash-sale, and nearest-deadline contracts pinned at the top.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-neutral-800 text-[11px]">
                {([
                  { key: 'active', label: 'Active Queue' },
                  { key: 'urgent', label: 'Urgent / High' },
                  { key: 'all', label: 'All Deals' },
                ] as const).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPriorityQueueFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                      priorityQueueFilter === tab.key
                        ? 'bg-[#c59b27] text-black font-black shadow-xs'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl px-2.5 py-1.5 text-[11px]">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#dfb746] shrink-0" />
                <select
                  aria-label="Sort priority contract queue"
                  value={headSortMode}
                  onChange={(e) => setHeadSortMode(e.target.value as PipelineSortMode)}
                  className="bg-transparent font-bold text-neutral-800 dark:text-neutral-200 focus:outline-hidden cursor-pointer"
                >
                  <option value="auto_priority">Auto Priority (Urgency + Deadline)</option>
                  <option value="priority">Priority Tier (Urgent First)</option>
                  <option value="deadline">Nearest Deadline</option>
                  <option value="date">Latest Updated</option>
                  <option value="hotel">Hotel Name (A-Z)</option>
                </select>
              </label>
            </div>
          </div>

          {displayedPriorityContracts.length === 0 ? (
            <div className="text-center py-6 text-xs text-neutral-400 bg-neutral-50 dark:bg-black/40 rounded-xl border border-neutral-200 dark:border-neutral-800">
              No contracts match the selected priority queue filter.
            </div>
          ) : (
            <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-black text-[10px] uppercase tracking-wider font-extrabold text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                    <th className="py-2 px-3 whitespace-nowrap">Priority</th>
                    <th className="py-2 px-3">Hotel &amp; Contract</th>
                    <th className="py-2 px-3 whitespace-nowrap">MM Owner</th>
                    <th className="py-2 px-3 whitespace-nowrap">Stage &amp; Sourcing</th>
                    <th className="py-2 px-3 whitespace-nowrap">Deadline</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {displayedPriorityContracts.map((item) => {
                    const urgencyScore = getContractUrgencyScore(item);
                    const daysLeft = getContractDeadlineDays(item);
                    const priorityBadgeClass =
                      item.priority === 'urgent'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                        : item.priority === 'high'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                        : item.priority === 'medium'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                        : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700';

                    return (
                      <tr
                        key={item.id}
                        data-testid="head-priority-row"
                        data-priority={item.priority}
                        className="hover:bg-neutral-50 dark:hover:bg-black/60 transition"
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${priorityBadgeClass}`}>
                              {item.priority}
                            </span>
                            <span className="text-[10px] text-neutral-400 font-mono tabular-nums" title="Auto-priority urgency score">
                              {urgencyScore}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 min-w-[220px]">
                          <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{item.hotelName}</span>
                            {item.taskFlag?.label && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#c59b27]/20 text-[#c59b27] dark:text-[#dfb746] border border-[#c59b27]/30 font-bold">
                                {item.taskFlag.label}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate max-w-xs">
                            {item.title} &bull; {item.destinationCity}, {item.destinationCountry}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-neutral-800 dark:text-neutral-200">
                          {item.contractingOwner || item.approachedBy}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200">
                            {item.stage.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[10px] text-neutral-500">
                            {item.sourcingQcAgent
                              ? `QC: ${item.sourcingQcAgent}`
                              : item.sourcingDataEntryAgent
                              ? `DE: ${item.sourcingDataEntryAgent}`
                              : 'Unassigned'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                          {daysLeft === 9999 ? (
                            <span className="text-neutral-400 text-[11px]">Open</span>
                          ) : daysLeft < 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-black text-[11px]">
                              {Math.abs(daysLeft)}d Overdue
                            </span>
                          ) : (
                            <span
                              className={`font-bold text-[11px] ${
                                daysLeft <= 7
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-neutral-600 dark:text-neutral-300'
                              }`}
                            >
                              {daysLeft}d left
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectContract(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-black hover:bg-[#c59b27] text-[#8c6910] dark:text-[#dfb746] hover:text-black border border-[#c59b27]/40 font-bold text-[11px] transition whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Open Dossier
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {sortedPriorityContracts.length > 8 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllPriorityQueue((prev) => !prev)}
                className="text-xs font-bold text-[#c59b27] hover:text-[#dfb746] cursor-pointer"
              >
                {showAllPriorityQueue
                  ? 'Show Top 8 Priority Contracts'
                  : `View All ${sortedPriorityContracts.length} Sorted Contracts`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: MARKET MANAGERS PERFORMANCE */}
      {activeSubTab === 'market_managers' && canViewMMFollowUp && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-900 dark:text-white shadow-xs">
            <div className="space-y-1">
              <span className="font-extrabold text-[#8c6910] dark:text-[#dfb746] flex items-center gap-1.5 uppercase tracking-wider text-xs">
                <FileSignature className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                Market Managers Missions & Follow-Up (Worldwide & UAE):
              </span>
              <p className="text-neutral-600 dark:text-neutral-300 text-[11px] max-w-3xl leading-relaxed">
                Primary missions: Approach <strong>Contracts</strong> (Annual FIT & renewals) and <strong>Promotions</strong> (Flash sales, Early Bird, Stay-Pay) from hotels all over the world including UAE, and assign to Sourcing for Back-Office loading.
                <span className="block mt-0.5 text-neutral-500 dark:text-neutral-400 font-medium">
                  Note: Tracking is strictly based on the numbers of contracts & promotions approached.
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canAccessMMTracker() && (
                <button
                  type="button"
                  onClick={() => setShowMMTrackerModal(true)}
                  className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black px-3 py-1.5 rounded-xl text-xs font-black shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                  title="Open Market Managers Performance Tracker Report"
                >
                  <Briefcase className="w-3.5 h-3.5 text-black" />
                  <span>Open MM Tracker Report</span>
                </button>
              )}
              <span className="text-[11px] font-black bg-[#c59b27] text-black px-3 py-1 rounded-full">
                6 Active Market Managers
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {mmPerformances.map((mm) => {
              const fullMember = teamMembers.find((m) => m.id === mm.memberId);

              return (
                <div
                  key={mm.memberId}
                  className="bg-white dark:bg-[#111113] rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div>
                    {/* Header with Avatar & Title */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <StaffAvatar name={mm.name} role="contracting" size="lg" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                              {mm.name}
                            </h3>
                            <span className="text-[10px] font-bold bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] px-2 py-0.5 rounded-full border border-[#c59b27]/40">
                              Market Manager
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-[#8c6910] dark:text-[#dfb746] uppercase tracking-wider">
                              Assigned Countries:
                            </span>
                            <span className="text-xs text-neutral-700 dark:text-neutral-200 font-medium leading-relaxed">
                              {fullMember?.assignedCountries?.join(', ') || 'Global & Assigned Markets'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                        className="text-xs text-[#c59b27] hover:text-[#dfb746] font-bold flex items-center gap-1 shrink-0"
                      >
                        <span>Drill Down</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stats Matrix: Contracts, Promotions, Sourcing Handover */}
                    <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Contracts Approached</span>
                        <div className="text-lg font-black text-[#dfb746] mt-0.5">
                          {mm.contractsCount} Contracts
                        </div>
                        <span className="text-[10px] text-neutral-400">
                          Annual FIT & Renewals
                        </span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Promotions Approached</span>
                        <div className="text-lg font-black text-[#c59b27] mt-0.5">
                          {mm.promotionsCount} Promos
                        </div>
                        <span className="text-[10px] text-neutral-400">
                          Flash & Stay-Pay
                        </span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Sourcing & Live</span>
                        <div className="text-lg font-black text-neutral-900 dark:text-white mt-0.5">
                          {mm.liveCount} LIVE
                        </div>
                        <span className="text-[10px] text-neutral-400">
                          {mm.inSourcingPipelineCount} In Sourcing Queue
                        </span>
                      </div>
                    </div>

                    {/* Monthly Target Progress */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1">
                          <Target className="w-3.5 h-3.5 text-[#dfb746]" />
                          Monthly Acquisition Quota:
                        </span>
                        <span className="font-bold text-neutral-900 dark:text-white">
                          {mm.totalApproached} / {fullMember?.monthlyTarget || 6} ({mm.targetProgressPercent}%)
                        </span>
                      </div>
                      <div className="w-full bg-neutral-100 dark:bg-neutral-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] h-full rounded-full transition-all duration-300"
                          style={{ width: `${mm.targetProgressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer quick action */}
                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs">
                    <span className="text-neutral-500">
                      Handover: {mm.inSourcingPipelineCount} items in Sourcing
                    </span>
                    <button
                      type="button"
                      onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                      className="text-xs px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-[#c59b27] dark:bg-black dark:hover:bg-neutral-900 text-[#8c6910] hover:text-black dark:text-[#dfb746] border border-[#c59b27]/40 font-bold transition cursor-pointer"
                    >
                      View Deals List
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: SOURCING DATA ENTRY STAFF PERFORMANCE */}
      {activeSubTab === 'sourcing_data_entry' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-900 dark:text-white shadow-xs">
            <div className="space-y-1">
              <span className="font-extrabold text-[#8c6910] dark:text-[#dfb746] flex items-center gap-1.5 uppercase tracking-wider text-xs">
                <Database className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                Sourcing Team &bull; Level 1 Data Entry Loading Follow-Up:
              </span>
              <p className="text-neutral-600 dark:text-neutral-300 text-[11px] max-w-3xl leading-relaxed">
                Follow up the loading process for each staff member: monitor how many <strong>contracts</strong> and <strong>promotions</strong> each data entry specialist has loaded into the back-office, how many are currently in progress, and their monthly loading quota performance.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black bg-[#c59b27] text-black px-3 py-1 rounded-full">
                Level 1 Maker Team
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visibleDataEntryStaff.map((staff) => {
              const fullMember = teamMembers.find((m) => m.id === staff.memberId);

              return (
                <div
                  key={staff.memberId}
                  className="bg-white dark:bg-[#111113] rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <StaffAvatar name={staff.name} role="sourcing_data_entry" size="lg" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                              {staff.name}
                            </h3>
                            <span className="text-[10px] font-bold bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] px-2 py-0.5 rounded-full border border-[#c59b27]/40">
                              Level 1: Data Entry
                            </span>
                            {staff.isTopAchiever && (
                              <span className="text-[10px] font-black bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-0.5">
                                🏆 Top Achiever ({staff.totalPerformanceScore} pts)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-500 mt-0.5">{staff.title}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                        className="text-xs text-[#c59b27] hover:text-[#dfb746] font-bold flex items-center gap-1"
                      >
                        <span>Inspect Loading</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stats Matrix: Loaded Breakdown vs Active Loading */}
                    <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Loaded into Back-Office</span>
                        <div className="text-lg font-black text-[#dfb746] mt-0.5">
                          {staff.completedAndLoaded} Loaded
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                          {staff.contractsLoadedCount} Contracts &bull; {staff.promotionsLoadedCount} Promos
                        </span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Currently Loading</span>
                        <div className="text-lg font-black text-[#c59b27] mt-0.5">
                          {staff.currentlyLoading} Active
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                          {staff.contractsLoadingCount} Contracts &bull; {staff.promotionsLoadingCount} Promos
                        </span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Revisions Flagged</span>
                        <div className={`text-lg font-black mt-0.5 ${staff.revisionRequiredCount > 0 ? 'text-rose-500 dark:text-rose-400' : 'text-neutral-800 dark:text-white'}`}>
                          {staff.revisionRequiredCount} Flagged
                        </div>
                        <span className="text-[10px] text-neutral-400">Returned by QC</span>
                      </div>
                    </div>

                    {/* Visual Breakdown of Plus vs Minus Points Contributing to Net Score */}
                    <div className="mt-3.5 p-3.5 rounded-2xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                          <Award className="w-3.5 h-3.5 text-[#dfb746]" />
                          <span>Net Score Points Breakdown</span>
                        </span>
                        <span className="font-black text-xs px-3 py-0.5 rounded-full bg-[#c59b27] text-black shadow-xs">
                          {staff.totalPerformanceScore} Net Pts
                        </span>
                      </div>

                      {/* Formula Breakdown Tags */}
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-center font-bold">
                        <div className="bg-white dark:bg-black text-[#8c6910] dark:text-[#dfb746] p-2 rounded-xl border border-neutral-200 dark:border-[#c59b27]/30">
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Diff Points</span>
                          +{staff.totalDifficultyPoints} pts
                        </div>
                        <div className="bg-white dark:bg-black text-neutral-900 dark:text-white p-2 rounded-xl border border-neutral-200 dark:border-neutral-800">
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Stop-Sell</span>
                          +{staff.stopSellPoints} pts
                        </div>
                        <div className={`p-2 rounded-xl border ${
                          staff.penaltiesTotal > 0
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 font-black'
                            : 'bg-white dark:bg-black text-neutral-500 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800'
                        }`}>
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Minus Points</span>
                          {staff.penaltiesTotal > 0 ? `-${staff.penaltiesTotal} pts` : '0 pts'}
                        </div>
                      </div>

                      {/* Visual Meter Bar: Plus vs Minus ratio */}
                      <div className="w-full bg-neutral-200 dark:bg-neutral-800 h-2 rounded-full overflow-hidden flex">
                        <div 
                          className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] h-full"
                          style={{ 
                            width: `${Math.max(5, Math.min(100, ((staff.totalDifficultyPoints + staff.stopSellPoints) / Math.max(1, (staff.totalDifficultyPoints + staff.stopSellPoints + staff.penaltiesTotal))) * 100))}%` 
                          }}
                          title={`+${staff.totalDifficultyPoints + staff.stopSellPoints} Positive Points`}
                        />
                        {staff.penaltiesTotal > 0 && (
                          <div 
                            className="bg-rose-500 h-full"
                            style={{ 
                              width: `${Math.max(5, Math.min(100, (staff.penaltiesTotal / Math.max(1, (staff.totalDifficultyPoints + staff.stopSellPoints + staff.penaltiesTotal))) * 100))}%` 
                            }}
                            title={`-${staff.penaltiesTotal} Minus Points Deducted`}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-neutral-500 dark:text-neutral-400 font-mono">
                        <span className="text-[#8c6910] dark:text-[#dfb746] font-bold">+{(staff.totalDifficultyPoints + staff.stopSellPoints)} gross points</span>
                        <span className="text-rose-600 dark:text-rose-400 font-bold">{staff.penaltiesTotal > 0 ? `-${staff.penaltiesTotal} deducted` : 'No penalties'}</span>
                      </div>
                    </div>

                    {/* Target Progress Bar */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1">
                          <Target className="w-3.5 h-3.5 text-[#dfb746]" />
                          Monthly Loading Target:
                        </span>
                        <span className="font-bold text-neutral-900 dark:text-white">
                          {staff.completedAndLoaded} / {fullMember?.monthlyTarget || 8} ({staff.targetProgressPercent}%)
                        </span>
                      </div>
                      <div className="w-full bg-neutral-100 dark:bg-neutral-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] h-full rounded-full transition-all duration-300"
                          style={{ width: `${staff.targetProgressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs">
                    <span className="text-neutral-500">
                      Loading Velocity: ~3.4 hrs turnaround
                    </span>
                    <button
                      type="button"
                      onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                      className="text-xs px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-[#c59b27] dark:bg-black dark:hover:bg-neutral-900 text-[#8c6910] hover:text-black dark:text-[#dfb746] border border-[#c59b27]/40 font-bold transition cursor-pointer"
                    >
                      View Assigned Contracts
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: SOURCING QUALITY CONTROL AUDIT LEADS */}
      {activeSubTab === 'sourcing_qc' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-900 dark:text-white shadow-xs">
            <div className="space-y-1">
              <span className="font-extrabold text-[#8c6910] dark:text-[#dfb746] flex items-center gap-1.5 uppercase tracking-wider text-xs">
                <ShieldCheck className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                Sourcing Team &bull; Level 2 Quality Control Leads Follow-Up:
              </span>
              <p className="text-neutral-600 dark:text-neutral-300 text-[11px] max-w-3xl leading-relaxed">
                Follow up the Quality Control leads (the second filter): auditing accuracy against signed contracts, verifying all 5 checklist verification points, and setting contracts LIVE on the booking platform.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black bg-[#c59b27] text-black px-3 py-1 rounded-full">
                Level 2 Checker Team
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visibleQcStaff.map((qc) => {
              const fullMember = teamMembers.find((m) => m.id === qc.memberId);

              return (
                <div
                  key={qc.memberId}
                  className="bg-white dark:bg-[#111113] rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <StaffAvatar name={qc.name} role="sourcing_qc" size="lg" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                              {qc.name}
                            </h3>
                            <span className="text-[10px] font-bold bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] px-2 py-0.5 rounded-full border border-[#c59b27]/40">
                              Level 2: QC Lead
                            </span>
                            {qc.isTopAchiever && (
                              <span className="text-[10px] font-black bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-0.5">
                                🏆 Top Achiever ({qc.totalPerformanceScore} pts)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-500 mt-0.5">{qc.title}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                        className="text-xs text-[#c59b27] hover:text-[#dfb746] font-bold flex items-center gap-1"
                      >
                        <span>Audit Log</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stats Matrix */}
                    <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Set LIVE on Platform</span>
                        <div className="text-lg font-black text-[#dfb746] mt-0.5">
                          {qc.setLiveCount} Live
                        </div>
                        <span className="text-[10px] text-neutral-400">Approved Bookable</span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">Returned for Revision</span>
                        <div className="text-lg font-black text-rose-500 dark:text-rose-400 mt-0.5">
                          {qc.returnedForRevisionCount} Flagged
                        </div>
                        <span className="text-[10px] text-neutral-400">Mistakes prevented</span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-black p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] text-neutral-500 block">QC First-Time Pass Rate</span>
                        <div className="text-lg font-black text-neutral-900 dark:text-white mt-0.5">
                          {qc.firstTimePassRate}%
                        </div>
                        <span className="text-[10px] text-neutral-400">Audit accuracy</span>
                      </div>
                    </div>

                    {/* Visual Breakdown of Plus vs Minus Points Contributing to Net Score */}
                    <div className="mt-3.5 p-3.5 rounded-2xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-[#c59b27]/30 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                          <Award className="w-3.5 h-3.5 text-[#dfb746]" />
                          <span>Net Score Points Breakdown</span>
                        </span>
                        <span className="font-black text-xs px-3 py-0.5 rounded-full bg-[#c59b27] text-black shadow-xs">
                          {qc.totalPerformanceScore} Net Pts
                        </span>
                      </div>

                      {/* Formula Breakdown Tags */}
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-center font-bold">
                        <div className="bg-white dark:bg-black text-[#8c6910] dark:text-[#dfb746] p-2 rounded-xl border border-neutral-200 dark:border-[#c59b27]/30">
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Diff Points</span>
                          +{qc.totalDifficultyPoints} pts
                        </div>
                        <div className="bg-white dark:bg-black text-neutral-900 dark:text-white p-2 rounded-xl border border-neutral-200 dark:border-neutral-800">
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Stop-Sell</span>
                          +{qc.stopSellPoints} pts
                        </div>
                        <div className={`p-2 rounded-xl border ${
                          qc.penaltiesTotal > 0
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 font-black'
                            : 'bg-white dark:bg-black text-neutral-500 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800'
                        }`}>
                          <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 font-normal">Minus Points</span>
                          {qc.penaltiesTotal > 0 ? `-${qc.penaltiesTotal} pts` : '0 pts'}
                        </div>
                      </div>

                      {/* Visual Meter Bar: Plus vs Minus ratio */}
                      <div className="w-full bg-neutral-200 dark:bg-neutral-800 h-2 rounded-full overflow-hidden flex">
                        <div 
                          className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] h-full"
                          style={{ 
                            width: `${Math.max(5, Math.min(100, ((qc.totalDifficultyPoints + qc.stopSellPoints) / Math.max(1, (qc.totalDifficultyPoints + qc.stopSellPoints + qc.penaltiesTotal))) * 100))}%` 
                          }}
                          title={`+${qc.totalDifficultyPoints + qc.stopSellPoints} Positive Points`}
                        />
                        {qc.penaltiesTotal > 0 && (
                          <div 
                            className="bg-rose-500 h-full"
                            style={{ 
                              width: `${Math.max(5, Math.min(100, (qc.penaltiesTotal / Math.max(1, (qc.totalDifficultyPoints + qc.stopSellPoints + qc.penaltiesTotal))) * 100))}%` 
                            }}
                            title={`-${qc.penaltiesTotal} Minus Points Deducted`}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-neutral-500 dark:text-neutral-400 font-mono">
                        <span className="text-[#8c6910] dark:text-[#dfb746] font-bold">+{(qc.totalDifficultyPoints + qc.stopSellPoints)} gross points</span>
                        <span className="text-rose-600 dark:text-rose-400 font-bold">{qc.penaltiesTotal > 0 ? `-${qc.penaltiesTotal} deducted` : 'No penalties'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs">
                    <span className="text-neutral-500">
                      Audited {qc.auditedCount} contracts this period
                    </span>
                    <button
                      type="button"
                      onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                      className="text-xs px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-[#c59b27] dark:bg-black dark:hover:bg-neutral-900 text-[#8c6910] hover:text-black dark:text-[#dfb746] border border-[#c59b27]/40 font-bold transition cursor-pointer"
                    >
                      View Audited Contracts
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 4: EXECUTIVE GOVERNANCE - SHIFTS & LEAVES (SUPERVISED BY AMER ALNAJJAR) */}
      {activeSubTab === 'supervision_governance' && !isSourcingMember && (
        <div className="space-y-5">
          {/* Executive Hierarchy Header */}
          <div className="bg-white dark:bg-gradient-to-r dark:from-black dark:via-[#14120e] dark:to-black border border-neutral-200 dark:border-[#c59b27]/40 rounded-2xl p-5 text-neutral-900 dark:text-white shadow-sm dark:shadow-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="bg-[#c59b27]/15 dark:bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                  Amer Alnajjar &bull; Head of Contracting
                </span>
                <span className="text-xs text-[#8c6910] dark:text-[#dfb746]/90 font-medium">Executive Staff Governance</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {showTeamLeaveSummaryButton && (
                  <button
                    type="button"
                    onClick={() => setShowTeamLeaveSummary(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>Open Team Leave Summary Report</span>
                  </button>
                )}
                <span className="text-xs font-mono bg-amber-50 dark:bg-[#1c1913] text-[#8c6910] dark:text-[#dfb746] px-2.5 py-1 rounded-md border border-[#c59b27]/35">
                  amer.alnajjar@nowworld.com
                </span>
              </div>
            </div>

            <h3 className="text-lg font-black text-neutral-900 dark:text-white tracking-tight">
              Executive Shifts Starting & Leave Supervision
            </h3>

            <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-3xl leading-relaxed">
              <strong className="text-neutral-900 dark:text-white">Supervisory Structure:</strong> Youssef Ahmed &amp; Karim Khamis handle the shift starting time and leave schedule for the <strong className="text-[#8c6910] dark:text-[#dfb746]">Sourcing team only</strong> ({teamDirectorySummary.totals.dataEntryCount} Data Entry Specialists + {teamDirectorySummary.totals.qcCount} Quality Control Specialists). The <strong className="text-neutral-900 dark:text-white">6 Market Managers</strong> and <strong className="text-neutral-900 dark:text-white">Sourcing Leadership (Youssef Ahmed &amp; Karim Khamis)</strong> are supervised directly by <strong className="text-[#8c6910] dark:text-[#dfb746]">Amer Alnajjar (Head of Contracting)</strong>. Standard shift window: <strong className="text-[#8c6910] dark:text-[#dfb746]">08:30 AM &ndash; 17:30</strong> with <strong className="text-neutral-900 dark:text-white">1 Hour Break Included</strong>.
            </p>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-200 dark:border-[#c59b27]/20 mt-3">
              <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-2.5 rounded-xl border border-neutral-200 dark:border-[#c59b27]/25">
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-medium">Market Managers</span>
                <span className="text-lg font-black text-neutral-900 dark:text-white">6 Members</span>
              </div>
              <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-2.5 rounded-xl border border-neutral-200 dark:border-[#c59b27]/25">
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-medium">Sourcing Leadership</span>
                <span className="text-lg font-black text-[#8c6910] dark:text-[#dfb746]">2 Leads (Youssef & Karim)</span>
              </div>
              <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-2.5 rounded-xl border border-neutral-200 dark:border-[#c59b27]/25">
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-medium">Active On Duty</span>
                <span className="text-lg font-black text-[#8c6910] dark:text-[#dfb746]">
                  {supervisedExecutiveStaff.filter((s) => !s.leaveStatus || s.leaveStatus === 'active_duty').length} Active
                </span>
              </div>
              <div className="bg-neutral-50 dark:bg-[#0a0a0c]/80 p-2.5 rounded-xl border border-neutral-200 dark:border-[#c59b27]/25">
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-medium">On Leave / Vacation</span>
                <span className="text-lg font-black text-neutral-700 dark:text-neutral-300">
                  {supervisedExecutiveStaff.filter((s) => s.leaveStatus && s.leaveStatus !== 'active_duty').length} Staff
                </span>
              </div>
            </div>
          </div>

          {/* Form to Update Shifts & Leaves for Supervised Staff */}
          <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <h4 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#c59b27]" />
                  <span>Update Shift Starting Time & Leave Status</span>
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Direct supervisory action by Amer Alnajjar for Market Managers, Youssef Ahmed & Karim Khamis.
                </p>
              </div>

              {govSuccessMsg && (
                <span className="text-xs font-bold text-black bg-gradient-to-r from-[#dfb746] to-[#c59b27] px-3 py-1 rounded-md border border-[#c59b27] shadow-sm animate-in fade-in">
                  {govSuccessMsg}
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedGovMemberId) return;
                updateStaffShiftSchedule(selectedGovMemberId, govShiftStartTime, govShiftName);
                updateStaffLeave(
                  selectedGovMemberId, 
                  govLeaveStatus, 
                  govLeaveStartDate || undefined,
                  govLeaveEndDate || undefined, 
                  govLeavePeriod
                );
                setGovSuccessMsg('Executive duty schedule & leave successfully updated by Amer Alnajjar.');
                setTimeout(() => setGovSuccessMsg(''), 3500);
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    Select Supervised Staff Member:
                  </label>
                  <select
                    value={selectedGovMemberId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedGovMemberId(id);
                      const m = teamMembers.find((item) => item.id === id);
                      if (m) {
                        setGovShiftStartTime(m.shiftStartTime || '08:30 AM');
                        setGovShiftName(m.dutyShift || '08:30 - 17:30 (1 Hour Break Included)');
                        setGovLeaveStatus((m.leaveStatus as any) || 'active_duty');
                        if (m.leavePeriod) setGovLeavePeriod(m.leavePeriod as LeavePeriodOption);
                      }
                    }}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2.5 text-xs text-neutral-900 dark:text-white font-medium focus:ring-1 focus:ring-[#c59b27] focus:outline-hidden"
                  >
                    <optgroup label="Sourcing Leadership (2)">
                      {sourcingLeads.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} - {m.title}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="The 6 Market Managers">
                      {marketManagers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} - {m.region}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    Shift Starting Time:
                  </label>
                  <select
                    value={govShiftStartTime}
                    onChange={(e) => setGovShiftStartTime(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2.5 text-xs text-neutral-900 dark:text-white font-medium focus:ring-1 focus:ring-[#c59b27] focus:outline-hidden"
                  >
                    <option value="08:30 AM">08:30 AM – 17:30 (MM & Sourcing Supervision · 1h Break)</option>
                    <option value="09:00 AM">09:00 AM – 18:00 (European Shift · 1h Break)</option>
                    <option value="01:00 PM">01:00 PM – 22:00 (Late Sourcing Shift · 1h Break)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    Duty / Leave Status:
                  </label>
                  <select
                    value={govLeaveStatus}
                    onChange={(e) => setGovLeaveStatus(e.target.value as any)}
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2.5 text-xs text-neutral-900 dark:text-white font-medium focus:ring-1 focus:ring-[#c59b27] focus:outline-hidden"
                  >
                    <option value="active_duty">Active On Duty</option>
                    <option value="short_leave">Short Leave (1-3 days)</option>
                    <option value="yearly_vacation">Yearly Annual Vacation</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    Leave Period Possibility:
                  </label>
                  <select
                    value={govLeavePeriod}
                    onChange={(e) => setGovLeavePeriod(e.target.value as LeavePeriodOption)}
                    aria-label="Select leave period duration"
                    className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2.5 text-xs text-neutral-900 dark:text-white font-medium focus:ring-1 focus:ring-[#c59b27] focus:outline-hidden"
                  >
                    {LEAVE_PERIOD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {govLeaveStatus !== 'active_duty' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                      Leave Start Date:
                    </label>
                    <input
                      type="date"
                      value={govLeaveStartDate}
                      onChange={(e) => setGovLeaveStartDate(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2 text-xs text-neutral-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                      Expected Return Date:
                    </label>
                    <input
                      type="date"
                      value={govLeaveEndDate}
                      onChange={(e) => setGovLeaveEndDate(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg p-2 text-xs text-neutral-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <span className="text-[11px] text-neutral-500">
                  Supervisor authorization recorded under Amer Alnajjar.
                </span>

                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black rounded-lg flex items-center gap-1.5 shadow-sm transition active:scale-98"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Schedule & Leave Record</span>
                </button>
              </div>
            </form>
          </div>

          {/* Head of Contracting Exclusive: Remaining Leave Balance Configuration for Entire Team */}
          <TeamLeaveBalanceEditor />

          {/* Grid of the 8 Supervised Staff */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#c59b27]" />
                Amer Alnajjar Direct Supervision Pool (6 Market Managers + Youssef Ahmed & Karim Khamis)
              </h4>
              <span className="text-xs text-[#dfb746] font-bold">8 Members</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {supervisedExecutiveStaff.map((m) => {
                const isSelected = selectedGovMemberId === m.id;
                const isLead = m.role === 'sourcing_leadership';

                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setSelectedGovMemberId(m.id);
                      setGovShiftStartTime(m.shiftStartTime || '08:30 AM');
                      setGovShiftName(m.dutyShift || '08:30 - 17:30 (1 Hour Break Included)');
                      setGovLeaveStatus((m.leaveStatus as any) || 'active_duty');
                    }}
                    className={`rounded-xl p-4 border transition cursor-pointer flex flex-col justify-between gap-3 shadow-sm hover:shadow-md ${
                      isSelected
                        ? 'border-[#c59b27] ring-2 ring-[#c59b27]/30 bg-amber-50 dark:bg-black text-neutral-900 dark:text-white'
                        : 'bg-white dark:bg-[#111113] border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <StaffAvatar name={m.name} role={m.role} size="md" />
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                          isLead
                            ? 'bg-[#c59b27]/15 dark:bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/35'
                            : 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40 dark:border-neutral-700'
                        }`}>
                          {isLead ? 'Sourcing Lead' : 'Market Manager'}
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <strong className="text-xs font-black text-neutral-900 dark:text-white block">
                          {m.name}
                        </strong>
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block truncate">
                          {m.email}
                        </span>
                        <span className="text-[10px] text-neutral-400 dark:text-neutral-500 block mt-1 line-clamp-1">
                          {m.assignedCountries ? `Assigned Markets: ${m.assignedCountries.join(', ')}` : m.title}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-neutral-400 block">Shift Window (1h Break):</span>
                        <span className="font-mono text-[#c59b27] dark:text-[#dfb746] font-bold text-xs">
                          {m.dutyShift && m.dutyShift.includes('17:30') ? m.dutyShift : `${m.shiftStartTime || '08:30 AM'} – 17:30`}
                        </span>
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        m.leaveStatus === 'yearly_vacation'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : m.leaveStatus === 'short_leave'
                          ? 'bg-[#c59b27]/15 dark:bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/35'
                          : 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40'
                      }`}>
                        {m.leaveStatus ? m.leaveStatus.replace(/_/g, ' ') : 'Active Duty'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5. Live Contracts & Promotions Executive Section */}
      {activeSubTab === 'live_contracts' && !isSourcingMember && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div>
              <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#dfb746] animate-pulse" />
                Live Contracts & Promotions Directory &bull; Full Portfolio
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                All bookable contracts and promotions active on the platform with MM owner, destination, validity countdown, and sourcing verification.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLiveContractsModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-extrabold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Full Screen Executive Desk</span>
            </button>
          </div>

          <div className="space-y-3">
            {sortContracts(
              contracts.filter((c) => c.stage === 'live_on_platform' || Boolean(c.setLiveDate)),
              headSortMode
            ).map((item) => {
                const validity = calculateContractValidity(item.validFrom, item.validTo);
                const owner = item.contractingOwner || item.approachedBy || 'Market Manager';

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/25 hover:border-[#c59b27]/60 rounded-2xl p-4 sm:p-5 transition shadow-xs flex flex-col gap-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                            <span>{item.hotelName}</span>
                            <span className="text-amber-400 text-xs">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
                          </h4>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                            item.contractType.includes('promo') || item.contractType.includes('flash')
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                          }`}>
                            {item.contractType.replace(/_/g, ' ').toUpperCase()}
                          </span>
                          <span className="text-[10px] bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] font-bold px-2 py-0.5 rounded-full border border-[#c59b27]/40 flex items-center gap-1">
                            <Radio className="w-2.5 h-2.5 animate-pulse" />
                            <span>LIVE</span>
                          </span>
                          {item.discountPercentage && item.discountPercentage > 0 && (
                            <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 font-extrabold px-2 py-0.5 rounded-full border border-rose-300 dark:border-rose-800">
                              {item.discountPercentage}% OFF
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 font-medium">
                          {item.title}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className={`px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${validity.badgeClass}`}>
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{validity.statusLabel}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectContract(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-extrabold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open Dossier</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-2.5 px-3.5 bg-neutral-50 dark:bg-black/50 border border-neutral-200 dark:border-neutral-800/80 rounded-xl text-xs">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block">MM Owner</span>
                        <span className="font-bold text-[#c59b27] dark:text-[#dfb746] flex items-center gap-1 mt-0.5 truncate">
                          <User className="w-3 h-3 shrink-0" />
                          <span className="truncate">{owner}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block">Destination</span>
                        <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
                          <span className="truncate">{item.destinationCity}, {item.destinationCountry}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block">Validity Window</span>
                        <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1 mt-0.5 truncate">
                          <Calendar className="w-3 h-3 text-neutral-400 shrink-0" />
                          <span className="truncate">{validity.formattedRange}</span>
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block">Sourcing Trail</span>
                        <span className="font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1 mt-0.5 truncate">
                          <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span className="truncate">Loaded & QC Passed</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* 6. Head of Contracting Exclusive: Full Team Performance & Numbers Directory */}
      {activeSubTab === 'team_directory_performance' && isHeadOfContracting && (
        <div className="space-y-5" data-testid="head-team-performance-directory">
          {/* Executive Directory Header & Controls */}
          <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#dfb746]" />
                  <span>Full Team Performance &amp; Numbers Directory (Head Exclusive)</span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Consolidated numerical performance overview across Sourcing Supervision, Market Managers, Sourcing Level 1 Data Entry, and Sourcing Level 2 Quality Control.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportFullTeamDirectoryCSV}
                className="px-3.5 py-2 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-black text-xs transition flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Full Team CSV</span>
              </button>
            </div>

            {/* Totals KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Total Staff</span>
                <span className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
                  {teamDirectorySummary.totals.totalStaffCount}
                </span>
              </div>
              <div className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Sourcing Supervision</span>
                <span className="text-lg font-black text-[#c59b27] dark:text-[#dfb746] tabular-nums">
                  {teamDirectorySummary.totals.supervisionCount} Leads
                </span>
              </div>
              <div className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Market Managers</span>
                <span className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
                  {teamDirectorySummary.totals.mmCount} MMs
                </span>
              </div>
              <div className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Level 1 Data Entry</span>
                <span className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
                  {teamDirectorySummary.totals.dataEntryCount} Specialists
                </span>
              </div>
              <div className="bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Level 2 Quality Control</span>
                <span className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
                  {teamDirectorySummary.totals.qcCount} Specialists
                </span>
              </div>
            </div>

            {/* Department Filters & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { key: 'all', label: `All Teams (${teamDirectorySummary.totals.totalStaffCount})` },
                  { key: 'sourcing_leadership', label: `Sourcing Supervision (${teamDirectorySummary.totals.supervisionCount})` },
                  { key: 'contracting', label: `Market Managers (${teamDirectorySummary.totals.mmCount})` },
                  { key: 'sourcing_data_entry', label: `Data Entry (${teamDirectorySummary.totals.dataEntryCount})` },
                  { key: 'sourcing_qc', label: `Quality Control (${teamDirectorySummary.totals.qcCount})` },
                ] as const).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setTeamDirRoleFilter(pill.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      teamDirRoleFilter === pill.key
                        ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]'
                        : 'bg-neutral-100 dark:bg-black/60 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teamDirSearch}
                  onChange={(e) => setTeamDirSearch(e.target.value)}
                  placeholder="Filter staff by name, title, or market..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-hidden focus:ring-1 focus:ring-[#c59b27]"
                />
              </div>
            </div>
          </div>

          {(() => {
            const q = teamDirSearch.trim().toLowerCase();
            const matchesSearch = (text: string) => !q || text.toLowerCase().includes(q);

            const filteredSup = teamDirectorySummary.supervisionPerformances.filter((s) =>
              matchesSearch(`${s.name} ${s.title} ${s.email}`)
            );
            const filteredMM = teamDirectorySummary.mmPerformances.filter((m) =>
              matchesSearch(`${m.name} ${m.title || ''} ${m.region} ${m.assignedCountries.join(' ')}`)
            );
            const filteredDE = teamDirectorySummary.dataEntryPerformances.filter((d) =>
              matchesSearch(`${d.name} ${d.title || ''}`)
            );
            const filteredQC = teamDirectorySummary.qcPerformances.filter((qc) =>
              matchesSearch(`${qc.name} ${qc.title || ''}`)
            );

            return (
              <div className="space-y-5">
                {/* Group 1: Sourcing Supervision */}
                {(teamDirRoleFilter === 'all' || teamDirRoleFilter === 'sourcing_leadership') && (
                  <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-neutral-100 dark:bg-black text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-[#c59b27]/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                          1. Sourcing Supervision Leadership ({filteredSup.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-300">
                        Ticket Distribution &bull; Difficulty Calibration &bull; Returns &amp; Reassignments &bull; Governance
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-neutral-50 dark:bg-black/80 text-[10px] uppercase tracking-wider font-extrabold text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                            <th className="py-2.5 px-2.5">Supervisor</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">DE Dist.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">QC Dist.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Total Dist.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Diff Cal.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Ret (A/R)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Reassign</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Pen / Alm</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Swp / Lve</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Shift</th>
                            <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {filteredSup.map((sup) => {
                            const fullMember = teamMembers.find((m) => m.id === sup.memberId);
                            return (
                              <tr key={sup.memberId} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                                <td className="py-2.5 px-2.5">
                                  <div className="flex items-center gap-2">
                                    <StaffAvatar name={sup.name} role="sourcing_leadership" size="sm" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-neutral-900 dark:text-white truncate">{sup.name}</div>
                                      <div className="text-[10px] text-neutral-500 truncate max-w-[170px]">{sup.title}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{sup.deTicketsDistributed}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{sup.qcTicketsDistributed}</td>
                                <td className="py-2.5 px-2 text-right font-black text-[#c59b27] dark:text-[#dfb746] tabular-nums">{sup.totalDistributed}</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{sup.difficultiesCalibrated}</span>
                                  <span className="text-[10px] text-neutral-400 block">Avg {sup.avgDifficultyAssigned}/10</span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">
                                  {sup.returnsApproved} / {sup.returnsRejected}
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{sup.reassignmentsExecuted}</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{sup.penaltiesAssigned}</span> / <span>{sup.qcAlarmsReviewed}</span>
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{sup.shiftSwapsHandled}</span> / <span>{sup.leaveRequestsReviewed}</span>
                                </td>
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">{sup.dutyShift}</div>
                                  <div className="text-[10px] text-neutral-500 capitalize">{sup.leaveStatus.replace(/_/g, ' ')}</div>
                                </td>
                                <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-black hover:bg-[#c59b27] text-[#8c6910] dark:text-[#dfb746] hover:text-black border border-[#c59b27]/40 font-bold text-[11px] transition whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Inspect
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Group 2: Market Managers */}
                {(teamDirRoleFilter === 'all' || teamDirRoleFilter === 'contracting') && (
                  <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-neutral-100 dark:bg-black text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-[#c59b27]/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileSignature className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                          2. Market Managers ({filteredMM.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-300">
                        Approached Deals &bull; Monthly Quota &bull; Live Conversion &bull; Returned Alerts
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-neutral-50 dark:bg-black/80 text-[10px] uppercase tracking-wider font-extrabold text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                            <th className="py-2.5 px-2.5">Market Manager</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Contr.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Promo</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Total</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Quota</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Sourcing</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">LIVE (Conv)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Comm %</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Returns</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Shift</th>
                            <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {filteredMM.map((mm) => {
                            const fullMember = teamMembers.find((m) => m.id === mm.memberId);
                            return (
                              <tr key={mm.memberId} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                                <td className="py-2.5 px-2.5">
                                  <div className="flex items-center gap-2">
                                    <StaffAvatar name={mm.name} role="contracting" size="sm" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-neutral-900 dark:text-white truncate">{mm.name}</div>
                                      <div className="text-[10px] text-neutral-500 truncate max-w-[175px]">
                                        {mm.assignedCountries.length > 0 ? mm.assignedCountries.join(', ') : mm.region}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{mm.contractsCount}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{mm.promotionsCount}</td>
                                <td className="py-2.5 px-2 text-right font-black text-[#c59b27] dark:text-[#dfb746] tabular-nums">{mm.totalApproached}</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{mm.totalApproached}/{mm.monthlyTarget}</span>
                                  <span className="text-[10px] text-neutral-400 block">{mm.targetProgressPercent}%</span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{mm.inSourcingPipelineCount}</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{mm.liveCount} LIVE</span>
                                  <span className="text-[10px] text-neutral-400 block">{mm.conversionRatePercent}%</span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{mm.avgCommissionRate}%</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className={`font-black ${mm.pendingReturnedAlerts > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500'}`}>
                                    {mm.pendingReturnedAlerts}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">{mm.dutyShift}</div>
                                  <div className="text-[10px] text-neutral-500 capitalize">{mm.leaveStatus.replace(/_/g, ' ')}</div>
                                </td>
                                <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-black hover:bg-[#c59b27] text-[#8c6910] dark:text-[#dfb746] hover:text-black border border-[#c59b27]/40 font-bold text-[11px] transition whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Drill Down
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Group 3: Sourcing Team — Level 1 Data Entry */}
                {(teamDirRoleFilter === 'all' || teamDirRoleFilter === 'sourcing_data_entry') && (
                  <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-neutral-100 dark:bg-black text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-[#c59b27]/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                          3. Sourcing Team &bull; Level 1 Data Entry ({filteredDE.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-300">
                        Loaded Output &bull; Active Opened Timers vs Awaiting Open &bull; Difficulty &amp; Penalty Net Score
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-neutral-50 dark:bg-black/80 text-[10px] uppercase tracking-wider font-extrabold text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                            <th className="py-2.5 px-2.5">Rank &amp; Specialist</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Loaded</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Queue (Open/Wait)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Rev.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Avg Diff</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Diff (+)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Stop (+)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Minus (-)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Net</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Tgt %</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Shift</th>
                            <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {filteredDE.map((de, idx) => {
                            const fullMember = teamMembers.find((m) => m.id === de.memberId);
                            return (
                              <tr key={de.memberId} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                                <td className="py-2.5 px-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-black text-[#c59b27] tabular-nums w-5">#{idx + 1}</span>
                                    <StaffAvatar name={de.name} role="sourcing_data_entry" size="sm" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1">
                                        <span className="truncate">{de.name}</span>
                                        {de.isTopAchiever && (
                                          <span className="text-[9px] font-black bg-[#c59b27] text-black px-1.5 py-0.2 rounded-full shrink-0">
                                            TOP
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-neutral-500 truncate max-w-[145px]">{de.title}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-black text-[#c59b27] dark:text-[#dfb746]">{de.completedAndLoaded}</span>
                                  <span className="text-[10px] text-neutral-400 block">
                                    {de.contractsLoadedCount}C/{de.promotionsLoadedCount}P
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{de.currentlyLoading}</span>
                                  <span className="text-[10px] text-neutral-400 block">
                                    {de.activeTimerCount} Op &bull; {de.awaitingOpenCount} Wt
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">
                                  <span className={de.revisionRequiredCount > 0 ? 'text-rose-500' : ''}>{de.revisionRequiredCount}</span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{de.avgDifficultyHandled}/10</td>
                                <td className="py-2.5 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">+{de.totalDifficultyPoints}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">+{de.stopSellPoints}</td>
                                <td className="py-2.5 px-2 text-right font-bold text-rose-500 tabular-nums">
                                  {de.penaltiesTotal > 0 ? `-${de.penaltiesTotal}` : '0'}
                                </td>
                                <td className="py-2.5 px-2 text-right font-black text-neutral-900 dark:text-white tabular-nums">{de.totalPerformanceScore}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{de.targetProgressPercent}%</td>
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">{de.dutyShift}</div>
                                  <div className="text-[10px] text-neutral-500 capitalize">{de.leaveStatus.replace(/_/g, ' ')}</div>
                                </td>
                                <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-black hover:bg-[#c59b27] text-[#8c6910] dark:text-[#dfb746] hover:text-black border border-[#c59b27]/40 font-bold text-[11px] transition whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Inspect
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Group 4: Sourcing Team — Level 2 Quality Control */}
                {(teamDirRoleFilter === 'all' || teamDirRoleFilter === 'sourcing_qc') && (
                  <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-neutral-100 dark:bg-black text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-[#c59b27]/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                          4. Sourcing Team &bull; Level 2 Quality Control ({filteredQC.length})
                        </h4>
                      </div>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-300">
                        Set LIVE &bull; First-Time Pass % &bull; Active Opened QC Timers &bull; Net Performance
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-neutral-50 dark:bg-black/80 text-[10px] uppercase tracking-wider font-extrabold text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                            <th className="py-2.5 px-2.5">Rank &amp; QC Specialist</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">LIVE</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Audit</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">QC (Open/Wait)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Ret.</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">1st Pass</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Avg Diff</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Diff (+)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Stop (+)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Minus (-)</th>
                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Net</th>
                            <th className="py-2.5 px-2 whitespace-nowrap">Shift</th>
                            <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                          {filteredQC.map((qc, idx) => {
                            const fullMember = teamMembers.find((m) => m.id === qc.memberId);
                            return (
                              <tr key={qc.memberId} className="hover:bg-neutral-50 dark:hover:bg-black/50 transition">
                                <td className="py-2.5 px-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-black text-[#c59b27] tabular-nums w-5">#{idx + 1}</span>
                                    <StaffAvatar name={qc.name} role="sourcing_qc" size="sm" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1">
                                        <span className="truncate">{qc.name}</span>
                                        {qc.isTopAchiever && (
                                          <span className="text-[9px] font-black bg-[#c59b27] text-black px-1.5 py-0.2 rounded-full shrink-0">
                                            TOP
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-neutral-500 truncate max-w-[140px]">{qc.title}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{qc.setLiveCount}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{qc.auditedCount}</td>
                                <td className="py-2.5 px-2 text-right tabular-nums">
                                  <span className="font-bold">{qc.activeTimerCount + qc.awaitingOpenCount}</span>
                                  <span className="text-[10px] text-neutral-400 block">
                                    {qc.activeTimerCount} Op &bull; {qc.awaitingOpenCount} Wt
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{qc.returnedForRevisionCount}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{qc.firstTimePassRate}%</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">{qc.avgDifficultyHandled}/10</td>
                                <td className="py-2.5 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">+{qc.totalDifficultyPoints}</td>
                                <td className="py-2.5 px-2 text-right font-bold tabular-nums">+{qc.stopSellPoints}</td>
                                <td className="py-2.5 px-2 text-right font-bold text-rose-500 tabular-nums">
                                  {qc.penaltiesTotal > 0 ? `-${qc.penaltiesTotal}` : '0'}
                                </td>
                                <td className="py-2.5 px-2 text-right font-black text-neutral-900 dark:text-white tabular-nums">{qc.totalPerformanceScore}</td>
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">{qc.dutyShift}</div>
                                  <div className="text-[10px] text-neutral-500 capitalize">{qc.leaveStatus.replace(/_/g, ' ')}</div>
                                </td>
                                <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => fullMember && setSelectedStaffMember(fullMember)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-black hover:bg-[#c59b27] text-[#8c6910] dark:text-[#dfb746] hover:text-black border border-[#c59b27]/40 font-bold text-[11px] transition whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Audit Log
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {selectedStaffMember && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div 
            className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/40 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col"
            role="dialog"
            aria-label="Staff Performance Details"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#c59b27]/30 bg-neutral-50 dark:bg-black flex items-center justify-between">
              <div className="flex items-center gap-3">
                <StaffAvatar name={selectedStaffMember.name} role={selectedStaffMember.role} size="md" />
                <div>
                  <h3 className="text-base font-black text-neutral-900 dark:text-white">
                    {selectedStaffMember.name} &bull; Detailed Follow-up
                  </h3>
                  <p className="text-xs text-[#8c6910] dark:text-[#dfb746]">
                    {selectedStaffMember.title} &bull; {selectedStaffMember.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close staff performance details"
                onClick={() => setSelectedStaffMember(null)}
                className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Content List */}
            <div className="p-6 overflow-y-auto space-y-3 flex-1 bg-white dark:bg-[#111113]">
              <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-300 font-bold mb-2">
                <span>Assigned Contracts &amp; Promotions ({getStaffContracts(selectedStaffMember).length} items, Auto-Priority Sorted)</span>
              </div>

              {getStaffContracts(selectedStaffMember).length === 0 ? (
                <div className="text-center py-8 text-xs text-neutral-400">
                  No active contracts assigned to this staff member currently.
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-[#c59b27]/25 rounded-xl overflow-hidden">
                  {getStaffContracts(selectedStaffMember).map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 bg-white dark:bg-black/60 hover:bg-neutral-50 dark:hover:bg-[#18181b] flex items-center justify-between gap-4 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-black uppercase px-1.5 py-0.2 rounded border ${
                            item.priority === 'urgent'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                              : item.priority === 'high'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                              : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                          }`}>
                            {item.priority}
                          </span>
                          <span className="font-bold text-xs text-neutral-900 dark:text-white">
                            {item.title}
                          </span>
                          <span className="text-[10px] bg-[#c59b27]/15 text-[#dfb746] border border-[#c59b27]/30 px-1.5 py-0.2 rounded font-bold">
                            {item.contractType.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                          <span className="flex items-center gap-1 font-medium text-neutral-700 dark:text-neutral-300">
                            <Building className="w-3 h-3 text-[#c59b27]" />
                            {item.hotelName} ({item.destinationCity}, {item.destinationCountry})
                          </span>
                          <span>&bull;</span>
                          <span className="text-neutral-900 dark:text-white font-bold font-mono">{item.currency || 'USD'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-neutral-100 dark:bg-black text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800">
                          {item.stage.replace(/_/g, ' ')}
                        </span>

                        <button
                          onClick={() => {
                            setSelectedStaffMember(null);
                            onSelectContract(item.id);
                          }}
                          className="text-xs px-2.5 py-1 bg-black text-[#dfb746] hover:bg-[#c59b27] hover:text-black font-bold rounded border border-[#c59b27]/40 transition"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex justify-end">
              <button
                onClick={() => setSelectedStaffMember(null)}
                className="px-4 py-1.5 text-xs font-bold bg-neutral-200 dark:bg-[#1c1913] text-neutral-700 dark:text-[#dfb746] border border-transparent dark:border-[#c59b27]/30 rounded-lg hover:bg-neutral-300 dark:hover:bg-[#252119] transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operations & Governance Modals */}
      {showShiftingModal && (
        <MMShiftingReportModal onClose={() => setShowShiftingModal(false)} />
      )}

      {showBookingIssuesModal && (
        <BookingIssuesReportModal onClose={() => setShowBookingIssuesModal(false)} />
      )}

      {showSupervisionModal && (
        <DirectSupervisionPoolModal onClose={() => setShowSupervisionModal(false)} />
      )}

      {showPenaltyModal && (
        <AssignPenaltyModal onClose={() => setShowPenaltyModal(false)} />
      )}

      {showAttendanceModal && (
        <AttendanceDutyModal
          initialTab={attendanceInitialTab}
          onClose={() => {
            setShowAttendanceModal(false);
            setAttendanceInitialTab('schedule');
          }}
        />
      )}

      {showMMTrackerModal && canAccessMMTracker() && (
        <MMTrackerReportModal 
          onClose={() => setShowMMTrackerModal(false)} 
          onSelectContract={onSelectContract}
          onOpenNewContract={onOpenNewContract}
        />
      )}

      {/* Live Contracts & Promotions Executive Modal */}
      {showLiveContractsModal && (
        <LiveContractsReportModal 
          onClose={() => setShowLiveContractsModal(false)} 
          onSelectContract={onSelectContract}
        />
      )}

      {/* Head of Contracting Exclusive: Team Leave Summary Report Modal */}
      {showTeamLeaveSummary && showTeamLeaveSummaryButton && (
        <TeamLeaveSummaryModal
          isOpen={showTeamLeaveSummary}
          initialViewMode={teamLeaveModalInitialView}
          onClose={() => setShowTeamLeaveSummary(false)}
        />
      )}
    </div>
  );
};
