import React, { useState, useMemo, useEffect } from 'react';
import { 
  Building, 
  MapPin, 
  User, 
  Calendar, 
  ArrowRight, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  Sparkles, 
  FileCheck2, 
  ExternalLink, 
  ChevronRight, 
  ShieldCheck, 
  Filter,
  Search,
  TrendingUp,
  Users,
  ArrowUpRight,
  PieChart,
  BarChart3,
  CheckSquare,
  Send,
  RefreshCw,
  Eye,
  SlidersHorizontal,
  ChevronDown,
  UserCheck,
  Award,
  FileSpreadsheet,
  ArrowUpDown,
  MoreVertical,
  Check,
  Shield,
  Flame,
  ArrowRightLeft,
  ShieldAlert,
  AlertTriangle,
  Inbox,
  Layers,
  Zap
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { ContractPromotionItem, PipelineStage } from '../types/crm.ts';
import { 
  calculateExpectedTurnaroundHours, 
  getDifficultyTier,
  normalizeDifficulty,
  calculateSourcingStaffPerformances
} from '../utils/crmLogic.ts';
import { 
  sortContracts, 
  type PipelineSortMode, 
  getContractDeadlineDays, 
  getContractUrgencyScore 
} from '../utils/pipelineSorting.ts';
import { DirectSupervisionPoolModal } from './DirectSupervisionPoolModal.tsx';
import { MMShiftingReportModal } from './MMShiftingReportModal.tsx';
import { BookingIssuesReportModal } from './BookingIssuesReportModal.tsx';
import { AssignPenaltyModal } from './AssignPenaltyModal.tsx';
import { isSourcingSupervisor, canSourcingStaffViewContract, isSourcingSpecialist } from '../utils/sourcingAccess.ts';
import { matchesContractHeaderSearch, canManageLiveContracts } from '../utils/rolePermissions.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import { SlaRowCountdownTimer } from './SlaTicketTimerBadge.tsx';
import { formatSharedDateTimeDisplay } from '../utils/contractShareUtils.ts';

interface PipelineViewProps {
  onSelectContract: (id: string) => void;
  onOpenNewContract: () => void;
}

export interface CategoryTabMeta {
  id: PipelineStage;
  num: number;
  label: string;
  shortLabel: string;
  description: string;
  controller: string;
  pillColor: string;
  badgeClass: string;
  iconBg: string;
}

const CATEGORY_TABS: CategoryTabMeta[] = [
  {
    id: 'contracting_approached',
    num: 1,
    label: '1. Approached',
    shortLabel: 'Approached',
    description: 'Contracts or promotions dispatched by Market Managers through (+New Contract/Promo) tab',
    controller: 'Market Managers (Dispatched)',
    pillColor: '#3B82F6',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border-blue-300',
    iconBg: 'bg-blue-500',
  },
  {
    id: 'assigned_to_sourcing',
    num: 2,
    label: '2. Assigned to Sourcing',
    shortLabel: 'Assigned to Sourcing',
    description: 'Controlled by Youssef Ahmed & Karim Khamis to distribute tickets to the Data Entry team',
    controller: 'Youssef Ahmed & Karim Khamis',
    pillColor: '#8B5CF6',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 border-purple-300',
    iconBg: 'bg-purple-500',
  },
  {
    id: 'sourcing_data_entry',
    num: 3,
    label: '3. Data Entry',
    shortLabel: 'Data Entry',
    description: 'Active with Data Entry team loading rates, room mapping, allotments, meal plans, and taxes',
    controller: 'Data Entry Team (11 Specialists)',
    pillColor: '#F59E0B',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border-amber-300',
    iconBg: 'bg-amber-500',
  },
  {
    id: 'assigned_to_qc',
    num: 4,
    label: '4. Assigned to QC',
    shortLabel: 'Assigned to QC',
    description: 'Controlled by Youssef Ahmed & Karim Khamis to distribute completed tickets to the QC team',
    controller: 'Youssef Ahmed & Karim Khamis',
    pillColor: '#06B6D4',
    badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/60 dark:text-cyan-300 border-cyan-300',
    iconBg: 'bg-cyan-500',
  },
  {
    id: 'sourcing_qc',
    num: 5,
    label: '5. Quality Control',
    shortLabel: 'Quality Control',
    description: 'Active with QC team verifying rates accuracy, allotment cut-off, policies, and audit',
    controller: 'QC Team (7 Specialists)',
    pillColor: '#6366F1',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300 border-indigo-300',
    iconBg: 'bg-indigo-500',
  },
  {
    id: 'live_on_platform',
    num: 6,
    label: '6. Set Live',
    shortLabel: 'Set Live',
    description: 'Finalized tickets verified and live now on the platform with bookable inventory',
    controller: 'Live Bookable Platform',
    pillColor: '#10B981',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border-emerald-300',
    iconBg: 'bg-emerald-500',
  },
];

export const PipelineView: React.FC<PipelineViewProps> = ({
  onSelectContract,
  onOpenNewContract,
}) => {
  const { 
    contracts, 
    searchQuery, 
    activeRoleFilter, 
    updateContract, 
    assignToSourcing, 
    assignToQC,
    teamMembers,
    currentUser,
    updateDataEntryChecklist,
    auditAndReviewQC,
    canAccessSupervisionPool,
    canAccessMinusPoints,
    canAccessShifting,
    canAccessBookingIssues,
    canCreateContract
  } = useCRM();

  // Active Category Tab (Default to Tab 1: Approached or first with items)
  const [activeCategoryTab, setActiveCategoryTab] = useState<PipelineStage>('contracting_approached');
  
  // Table search, filter, and sorting
  const [tableSearch, setTableSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'contract' | 'promo'>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [sortBy, setSortBy] = useState<PipelineSortMode>('auto_priority');
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  
  // Staff performance chart state
  const [chartStaffRole, setChartStaffRole] = useState<'mm' | 'data_entry' | 'qc'>('mm');

  // Quick distribution state for Yousef / Karim in Section 2 and Section 4
  const [supervisorAssignee, setSupervisorAssignee] = useState<Record<string, string>>({});
  const [supervisorName, setSupervisorName] = useState<Record<string, string>>({});
  const [difficultySelection, setDifficultySelection] = useState<Record<string, number>>({});
  const [showSupervisionModal, setShowSupervisionModal] = useState<boolean>(false);
  const [showShiftingModal, setShowShiftingModal] = useState<boolean>(false);
  const [showBookingIssuesModal, setShowBookingIssuesModal] = useState<boolean>(false);
  const [showPenaltyModal, setShowPenaltyModal] = useState<boolean>(false);

  const isMM = currentUser?.role === 'contracting';
  const canManageLive = canManageLiveContracts(currentUser);
  const visibleCategoryTabs = useMemo(
    () => (canManageLive ? CATEGORY_TABS : CATEGORY_TABS.filter((tab) => tab.id !== 'live_on_platform')),
    [canManageLive]
  );

  useEffect(() => {
    if (!canManageLive && activeCategoryTab === 'live_on_platform') {
      setActiveCategoryTab('sourcing_data_entry');
    }
  }, [canManageLive, activeCategoryTab]);

  const scopedContracts = useMemo(
    () => contracts.filter((c) => canSourcingStaffViewContract(c, currentUser)),
    [contracts, currentUser]
  );

  // Team Member Lists
  const dataEntrySpecialists = useMemo(
    () => teamMembers.filter((m) => m.role === 'sourcing_data_entry'),
    [teamMembers]
  );

  const qcSpecialists = useMemo(
    () => teamMembers.filter((m) => m.role === 'sourcing_qc'),
    [teamMembers]
  );

  const marketManagers = useMemo(
    () => {
      const all = teamMembers.filter((m) => m.role === 'contracting');
      return isMM ? all.filter((m) => m.name === currentUser?.name) : all;
    },
    [teamMembers, isMM, currentUser?.name]
  );

  // Overall Contract vs Promo Counts (Role-scoped)
  const totalContractsCount = useMemo(() => {
    return scopedContracts.filter(
      (c) => c.title === 'Contract' || c.contractType === 'annual_contract' || c.contractType === 'seasonal_renewal' || c.contractType === 'rate_amendment'
    ).length;
  }, [scopedContracts]);

  const totalPromosCount = useMemo(() => {
    return scopedContracts.filter(
      (c) => c.title === 'Promotion' || (c.contractType && c.contractType.includes('promo')) || c.contractType === 'stay_pay_offer'
    ).length;
  }, [scopedContracts]);

  // Stage Distribution Counts for the 6 Tabs (Role-isolated)
  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    CATEGORY_TABS.forEach((s) => {
      if (s.id === 'sourcing_qc') {
        map[s.id] = scopedContracts.filter(
          (c) => c.stage === 'sourcing_qc' || c.stage === 'revision_needed' || c.stage === 'missing_points'
        ).length;
      } else {
        map[s.id] = scopedContracts.filter((c) => c.stage === s.id).length;
      }
    });
    return map;
  }, [scopedContracts]);

  // Current active tab meta
  const currentTabMeta = useMemo(() => {
    return CATEGORY_TABS.find((t) => t.id === activeCategoryTab) || CATEGORY_TABS[0];
  }, [activeCategoryTab]);

  // Tickets belonging to the currently selected Category Tab, filtered & sorted
  const activeTabTickets = useMemo(() => {
    let list = contracts.filter((c) => {
      if (activeCategoryTab === 'sourcing_qc') {
        return c.stage === 'sourcing_qc' || c.stage === 'revision_needed' || c.stage === 'missing_points';
      }
      return c.stage === activeCategoryTab;
    });

    // Enforce role isolation: non-supervisory sourcing staff can only see their assigned tickets
    list = list.filter((c) => canSourcingStaffViewContract(c, currentUser));

    // Global Search or Table Search match (Hotel Name, Contract ID, or Market Manager)
    const q = (tableSearch || searchQuery).trim().toLowerCase();
    if (q) {
      list = list.filter((item) =>
        matchesContractHeaderSearch(item, q) ||
        (item.sourcingDataEntryAgent && item.sourcingDataEntryAgent.toLowerCase().includes(q)) ||
        (item.sourcingQcAgent && item.sourcingQcAgent.toLowerCase().includes(q))
      );
    }

    // Filter Type: Contract vs Promo
    if (filterType === 'contract') {
      list = list.filter(
        (item) => item.title === 'Contract' || item.contractType === 'annual_contract' || item.contractType === 'seasonal_renewal' || item.contractType === 'rate_amendment'
      );
    } else if (filterType === 'promo') {
      list = list.filter(
        (item) => item.title === 'Promotion' || (item.contractType && item.contractType.includes('promo')) || item.contractType === 'stay_pay_offer'
      );
    }

    // Filter Priority
    if (filterPriority !== 'all') {
      list = list.filter((item) => item.priority === filterPriority);
    }

    // Filter Currency
    if (filterCurrency !== 'all') {
      list = list.filter((item) => {
        const cur = (item.currency || item.mmChecklist?.currencyCode || 'USD').toUpperCase();
        return cur === filterCurrency.toUpperCase();
      });
    }

    // Automatic Sorting prioritizing contracts nearing deadline or with high-priority flag
    list = sortContracts(list, sortBy);

    return list;
  }, [contracts, activeCategoryTab, tableSearch, searchQuery, filterType, filterPriority, filterCurrency, sortBy, currentUser]);

  // Staff Performance Data for Center Chart (Graphics Up)
  const staffChartData = useMemo(() => {
    if (isMM || chartStaffRole === 'mm') {
      return marketManagers.map((mm) => {
        const mmDeals = scopedContracts.filter((c) => c.contractingOwner === mm.name || c.approachedBy === mm.name);
        const contractCount = mmDeals.filter(
          (c) => c.title === 'Contract' || c.contractType === 'annual_contract' || c.contractType === 'seasonal_renewal'
        ).length;
        const promoCount = mmDeals.filter(
          (c) => c.title === 'Promotion' || (c.contractType && c.contractType.includes('promo')) || c.contractType === 'stay_pay_offer'
        ).length;
        return {
          name: mm.name.split(' ')[0],
          fullName: mm.name,
          metricA: contractCount,
          metricB: promoCount,
          total: mmDeals.length,
          target: mm.monthlyTarget || 6,
          labelA: 'Contracts',
          labelB: 'Promotions',
        };
      });
    } else if (chartStaffRole === 'data_entry') {
      return dataEntrySpecialists.map((de) => {
        const loaded = scopedContracts.filter((c) => c.sourcingDataEntryAgent === de.name);
        const completed = loaded.filter(
          (c) => c.stage === 'assigned_to_qc' || c.stage === 'sourcing_qc' || c.stage === 'live_on_platform'
        ).length;
        const inProgress = loaded.filter((c) => c.stage === 'sourcing_data_entry').length;
        return {
          name: de.name.split(' ')[0],
          fullName: de.name,
          metricA: completed,
          metricB: inProgress,
          total: loaded.length,
          target: de.monthlyTarget || 10,
          labelA: 'Completed Load',
          labelB: 'In Progress',
        };
      });
    } else {
      return qcSpecialists.map((qc) => {
        const audited = scopedContracts.filter((c) => c.sourcingQcAgent === qc.name || c.qcAudit?.qcAgent === qc.name);
        const passedLive = audited.filter((c) => c.stage === 'live_on_platform').length;
        const reviewing = audited.filter((c) => c.stage === 'sourcing_qc' || c.stage === 'assigned_to_qc').length;
        return {
          name: qc.name.split(' ')[0],
          fullName: qc.name,
          metricA: passedLive,
          metricB: reviewing,
          total: audited.length,
          target: qc.monthlyTarget || 12,
          labelA: 'Set LIVE',
          labelB: 'Under QC',
        };
      });
    }
  }, [isMM, chartStaffRole, marketManagers, dataEntrySpecialists, qcSpecialists, scopedContracts]);

  // Stage Progression Handlers
  const handleHandoverToSourcing = (contractId: string) => {
    updateContract(contractId, {
      stage: 'assigned_to_sourcing',
      assignedToSourcingBy: 'Youssef Ahmed',
      assignedToSourcingDate: new Date().toISOString().split('T')[0],
    });
  };

  const handleDistributeToDataEntry = (contractId: string) => {
    const chosenAgent = supervisorAssignee[contractId] || dataEntrySpecialists[0]?.name || 'Ezzeldin Ayman Mohammed';
    const chosenSupervisor = supervisorName[contractId] || (currentUser?.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');
    const chosenDiff = difficultySelection[contractId] ?? 50;
    assignToSourcing(contractId, chosenAgent, chosenSupervisor, chosenDiff);
  };

  const handleCompleteDataEntryToQC = (contractId: string) => {
    updateDataEntryChecklist(
      contractId,
      {
        ratePlansLoaded: true,
        roomCategoriesMapped: true,
        inventoryAllotmentsConfigured: true,
        mealPlansSet: true,
        cancellationPoliciesLoaded: true,
        taxesAndServiceChargesVerified: true,
      },
      true // advances to assigned_to_qc
    );
  };

  const handleAssignToQC = (contractId: string) => {
    const chosenQc = supervisorAssignee[contractId] || qcSpecialists[0]?.name || 'Farah Sobhy Abdellah';
    const chosenSupervisor = supervisorName[contractId] || (currentUser?.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed');
    const chosenDiff = difficultySelection[contractId] ?? 50;
    assignToQC(contractId, chosenQc, chosenSupervisor, chosenDiff);
  };

  const handleApproveLive = (contractId: string) => {
    auditAndReviewQC(
      contractId,
      {
        ratesAccurate: true,
        allotmentAndCutoffVerified: true,
        cancellationPenaltiesChecked: true,
        blackoutAndValidityDatesConfirmed: true,
        backOfficeReferenceMatch: true,
        qcStatus: 'passed',
      },
      'approve_live',
      'Farah Sobhy',
      'All 5 Quality Control verification points verified and passed.'
    );
  };

  // Helper Badge for priority
  const renderPriorityBadge = (priority: ContractPromotionItem['priority']) => {
    switch (priority) {
      case 'urgent':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            Urgent
          </span>
        );
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            High
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Medium
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Low
          </span>
        );
    }
  };

  // Helper Badge for commercial type
  const renderCommercialBadge = (item: ContractPromotionItem) => {
    const isPromo = item.title === 'Promotion' || (item.contractType && item.contractType.includes('promo')) || item.contractType === 'stay_pay_offer';
    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
        isPromo 
          ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-900' 
          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900'
      }`}>
        {isPromo ? '🎉 Promotion' : '📄 Contract'}
      </span>
    );
  };



  // Checkbox select-all toggle
  const handleToggleSelectAll = () => {
    if (selectedRowIds.length === activeTabTickets.length) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(activeTabTickets.map((t) => t.id));
    }
  };

  const handleToggleRow = (id: string) => {
    if (selectedRowIds.includes(id)) {
      setSelectedRowIds(selectedRowIds.filter((item) => item !== id));
    } else {
      setSelectedRowIds([...selectedRowIds, id]);
    }
  };

  return (
    <div className="space-y-6">
      {/* ========================================================================= */}
      {/* 1. TOP GRAPHICS & KPIs (Matching the uploaded dashboard reference image) */}
      {/* ========================================================================= */}
      
      {/* Top Header Row with Breadcrumbs & Action Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Workspace</span>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-slate-700 dark:text-slate-300">Contracting & Sourcing</span>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-blue-600 dark:text-blue-400 font-bold">Pipeline & Lifecycle Dashboard</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1 flex items-center gap-2.5">
            <span>Deals Pipeline & Lifecycle</span>
            <span className="text-xs font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-full border border-emerald-300">
              7 Categories Live
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Quick Date Indicator */}
          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-slate-700 dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>2026/2027 Season</span>
          </div>

          {/* MM Dispatch: Shifting Report (Amer & MMs only) */}
          {canAccessShifting() && (
            <button
              type="button"
              onClick={() => setShowShiftingModal(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              title="MM Dispatch: Shifting Report (Commercial task for MM team - report purpose only)"
            >
              <ArrowRightLeft className="w-4 h-4 text-emerald-200" />
              <span>MM Shifting</span>
            </button>
          )}

          {/* MM Dispatch: Booking Issues Report (Amer & MMs only) */}
          {canAccessBookingIssues() && (
            <button
              type="button"
              onClick={() => setShowBookingIssuesModal(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              title="MM Dispatch: Booking Issues Report (Errors, loss & discrepancies - no ticket needed)"
            >
              <AlertTriangle className="w-4 h-4 text-amber-200" />
              <span>Booking Issues</span>
            </button>
          )}



          {/* Primary Action Button (Amer, Market Managers, Weekend QC) */}
          {canCreateContract() && (
            <button
              onClick={onOpenNewContract}
              className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>+ New Contract / Promo</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 TOP KPI STAT CARDS (Styled exactly like the 4 cards at the top of image) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Contracts & Promos */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
            {/* Sparkline simulation */}
            <svg className="w-20 h-7 text-purple-500" viewBox="0 0 100 30" fill="none">
              <path d="M0 25 Q25 5, 50 18 T100 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="mt-3">
            <span className="text-xs text-slate-500 font-medium block">
              {isMM ? 'My Approached Deals' : 'Total Approached Deals'}
            </span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white">{scopedContracts.length} Deals</span>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" /> +12.4%
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <span className="bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded">
                📄 {totalContractsCount} Contracts
              </span>
              <span>•</span>
              <span className="bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded">
                🎉 {totalPromosCount} Promos
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Sourcing Queue & Loading */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <svg className="w-20 h-7 text-amber-500" viewBox="0 0 100 30" fill="none">
              <path d="M0 10 Q25 28, 50 12 T100 20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="mt-3">
            <span className="text-xs text-slate-500 font-medium block">In Sourcing & Data Entry</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {(stageCounts['assigned_to_sourcing'] || 0) + (stageCounts['sourcing_data_entry'] || 0)} Queue
              </span>
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                {dataEntrySpecialists.length} Specialists
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-slate-500">
              <span>Controlled by Youssef & Karim</span>
            </div>
          </div>
        </div>

        {/* Card 3: Quality Control & Audit */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <svg className="w-20 h-7 text-indigo-500" viewBox="0 0 100 30" fill="none">
              <path d="M0 20 Q25 8, 50 16 T100 8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="mt-3">
            <span className="text-xs text-slate-500 font-medium block">In Quality Control Audit</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {(stageCounts['assigned_to_qc'] || 0) + (stageCounts['sourcing_qc'] || 0)} Review
              </span>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" /> 98.2%
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              <span>Maker-Checker 2nd Filter</span>
            </div>
          </div>
        </div>

        {/* Card 4: Set Live on Platform */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <svg className="w-20 h-7 text-emerald-500" viewBox="0 0 100 30" fill="none">
              <path d="M0 25 Q25 20, 50 10 T100 2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="mt-3">
            <span className="text-xs text-slate-500 font-medium block">Finalized & Set LIVE</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {stageCounts['live_on_platform'] || 0} LIVE
              </span>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" /> 100% Bookable
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-slate-500">
              <span>Instant platform distribution</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3 MIDDLE ANALYTICAL CARDS (Matching image: Pipeline by Stage | Staff Performance Graph | Lead/Contract Source) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Card 1: Pipeline by Stage (Progress bars like Left card in reference image) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Pipeline by Stage</h3>
                <span className="text-[11px] text-slate-400">Distribution across {visibleCategoryTabs.length} categories</span>
              </div>
              <span className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full">
                {scopedContracts.length} Total
              </span>
            </div>

            {/* Horizontal progress bars for each visible category */}
            <div className="space-y-3 mt-3.5">
              {visibleCategoryTabs.map((sec) => {
                const count = stageCounts[sec.id] || 0;
                const percentage = scopedContracts.length > 0 ? Math.round((count / scopedContracts.length) * 100) : 0;
                const isSelectedTab = activeCategoryTab === sec.id;

                return (
                  <div 
                    key={sec.id} 
                    onClick={() => setActiveCategoryTab(sec.id)}
                    className={`space-y-1 p-1 rounded-lg transition cursor-pointer ${
                      isSelectedTab ? 'bg-slate-100 dark:bg-slate-800/80 ring-1 ring-blue-500/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sec.pillColor }} />
                        <span>{sec.label}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-bold text-slate-900 dark:text-white">{count}</span>
                        <span className="text-slate-400 font-mono w-8 text-right">{percentage}%</span>
                      </div>
                    </div>
                    {/* Bar */}
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-500"
                        style={{ 
                          width: `${percentage}%`,
                          backgroundColor: sec.pillColor 
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 mt-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Approached &rarr; Live conversion:</span>
            <span className="font-extrabold text-emerald-600 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              {scopedContracts.length > 0 ? Math.round(((stageCounts['live_on_platform'] || 0) / scopedContracts.length) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Card 2: Staff Performance & Production Measurement (Center curve chart like reference image) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {isMM ? 'My Commercial Output' : 'Staff Performance & Production'}
                </h3>
                <span className="text-[11px] text-slate-400">
                  {isMM ? 'Your personal contracts & promotions output' : 'Contracts & promotions measured per team member'}
                </span>
              </div>

              {/* Role Toggle Switcher (Hidden for MMs to isolate peer stats) */}
              {!isMM && (
                <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg flex items-center text-[11px] font-bold">
                  <button
                    onClick={() => setChartStaffRole('mm')}
                    className={`px-2 py-1 rounded transition ${
                      chartStaffRole === 'mm'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Market Managers
                  </button>
                  <button
                    onClick={() => setChartStaffRole('data_entry')}
                    className={`px-2 py-1 rounded transition ${
                      chartStaffRole === 'data_entry'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Data Entry ({dataEntrySpecialists.length})
                  </button>
                  <button
                    onClick={() => setChartStaffRole('qc')}
                    className={`px-2 py-1 rounded transition ${
                      chartStaffRole === 'qc'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    QC Team ({qcSpecialists.length})
                  </button>
                </div>
              )}
            </div>

            {/* Production Header Counter */}
            <div className="flex items-center justify-between mt-3 mb-2">
              <div>
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  {staffChartData.reduce((acc, curr) => acc + curr.total, 0)} Items
                </div>
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Operational Production Rate
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {staffChartData[0]?.labelA || 'Metric A'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {staffChartData[0]?.labelB || 'Metric B'}
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Staff Bar Chart */}
            <div className="space-y-2 mt-3">
              {staffChartData.slice(0, 6).map((item) => {
                const total = item.metricA + item.metricB;
                const max = Math.max(...staffChartData.map((s) => s.metricA + s.metricB), 6);
                const percentA = max > 0 ? (item.metricA / max) * 100 : 0;
                const percentB = max > 0 ? (item.metricB / max) * 100 : 0;

                return (
                  <div 
                    key={item.fullName}
                    className="p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.fullName}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-blue-600 dark:text-blue-400 font-bold">{item.metricA} {item.labelA}</span>
                        <span className="text-purple-600 dark:text-purple-400 font-bold">{item.metricB} {item.labelB}</span>
                        <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded font-mono font-bold text-slate-700 dark:text-slate-300">
                          {total} total
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                      <div 
                        className="bg-blue-600 h-full rounded-l-full transition-all duration-300"
                        style={{ width: `${percentA}%` }}
                        title={`${item.labelA}: ${item.metricA}`}
                      />
                      <div 
                        className="bg-purple-500 h-full rounded-r-full transition-all duration-300"
                        style={{ width: `${percentB}%` }}
                        title={`${item.labelB}: ${item.metricB}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 mt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Quota Goal Target: 6 to 12 items/mo</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">Youssef & Karim Supervision Active</span>
          </div>
        </div>

        {/* Card 3: Contracts vs Promotions Donut Ring (Right card like reference image) */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Commercial Ratio</h3>
                <span className="text-[11px] text-slate-400">Contracts vs Promotions breakdown</span>
              </div>
            </div>

            {/* Donut Chart representation */}
            <div className="flex flex-col items-center justify-center my-4">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    stroke="currentColor"
                    strokeWidth="14"
                    fill="transparent"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {/* Arc 1: Contracts */}
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    stroke="#3B82F6"
                    strokeWidth="14"
                    fill="transparent"
                    strokeDasharray={`${(totalContractsCount / (scopedContracts.length || 1)) * 251.2} 251.2`}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  {/* Arc 2: Promos */}
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    stroke="#8B5CF6"
                    strokeWidth="14"
                    fill="transparent"
                    strokeDasharray={`${(totalPromosCount / (scopedContracts.length || 1)) * 251.2} 251.2`}
                    strokeDashoffset={`-${(totalContractsCount / (scopedContracts.length || 1)) * 251.2}`}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                </svg>
                {/* Center Label */}
                <div className="absolute text-center">
                  <span className="text-xl font-black text-slate-900 dark:text-white block">
                    {scopedContracts.length}
                  </span>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Total
                  </span>
                </div>
              </div>

              {/* Donut Legend */}
              <div className="w-full space-y-1.5 mt-3 text-xs">
                <div className="flex items-center justify-between p-1.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    <span>Contracts</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900 dark:text-white">{totalContractsCount}</span>
                    <span className="text-slate-400 font-mono text-[10px]">
                      {scopedContracts.length > 0 ? Math.round((totalContractsCount / scopedContracts.length) * 100) : 0}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-1.5 rounded-lg bg-purple-50/50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                    <span>Promotions</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900 dark:text-white">{totalPromosCount}</span>
                    <span className="text-slate-400 font-mono text-[10px]">
                      {scopedContracts.length > 0 ? Math.round((totalPromosCount / scopedContracts.length) * 100) : 0}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Sourcing Distribution:</span>
              <strong className="text-slate-700 dark:text-slate-300">Youssef & Karim (100%)</strong>
            </div>
            <div className="flex justify-between">
              <span>Avg Turnaround:</span>
              <strong className="text-emerald-600">2.4 Hours</strong>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. SIX TABS FOR EACH CATEGORY & DATA TABLE VIEW (Requested by User)       */}
      {/* ========================================================================= */}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        {/* Section Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-600" />
              <span>Deals Pipeline Data Table</span>
              <span className="text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                {scopedContracts.length} Deals
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select category tab below to view and manage tickets in Data Table View
            </p>
          </div>

          {/* Header Action Button: New Contract */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewContract}
              className="bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <span>+ New Contract / Promo</span>
            </button>
          </div>
        </div>

        {/* THE CATEGORY TABS */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-2 sm:p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleCategoryTabs.map((tab) => {
              const isActive = activeCategoryTab === tab.id;
              const count = stageCounts[tab.id] || 0;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategoryTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs border-2 border-blue-500/50 dark:border-blue-500/60'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  {/* Step Number Dot */}
                  <span 
                    className="w-5 h-5 rounded-md text-white text-[11px] font-black flex items-center justify-center shrink-0 shadow-2xs"
                    style={{ backgroundColor: tab.pillColor }}
                  >
                    {tab.num}
                  </span>

                  <span className="whitespace-nowrap">{tab.label}</span>

                  {/* Count Badge */}
                  <span 
                    className={`text-[11px] font-extrabold px-2 py-0.2 rounded-full border ${
                      isActive 
                        ? 'bg-blue-600 text-white border-blue-600' 
                        : count > 0 
                          ? 'bg-slate-200 dark:bg-slate-750 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700' 
                          : 'bg-slate-100 text-slate-400 border-transparent'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Category Banner Information */}
        <div className="p-3 sm:px-5 sm:py-2.5 bg-blue-50/50 dark:bg-blue-950/20 border-b border-blue-100 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: currentTabMeta.pillColor }} />
            <span className="font-bold text-slate-900 dark:text-white">{currentTabMeta.label}:</span>
            <span className="text-slate-600 dark:text-slate-400">{currentTabMeta.description}</span>
          </div>

          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <span className="text-slate-400 font-normal mr-1">Authority:</span>
            <span>{currentTabMeta.controller}</span>
          </div>
        </div>

        {/* Filter and Search Bar for the Table */}
        <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {/* Search in this category */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder={`Search ${currentTabMeta.shortLabel} tickets...`}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs"
            />
          </div>

          {/* Quick Filter Buttons & Sorter */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Commercial Type Filter */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold">
              <button
                onClick={() => setFilterType('all')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  filterType === 'all'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All ({activeTabTickets.length})
              </button>
              <button
                onClick={() => setFilterType('contract')}
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  filterType === 'contract'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                📄 Contracts
              </button>
              <button
                onClick={() => setFilterType('promo')}
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  filterType === 'promo'
                    ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                🎉 Promos
              </button>
            </div>

            {/* Priority Filter */}
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">🔴 Urgent Only</option>
              <option value="high">🟠 High</option>
              <option value="medium">🟡 Medium</option>
              <option value="low">🟢 Low</option>
            </select>

            {/* All World Currencies Filter */}
            <select
              value={filterCurrency}
              onChange={(e) => setFilterCurrency(e.target.value)}
              aria-label="Filter Pipeline by World Currency"
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium focus:ring-2 focus:ring-blue-500 max-w-[180px]"
            >
              <option value="all">All Currencies (World)</option>
              <WorldCurrencyOptions />
            </select>

            {/* Sorter with Automatic Priority and Deadline Options */}
            <div className="flex items-center gap-1.5">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PipelineSortMode)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium focus:ring-2 focus:ring-blue-500 cursor-pointer"
                title="Select pipeline sorting criteria"
              >
                <option value="auto_priority">⚡ Auto: Deadline & High Priority First</option>
                <option value="deadline">⏰ Deadline (Nearest Expiration First)</option>
                <option value="priority">🔴 Priority (Urgent & High First)</option>
                <option value="date">📅 Date (Newest Dispatched)</option>
                <option value="hotel">🏨 Hotel Name (A-Z)</option>
              </select>

              {sortBy !== 'auto_priority' && (
                <button
                  type="button"
                  onClick={() => setSortBy('auto_priority')}
                  className="inline-flex items-center gap-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 px-2 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer"
                  title="Switch to Auto Priority: ranks contracts nearing deadline or with high-priority flags first"
                >
                  <Zap className="w-3 h-3 text-amber-500" />
                  <span>Auto-Sort</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Auto-Priority Status Callout */}
        {sortBy === 'auto_priority' && (
          <div className="mx-4 mb-3 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                <strong>Automatic Priority Active:</strong> Deals nearing deadline, urgent/high-priority flags, and flagged QC revisions are automatically prioritized at the top of the queue.
              </span>
            </div>
            <span className="text-[10px] bg-amber-500/20 text-amber-900 dark:text-amber-200 font-mono px-2 py-0.5 rounded border border-amber-500/30 shrink-0">
              Smart Urgency Rank
            </span>
          </div>
        )}

        {/* Sourcing Specialist Isolation Banner */}
        {isSourcingSpecialist(currentUser) && (
          <div className="mx-4 mb-3 bg-indigo-950/40 border border-indigo-700/50 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-indigo-200">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                <strong>Specialist Workspace ({currentUser?.name}):</strong> Showing only tickets assigned directly to you ({activeTabTickets.length} visible). Colleague tickets are isolated per operational privacy policies.
              </span>
            </div>
            <span className="text-[10px] bg-indigo-900/80 text-indigo-300 font-mono px-2 py-0.5 rounded border border-indigo-700 shrink-0">
              Personal View
            </span>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* THE DATA TABLE (Clean, structured, responsive)                */}
        {/* ------------------------------------------------------------- */}
        <div className="overflow-x-auto">
          {activeTabTickets.length === 0 ? (
            <div className="text-center py-16 px-4 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                <Inbox className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No tickets currently in {currentTabMeta.label}
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Tickets will appear here as they transition through the 7-stage lifecycle, or click "+ New Contract / Promo" to dispatch a new deal.
              </p>
              <button
                onClick={onOpenNewContract}
                className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>+ Dispatch New Contract / Promo</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/60 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedRowIds.length === activeTabTickets.length && activeTabTickets.length > 0}
                      onChange={handleToggleSelectAll}
                      className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="py-3 px-4 min-w-[240px]">Deal & Hotel Property</th>
                  <th className="py-3 px-3 min-w-[120px]">Commercial Type</th>
                  <th className="py-3 px-3 min-w-[120px]">Market Manager</th>
                  <th className="py-3 px-3 min-w-[90px]">Priority</th>
                  <th className="py-3 px-3 min-w-[195px]">Difficulty &amp; SLA Countdown</th>
                  <th className="py-3 px-4 min-w-[300px]">Workflow Action & Ownership</th>
                  <th className="py-3 px-3 min-w-[120px]">Dates</th>
                  <th className="py-3 px-4 w-20 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeTabTickets.map((item) => {
                  const isSelected = selectedRowIds.includes(item.id);
                  const isPromo = item.title === 'Promotion' || (item.contractType && item.contractType.includes('promo')) || item.contractType === 'stay_pay_offer';
                  const isUAE = (item.destinationCountry || '').toLowerCase().includes('emirates') || (item.destinationCountry || '').toLowerCase().includes('uae');
                  const normalizedDiff = normalizeDifficulty(item.difficultyScore || (isPromo ? 3 : 5));
                  const daysLeft = getContractDeadlineDays(item);
                  const isHighPriority = item.priority === 'urgent' || item.priority === 'high';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectContract(item.id)}
                      className={`hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition group cursor-pointer ${
                        isSelected ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(item.id)}
                          className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Deal & Hotel Property */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          {/* Colorful square icon */}
                          <div 
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-white shadow-2xs ${
                              isPromo ? 'bg-purple-600' : 'bg-blue-600'
                            }`}
                          >
                            {isPromo ? '🎉' : '📄'}
                          </div>

                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition text-xs flex flex-wrap items-center gap-1.5">
                              <span>{item.title || 'Hotel Contract'}</span>
                              {item.taskFlag && (
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${item.taskFlag.badgeBg} ${item.taskFlag.badgeText} ${item.taskFlag.borderColor}`}>
                                  {item.taskFlag.label}
                                </span>
                              )}
                              {/* Urgent deadline badge */}
                              {daysLeft !== 9999 && (
                                daysLeft < 0 ? (
                                  <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 inline-flex items-center gap-0.5">
                                    <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                                    Overdue Deadline
                                  </span>
                                ) : daysLeft <= 3 ? (
                                  <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 inline-flex items-center gap-0.5 animate-pulse">
                                    <Clock className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                                    {daysLeft === 0 ? 'Due Today!' : `${daysLeft}d deadline!`}
                                  </span>
                                ) : daysLeft <= 7 ? (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 inline-flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                    {daysLeft}d deadline
                                  </span>
                                ) : null
                              )}
                              {/* High Priority Flag badge if not already shown via taskFlag */}
                              {isHighPriority && !item.taskFlag && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-red-50 text-red-700 dark:bg-red-950/80 dark:text-red-300 border border-red-200 dark:border-red-800 inline-flex items-center gap-0.5">
                                  <Zap className="w-2.5 h-2.5 text-red-500 shrink-0" />
                                  {item.priority === 'urgent' ? 'Urgent' : 'High'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-semibold mt-0.5 text-[11px]">
                              <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{item.hotelName || 'Property'}</span>
                              {isUAE && (
                                <span className="text-[9px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-1.5 py-0.2 rounded border border-emerald-200 dark:border-emerald-900">
                                  🇦🇪 UAE
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                              <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                              <span>{item.destinationCity || 'City'}, {item.destinationCountry || 'Country'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Commercial Type */}
                      <td className="py-3.5 px-3">
                        <div className="space-y-1">
                          {renderCommercialBadge(item)}
                          <div className="text-[10px] text-slate-500 font-medium capitalize">
                            {(item.contractType || 'annual_contract').replace(/_/g, ' ')}
                          </div>
                        </div>
                      </td>

                      {/* Owner / Market Manager */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 font-bold flex items-center justify-center text-[10px] shrink-0">
                            {(item.contractingOwner || 'M').charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {item.contractingOwner || 'Market Manager'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Market Manager
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3.5 px-3">
                        {renderPriorityBadge(item.priority)}
                      </td>

                      {/* Difficulty Level (1 to 10) & Live SLA Breach Countdown */}
                      <td className="py-3.5 px-3">
                        <div className="space-y-1.5">
                          {item.difficultyScore ? (
                            (() => {
                              const tier = getDifficultyTier(normalizedDiff);
                              const expTurnaround = item.expectedTurnaroundHours || calculateExpectedTurnaroundHours(normalizedDiff, isPromo);
                              return (
                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${tier.badgeClass}`}>
                                  <Flame className="w-3 h-3" />
                                  <span>Difficulty: {normalizedDiff}/10 &bull; {expTurnaround}h</span>
                                </span>
                              );
                            })()
                          ) : (
                            <div className="text-[10px] text-slate-400 italic">
                              {item.stage === 'contracting_approached' ? 'Set in Stage 2' : 'Pending 1-10 rating'}
                            </div>
                          )}
                          <SlaRowCountdownTimer ticket={item} />
                        </div>
                      </td>

                      {/* Sourcing & QC Workflow Action (Stage-Specific!) */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {/* Stage 1: Approached */}
                        {item.stage === 'contracting_approached' && (
                          <div className="space-y-1">
                            <div className="text-[10px] text-blue-700 dark:text-blue-300 font-bold flex items-center gap-1">
                              <span>Dispatched by MM</span>
                              <span>&rarr; Awaiting Sourcing</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleHandoverToSourcing(item.id)}
                              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2.5 rounded-lg text-[11px] transition flex items-center gap-1 shadow-2xs cursor-pointer"
                            >
                              <span>Handover to Sourcing</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {/* Stage 2: Assigned to Sourcing (Controlled by Yousef & Karim with 1-10 Difficulty) */}
                        {item.stage === 'assigned_to_sourcing' && (
                          <div className="space-y-1.5 min-w-[280px]">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-purple-700 dark:text-purple-300 font-bold flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                <span>Supervisor: Youssef & Karim</span>
                              </span>
                              <span className="text-slate-500 text-[10px] font-semibold">
                                SLA: {calculateExpectedTurnaroundHours(difficultySelection[item.id] ?? normalizedDiff, isPromo)}h
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <select
                                value={supervisorAssignee[item.id] || dataEntrySpecialists[0]?.name || ''}
                                onChange={(e) => setSupervisorAssignee({ ...supervisorAssignee, [item.id]: e.target.value })}
                                className="bg-white dark:bg-slate-800 border border-purple-300 dark:border-purple-800 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-slate-100 font-medium shadow-2xs flex-1 min-w-[130px]"
                              >
                                {dataEntrySpecialists.map((de) => (
                                  <option key={de.id} value={de.name}>
                                    👤 {de.name}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => handleDistributeToDataEntry(item.id)}
                                className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-1 px-2.5 rounded-lg text-[11px] transition flex items-center gap-1 shadow-2xs shrink-0 cursor-pointer"
                              >
                                <span>Distribute</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Dropdown 1 to 10 for Level of Easy & Difficulty */}
                            <div className="flex items-center gap-1.5 pt-1 border-t border-purple-100 dark:border-purple-900/50">
                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-0.5 shrink-0">
                                <Flame className="w-3 h-3 text-amber-500" />
                                <span>Diff (1-10):</span>
                              </span>
                              <select
                                value={difficultySelection[item.id] ?? normalizedDiff}
                                onChange={(e) => setDifficultySelection({ ...difficultySelection, [item.id]: Number(e.target.value) })}
                                className="bg-slate-50 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded px-1.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 flex-1"
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                                  let label = `Level ${val}`;
                                  if (val === 1 || val === 2) label = `${val} (Easy)`;
                                  if (val === 4 || val === 5) label = `${val} (Moderate)`;
                                  if (val === 7 || val === 8) label = `${val} (High Complexity)`;
                                  if (val === 10) label = `${val} (Max Difficulty)`;
                                  return (
                                    <option key={val} value={val}>
                                      {label}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          </div>
                        )}

                        {/* Stage 3: Data Entry */}
                        {item.stage === 'sourcing_data_entry' && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] text-amber-700 dark:text-amber-300 font-bold flex items-center justify-between">
                              <span>Loading: <strong>{item.sourcingDataEntryAgent || 'Assigned'}</strong></span>
                              <span className="font-mono bg-amber-100 dark:bg-amber-950 px-1 rounded text-amber-800 dark:text-amber-300">
                                Diff {normalizedDiff}/10
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCompleteDataEntryToQC(item.id)}
                              className="bg-amber-600 hover:bg-amber-700 text-white font-bold py-1 px-2.5 rounded-lg text-[11px] transition flex items-center gap-1 shadow-2xs cursor-pointer"
                            >
                              <span>Finish & Handover to QC</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {/* Stage 4: Assigned to QC (Controlled by Yousef & Karim with 1-10 Difficulty) */}
                        {item.stage === 'assigned_to_qc' && (
                          <div className="space-y-1.5 min-w-[280px]">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-cyan-700 dark:text-cyan-300 font-bold flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                <span>QC Assignment: Youssef & Karim</span>
                              </span>
                              <span className="text-slate-500 text-[10px] font-semibold">
                                Audit SLA: {Math.max(1, Math.round(calculateExpectedTurnaroundHours(difficultySelection[item.id] ?? normalizedDiff, isPromo) * 0.4))}h
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <select
                                value={supervisorAssignee[item.id] || qcSpecialists[0]?.name || ''}
                                onChange={(e) => setSupervisorAssignee({ ...supervisorAssignee, [item.id]: e.target.value })}
                                className="bg-white dark:bg-slate-800 border border-cyan-300 dark:border-cyan-800 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-slate-100 font-medium shadow-2xs flex-1 min-w-[130px]"
                              >
                                {qcSpecialists.map((qc) => (
                                  <option key={qc.id} value={qc.name}>
                                    🛡️ {qc.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAssignToQC(item.id)}
                                className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-1 px-2.5 rounded-lg text-[11px] transition flex items-center gap-1 shadow-2xs shrink-0 cursor-pointer"
                              >
                                <span>Assign QC</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Dropdown 1 to 10 for Easy and Difficulty */}
                            <div className="flex items-center gap-1.5 pt-1 border-t border-cyan-100 dark:border-cyan-900/50">
                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-0.5 shrink-0">
                                <Flame className="w-3 h-3 text-cyan-500" />
                                <span>Diff (1-10):</span>
                              </span>
                              <select
                                value={difficultySelection[item.id] ?? normalizedDiff}
                                onChange={(e) => setDifficultySelection({ ...difficultySelection, [item.id]: Number(e.target.value) })}
                                className="bg-slate-50 dark:bg-slate-800 border border-cyan-300 dark:border-cyan-700 rounded px-1.5 py-0.5 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 flex-1"
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                                  <option key={val} value={val}>
                                    {val}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}

                        {/* Stage 5: Quality Control (Handles sourcing_qc, revision_needed, and legacy missing_points) */}
                        {(item.stage === 'sourcing_qc' || item.stage === 'revision_needed' || item.stage === 'missing_points') && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] gap-2">
                              <div className="flex items-center gap-1">
                                <span className="text-indigo-700 dark:text-indigo-300 font-bold shrink-0">Auditor:</span>
                                <select
                                  value={item.sourcingQcAgent || qcSpecialists[0]?.name || 'Farah Sobhy'}
                                  onChange={(e) => updateContract(item.id, { sourcingQcAgent: e.target.value })}
                                  className="bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-800 dark:text-slate-200"
                                >
                                  {qcSpecialists.map((qc) => (
                                    <option key={qc.id} value={qc.name}>{qc.name}</option>
                                  ))}
                                </select>
                              </div>

                              {item.stage === 'revision_needed' ? (
                                <span className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold px-1.5 py-0.2 rounded border border-rose-300 text-[10px]">
                                  ⚠️ Revision Flagged
                                </span>
                              ) : (
                                <span className="bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 font-bold px-1.5 py-0.2 rounded text-[10px]">
                                  Under QC Audit
                                </span>
                              )}
                            </div>

                            {/* 5-point verification badge pills */}
                            <div className="flex items-center gap-1 text-[9px] font-mono">
                              <span className={`px-1.5 py-0.5 rounded border ${item.qcAudit?.ratesAccurate ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800'}`}>
                                Rates {item.qcAudit?.ratesAccurate ? '✓' : '—'}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${item.qcAudit?.allotmentAndCutoffVerified ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800'}`}>
                                Allot {item.qcAudit?.allotmentAndCutoffVerified ? '✓' : '—'}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${item.qcAudit?.cancellationPenaltiesChecked ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800'}`}>
                                Cancel {item.qcAudit?.cancellationPenaltiesChecked ? '✓' : '—'}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${item.qcAudit?.blackoutAndValidityDatesConfirmed ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800'}`}>
                                Dates {item.qcAudit?.blackoutAndValidityDatesConfirmed ? '✓' : '—'}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border ${item.qcAudit?.backOfficeReferenceMatch ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800'}`}>
                                Ref {item.qcAudit?.backOfficeReferenceMatch ? '✓' : '—'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 pt-0.5">
                              {canManageLive && (
                                <button
                                  type="button"
                                  onClick={() => handleApproveLive(item.id)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1 px-2.5 rounded-lg text-[11px] transition flex items-center gap-1 shadow-2xs cursor-pointer"
                                  title="Verify all 5 checklist points and publish LIVE"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{item.stage === 'revision_needed' ? 'Re-Audit & Set LIVE' : 'Approve LIVE'}</span>
                                </button>
                              )}

                              {item.stage !== 'revision_needed' && (
                                <button
                                  type="button"
                                  onClick={() => updateContract(item.id, { stage: 'revision_needed', lastUpdatedDate: new Date().toISOString().split('T')[0] })}
                                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:hover:bg-rose-900 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold py-1 px-2 rounded-lg text-[10px] transition cursor-pointer"
                                  title="Flag discrepancy back to Data Entry specialist"
                                >
                                  <span>Request Revision</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onSelectContract(item.id)}
                                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold py-1 px-2 rounded-lg text-[10px] transition cursor-pointer"
                              >
                                Open Audit
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Stage 6: Set Live */}
                        {item.stage === 'live_on_platform' && (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                🟢 LIVE ON EXTRANET
                              </span>
                              <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
                                {item.backOfficeCode || 'NOW-LIVE-2026'}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-2">
                              <span>Audited by: <strong>{item.sourcingQcAgent || 'QC Passed'}</strong></span>
                              <span className="text-emerald-600 font-semibold">&bull; 100% Bookable</span>
                            </div>
                            {canManageLive && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => onSelectContract(item.id)}
                                  className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold py-0.5 px-2 rounded text-[10px] transition cursor-pointer"
                                >
                                  Manage Live Deal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateContract(item.id, { stage: 'sourcing_qc', lastUpdatedDate: new Date().toISOString().split('T')[0] })}
                                  className="bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 dark:bg-slate-800 dark:hover:bg-rose-950 font-medium py-0.5 px-2 rounded text-[10px] transition border border-slate-200 dark:border-slate-700 cursor-pointer"
                                  title="Revert back to QC Audit if corrections needed"
                                >
                                  Re-Audit in QC
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Dates */}
                      <td className="py-3.5 px-3">
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                          {item.approachedDate || item.lastUpdatedDate}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {item.validTo ? `Till ${item.validTo}` : 'Active season'}
                        </div>
                        {(item.sharedBy || item.sharedDateTime) && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                            {item.sharedBy ? `${item.sharedBy}` : 'Shared'}
                            {item.sharedDateTime ? ` • ${formatSharedDateTimeDisplay(item.sharedDateTime)}` : ''}
                          </div>
                        )}
                        {daysLeft !== 9999 && (
                          <div className="pt-0.5">
                            {daysLeft < 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300">
                                Expired {Math.abs(daysLeft)}d ago
                              </span>
                            ) : daysLeft <= 3 ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 animate-pulse">
                                ⚡ {daysLeft === 0 ? 'Due Today' : `${daysLeft}d deadline`}
                              </span>
                            ) : daysLeft <= 7 ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300">
                                ⏰ {daysLeft}d deadline
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-medium text-slate-500">
                                {daysLeft}d validity
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => onSelectContract(item.id)}
                          className={`font-bold px-2.5 py-1.5 rounded-lg transition text-xs flex items-center gap-1 ml-auto shadow-2xs cursor-pointer ${
                            activeCategoryTab === 'sourcing_qc'
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              : activeCategoryTab === 'live_on_platform'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-slate-100 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span>
                            {activeCategoryTab === 'sourcing_qc' 
                              ? 'Audit & Review' 
                              : activeCategoryTab === 'live_on_platform' && canManageLive
                              ? 'Manage Live' 
                              : 'Open'}
                          </span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Table Footer with Summary and Pagination */}
        <div className="p-3 sm:px-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/50 dark:bg-slate-900/40">
          <div>
            Showing <strong className="text-slate-900 dark:text-white">{activeTabTickets.length}</strong> of{' '}
            <strong className="text-slate-900 dark:text-white">{stageCounts[activeCategoryTab] || 0}</strong> deals in{' '}
            <strong className="text-blue-600 dark:text-blue-400">{currentTabMeta.label}</strong>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px]">Category {currentTabMeta.num} of {visibleCategoryTabs.length}</span>
            <div className="flex items-center gap-1">
              <button
                disabled={visibleCategoryTabs.findIndex((t) => t.id === activeCategoryTab) <= 0}
                onClick={() => {
                  const prevIdx = visibleCategoryTabs.findIndex((t) => t.id === activeCategoryTab) - 1;
                  if (prevIdx >= 0) setActiveCategoryTab(visibleCategoryTabs[prevIdx].id);
                }}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800 transition"
              >
                &larr;
              </button>
              <button
                disabled={visibleCategoryTabs.findIndex((t) => t.id === activeCategoryTab) >= visibleCategoryTabs.length - 1}
                onClick={() => {
                  const nextIdx = visibleCategoryTabs.findIndex((t) => t.id === activeCategoryTab) + 1;
                  if (nextIdx < visibleCategoryTabs.length) setActiveCategoryTab(visibleCategoryTabs[nextIdx].id);
                }}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800 transition"
              >
                &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Yousef Ahmed & Karim Khamis Direct Supervision Pool Modal */}
      {showSupervisionModal && (
        <DirectSupervisionPoolModal
          onClose={() => setShowSupervisionModal(false)}
          onSelectContract={onSelectContract}
        />
      )}

      {/* Market Managers Dispatch: Shifting Report Modal (Report Only - No Ticket Created) */}
      {showShiftingModal && (
        <MMShiftingReportModal
          isOpen={showShiftingModal}
          onClose={() => setShowShiftingModal(false)}
        />
      )}

      {/* Market Managers Dispatch: Booking Issues Report Modal (Report Only - No Ticket Created) */}
      {showBookingIssuesModal && (
        <BookingIssuesReportModal
          onClose={() => setShowBookingIssuesModal(false)}
        />
      )}

      {/* Sourcing Leadership: Assign Minus Points Modal (Amer, Yousef & Karim Exclusive Authority) */}
      {showPenaltyModal && (
        <AssignPenaltyModal
          isOpen={showPenaltyModal}
          onClose={() => setShowPenaltyModal(false)}
        />
      )}
    </div>
  );
};
