import React, { useState, useMemo, useEffect } from 'react';
import { isSourcingSupervisor, canSourcingStaffViewContract } from '../utils/sourcingAccess.ts';
import { 
  Database, 
  CheckCheck, 
  Radio, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRight, 
  Building, 
  MapPin, 
  FileText, 
  ShieldCheck, 
  UserCheck, 
  Clock, 
  ExternalLink,
  ChevronRight,
  Info,
  Users,
  MessageSquare,
  Send,
  Flag,
  CornerUpLeft,
  X,
  ListChecks
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { formatSharedDateTimeDisplay } from '../utils/contractShareUtils.ts';
import type { ContractPromotionItem, TaskFlag, StaffColorFlag, MissingPointInquiry } from '../types/crm.ts';
import { 
  isDataEntryReadyForQC, 
  isReadyToGoLive, 
  getCompletedTasksCount,
  DEFAULT_TASK_FLAGS,
  DEFAULT_STAFF_COLORS,
  validateMarketManagerChecklist,
  calculateExpectedTurnaroundHours,
  normalizeDifficulty,
  getSLAIndicator
} from '../utils/crmLogic.ts';
import { SlaTicketTimerBadge, SlaRealtimeAlertBanner, SlaRowCountdownTimer } from './SlaTicketTimerBadge.tsx';
import {
  hasSupervisionReturnApproval,
  getSourcingReturnTabQueues,
  RETURN_DECISION_SUPERVISORS,
  getDefaultReturnDecisionSupervisor,
  resolveReturnDecisionSupervisor,
} from '../utils/missingPointsUtils.ts';
import { matchesContractHeaderSearch, canManageLiveContracts } from '../utils/rolePermissions.ts';

interface SourcingTwoLevelHubProps {
  onSelectContract: (id: string) => void;
}

export const SourcingTwoLevelHub: React.FC<SourcingTwoLevelHubProps> = ({ onSelectContract }) => {
  const { 
    contracts, 
    updateDataEntryChecklist, 
    auditAndReviewQC, 
    teamMembers,
    distributeTaskWithFlags,
    openSourcingTicket,
    toggleTicketBreakPause,
    sendMissingPointInquiry,
    resolveMissingPointInquiry,
    requestTicketReturnFromDEorQC,
    supervisionApproveTicketReturn,
    supervisionRejectTicketReturn,
    supervisionReassignReturnedTicket,
    currentUser,
    searchQuery
  } = useCRM();

  const [activeTab, setActiveTab] = useState<'level1_data_entry' | 'level2_qc' | 'supervision_gate' | 'live_contracts'>(() =>
    currentUser?.role === 'sourcing_qc' ? 'level2_qc' : 'level1_data_entry'
  );
  const [selectedContractForQC, setSelectedContractForQC] = useState<ContractPromotionItem | null>(null);
  const [selectedContractForInquiry, setSelectedContractForInquiry] = useState<ContractPromotionItem | null>(null);
  const [inquiryMissingPoints, setInquiryMissingPoints] = useState<string[]>([]);
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [inquiryModalError, setInquiryModalError] = useState<string | null>(null);
  const [inquirySubmissionToast, setInquirySubmissionToast] = useState<string | null>(null);
  const [inquirySentBy, setInquirySentBy] = useState('Sourcing Data Entry Desk');

  // Inline "Return to MM" tab form state (always submits to Sourcing Supervision Approval first)
  const [tabReturnContractId, setTabReturnContractId] = useState<string>('');
  const [tabReturnMissingPoints, setTabReturnMissingPoints] = useState<string[]>([]);
  const [tabReturnNotes, setTabReturnNotes] = useState<string>('');
  const [tabReturnError, setTabReturnError] = useState<string | null>(null);
  const [tabReturnSentBy, setTabReturnSentBy] = useState<string>(() => {
    if (currentUser?.role === 'sourcing_qc') return `${currentUser.name} (Quality Control Specialist)`;
    if (currentUser?.role === 'sourcing_data_entry') return `${currentUser.name} (Data Entry Specialist)`;
    return 'Sourcing Data Entry Desk';
  });

  useEffect(() => {
    if (currentUser?.role === 'sourcing_qc') {
      setActiveTab('level2_qc');
      setTabReturnSentBy(`${currentUser.name} (Quality Control Specialist)`);
    } else if (currentUser?.role === 'sourcing_data_entry') {
      setActiveTab('level1_data_entry');
      setTabReturnSentBy(`${currentUser.name} (Data Entry Specialist)`);
    }
  }, [currentUser?.role, currentUser?.name]);

  // Supervision approval, rejection, and reassignment state
  const [supervisionApprovalNotes, setSupervisionApprovalNotes] = useState<Record<string, string>>({});
  const [supervisionDecisionByMap, setSupervisionDecisionByMap] = useState<Record<string, string>>({});
  const [supervisionReassignStaff, setSupervisionReassignStaff] = useState<Record<string, string>>({});
  const [supervisionReassignStage, setSupervisionReassignStage] = useState<Record<string, 'sourcing_data_entry' | 'sourcing_qc'>>({});
  const [supervisionReassignNotes, setSupervisionReassignNotes] = useState<Record<string, string>>({});

  const [qcNotes, setQcNotes] = useState('');
  const [feedbackError, setFeedbackError] = useState('');

  // Sourcing team members
  const sourcingLeaders = teamMembers.filter((m) => m.role === 'sourcing_leadership');
  const dataEntryAgents = teamMembers.filter((m) => m.role === 'sourcing_data_entry');
  const qcAgents = teamMembers.filter((m) => m.role === 'sourcing_qc');

  // User authorization & isolation checks
  const isSupervisor = isSourcingSupervisor(currentUser);
  const isDataEntrySpecialist = currentUser?.role === 'sourcing_data_entry';
  const isQcSpecialist = currentUser?.role === 'sourcing_qc';
  const canManageLive = canManageLiveContracts(currentUser);

  useEffect(() => {
    if (!canManageLive && activeTab === 'live_contracts') {
      setActiveTab('level1_data_entry');
    }
  }, [canManageLive, activeTab]);

  // Queues with strict isolation & global header search: Specialists only see their assigned tickets, Supervisors see all
  const dataEntryQueue = useMemo(() => {
    return contracts.filter((c) => {
      const isStageMatch = c.stage === 'sourcing_data_entry' || c.stage === 'assigned_to_sourcing' || c.stage === 'revision_needed';
      if (!isStageMatch) return false;
      if (!matchesContractHeaderSearch(c, searchQuery)) return false;
      if (isSupervisor) return true;
      if (isDataEntrySpecialist) {
        return c.sourcingDataEntryAgent === currentUser?.name || c.assignedSourcingAgent === currentUser?.name;
      }
      return canSourcingStaffViewContract(c, currentUser);
    });
  }, [contracts, currentUser, isSupervisor, isDataEntrySpecialist, searchQuery]);

  const qcQueue = useMemo(() => {
    return contracts.filter((c) => {
      if (c.stage !== 'sourcing_qc') return false;
      if (!matchesContractHeaderSearch(c, searchQuery)) return false;
      if (isSupervisor) return true;
      if (isQcSpecialist) {
        return c.sourcingQcAgent === currentUser?.name;
      }
      return canSourcingStaffViewContract(c, currentUser);
    });
  }, [contracts, currentUser, isSupervisor, isQcSpecialist, searchQuery]);

  const liveContracts = useMemo(() => {
    return contracts.filter((c) => {
      if (c.stage !== 'live_on_platform') return false;
      if (!matchesContractHeaderSearch(c, searchQuery)) return false;
      if (isSupervisor) return true;
      return canSourcingStaffViewContract(c, currentUser);
    });
  }, [contracts, currentUser, isSupervisor, searchQuery]);

  // Sourcing "Return to MM" Tab Queues (Isolated per specialist; full view for Supervisors)
  const {
    eligibleTicketsToReturn,
    pendingApproval: pendingReturnApprovals,
    pendingReassign: pendingReassignments,
    awaitingMmResponse: approvedAssignedToMm,
    rejectedReturns,
  } = useMemo(
    () => getSourcingReturnTabQueues(contracts, currentUser),
    [contracts, currentUser]
  );
  const defaultDecisionSupervisor = useMemo(
    () => getDefaultReturnDecisionSupervisor(currentUser?.name),
    [currentUser?.name]
  );

  useEffect(() => {
    if (eligibleTicketsToReturn.length === 0) {
      setTabReturnContractId('');
    } else if (!eligibleTicketsToReturn.some((c) => c.id === tabReturnContractId)) {
      setTabReturnContractId(eligibleTicketsToReturn[0].id);
    }
  }, [eligibleTicketsToReturn, tabReturnContractId]);

  const handleSubmitTabReturnToMM = (e: React.FormEvent) => {
    e.preventDefault();
    setTabReturnError(null);
    const targetContract = eligibleTicketsToReturn.find((c) => c.id === tabReturnContractId);
    if (!targetContract) {
      setTabReturnError('Please select a ticket to return.');
      return;
    }
    if (!tabReturnNotes.trim()) {
      setTabReturnError('Please enter what is missing and what to inquire about in the free-text box.');
      return;
    }

    const pointsToSubmit =
      tabReturnMissingPoints.length > 0 ? tabReturnMissingPoints : ['Custom Free-Text Inquiry'];
    const requesterLabel =
      tabReturnSentBy ||
      (currentUser?.role === 'sourcing_qc'
        ? `${currentUser.name} (Quality Control Specialist)`
        : currentUser?.role === 'sourcing_data_entry'
        ? `${currentUser.name} (Data Entry Specialist)`
        : currentUser?.name || 'Sourcing Data Entry Desk');

    requestTicketReturnFromDEorQC(
      targetContract.id,
      pointsToSubmit,
      tabReturnNotes.trim(),
      requesterLabel
    );

    setTabReturnMissingPoints([]);
    setTabReturnNotes('');
    setInquirySubmissionToast(
      `Return request for "${targetContract.hotelName}" sent to Sourcing Supervision Approval (Direct Supervision Pool) BEFORE assigning back to Market Manager ${targetContract.contractingOwner}.`
    );
    setTimeout(() => setInquirySubmissionToast(null), 6000);
  };

  const handleQuickToggleDataEntry = (
    contractId: string, 
    field: keyof ContractPromotionItem['dataEntry'], 
    currentVal: boolean
  ) => {
    openSourcingTicket(contractId);
    updateDataEntryChecklist(contractId, { [field]: !currentVal });
  };

  const handleSubmitToQC = (contract: ContractPromotionItem) => {
    const ready = isDataEntryReadyForQC(contract.dataEntry);
    if (!ready) {
      alert('Please complete all 6 loading tasks before submitting this contract to Quality Control.');
      return;
    }
    updateDataEntryChecklist(contract.id, {}, true);
  };

  const handleSendInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContractForInquiry) return;
    setInquiryModalError(null);
    if (!inquiryNotes.trim()) {
      setInquiryModalError('Please enter what is missing and what to inquire about in the free-text box.');
      return;
    }

    const targetHotel = selectedContractForInquiry.hotelName;
    const targetMM = selectedContractForInquiry.contractingOwner;

    sendMissingPointInquiry(
      selectedContractForInquiry.id,
      inquiryMissingPoints.length > 0 ? inquiryMissingPoints : ['Custom Free-Text Inquiry'],
      inquiryNotes.trim(),
      inquirySentBy
    );

    setSelectedContractForInquiry(null);
    setInquiryMissingPoints([]);
    setInquiryNotes('');
    setInquirySubmissionToast(
      `Return request for "${targetHotel}" submitted to Direct Supervision Pool for Youssef Ahmed / Karim Khamis approval before assigning back to Market Manager ${targetMM}.`
    );
    setTimeout(() => setInquirySubmissionToast(null), 5500);
  };

  const checklistOptionCandidates = [
    'Duration: Missing seasonal band or dates',
    'Currency: Not clearly stated',
    'Markets: All Markets vs Exclusivity not stated',
    'Allotment: Free Sale or room count undefined',
    'Release Period: Cut-off days not specified',
    'Children Policy: Age limits or charges undefined',
    'Cancellation Policy: Penalties or deadlines missing',
    'Extra-Bed: Triple rate or third adult surcharge missing',
    'Meal Plan: Board basis (RO/BB/HB/FB/AI) undefined',
    'Payment: VCC vs Credit Facility undefined',
    'Tax/VAT: Inclusive vs Subject To undefined',
    'Mailing List: Hotel reservation or Nirvana email missing',
  ];

  return (
    <div className="space-y-5">
      {/* Leadership & Workflow Ribbon */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 border border-indigo-800/40 rounded-xl p-4 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded">
                Nirvana Over The World &bull; Sourcing Hub
              </span>
              <span className="text-xs text-slate-300 font-medium">Task Distribution & Quality Assurance</span>
            </div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Two-Level Sourcing Operations & Task Flag Allocation
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Supervised by <strong className="text-white">Youssef Ahmed (Sourcing Assistant Manager)</strong> and <strong className="text-white">Karim Khamis (Sourcing Supervisor)</strong>. Distribute incoming contracts/promos to Sourcing Data Entry staff using <strong className="text-amber-300">Task Category Flags</strong> & <strong className="text-blue-300">Staff Color Flags</strong>. If any point is missing, send the ticket back to the Market Manager.
            </p>
          </div>

          {/* Sourcing Leadership Quick Badges (Supervisors only) */}
          {isSupervisor && (
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700/80 shrink-0 space-y-1.5">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                Sourcing Task Allocators:
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span className="text-xs font-bold text-white">Youssef Ahmed</span>
                  <span className="text-[10px] text-slate-400">(Asst. Manager)</span>
                </div>
                <span className="text-slate-600">&bull;</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                  <span className="text-xs font-bold text-white">Karim Khamis</span>
                  <span className="text-[10px] text-slate-400">(Supervisor)</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-800 text-xs">
          <button
            onClick={() => setActiveTab('level1_data_entry')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition ${
              activeTab === 'level1_data_entry'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Level 1: Data Entry Loading ({dataEntryQueue.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('level2_qc')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition ${
              activeTab === 'level2_qc'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Level 2: QC Audit Leads ({qcQueue.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('supervision_gate')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition relative ${
              activeTab === 'supervision_gate'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
            title="Request returning a ticket to Market Manager — routes to Sourcing Supervision Approval before assigning to MM"
          >
            <CornerUpLeft className="w-3.5 h-3.5 text-rose-300" />
            <span>Return to MM</span>
            <span className="text-[10px] opacity-80 font-medium hidden sm:inline">(Supervision Approval)</span>
            {(pendingReturnApprovals.length + pendingReassignments.length) > 0 && (
              <span className="bg-amber-400 text-black text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-xs">
                {pendingReturnApprovals.length + pendingReassignments.length}
              </span>
            )}
          </button>

          {canManageLive && (
            <button
              onClick={() => setActiveTab('live_contracts')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition ${
                activeTab === 'live_contracts'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-emerald-300" />
              <span>Set LIVE on Platform ({liveContracts.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-Time SLA Ticket Alert Monitor (Green <80%, Yellow >=80%, Red >=100%) */}
      <SlaRealtimeAlertBanner contracts={contracts} onSelectTicket={onSelectContract} />

      {inquirySubmissionToast && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{inquirySubmissionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setInquirySubmissionToast(null)}
            className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: LEVEL 1 DATA ENTRY LOADING */}
      {activeTab === 'level1_data_entry' && (
        <div className="space-y-4">
          {/* Isolation banner for Sourcing Specialist */}
          {!isSupervisor && (
            <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-700/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200 shadow-sm">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <div className="font-bold text-indigo-950 dark:text-white flex items-center gap-2 flex-wrap">
                    <span>Personal Queue &bull; {currentUser?.name || 'Sourcing Specialist'}</span>
                    <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-2 py-0.2 rounded font-semibold">
                      Private View Active
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5">
                    You can only view and manage tickets assigned directly to you ({dataEntryQueue.length} tickets). Sourcing Supervision manages task distribution.
                  </p>
                </div>
              </div>
              <div className="text-[11px] font-mono text-indigo-800 dark:text-indigo-300 bg-white/80 dark:bg-black/40 px-2.5 py-1 rounded border border-indigo-200 dark:border-indigo-800/60">
                Colleagues' Tickets: Isolated
              </div>
            </div>
          )}

          {/* Staff Availability Bar & Legend (Visible to Sourcing Supervision) */}
          {isSupervisor ? (
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                  <Users className="w-4 h-4 text-blue-500" />
                  <span>Sourcing Loading Team ({dataEntryAgents.length} Specialists & Live Workload):</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Free / Available</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500 inline-block animate-pulse" /> Busy with Tickets</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                {dataEntryAgents.map((staff) => {
                  const colorInfo = DEFAULT_STAFF_COLORS[staff.name] || { hexCode: '#3B82F6', textClass: 'text-blue-600' };
                  const activeCount = contracts.filter((c) => 
                    c.sourcingDataEntryAgent === staff.name && 
                    (c.stage === 'sourcing_data_entry' || c.stage === 'assigned_to_sourcing' || c.stage === 'revision_needed')
                  ).length;
                  const isBusy = activeCount > 0;

                  return (
                    <div
                      key={staff.id}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition ${
                        isBusy 
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: staff.staffColorHex || colorInfo.hexCode }}
                      />
                      <span className="font-bold text-slate-900 dark:text-white">{staff.name}</span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-1 ${
                        isBusy 
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200' 
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isBusy ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                        <span>{isBusy ? `Busy (${activeCount})` : 'Free'}</span>
                      </span>
                      {staff.leaveStatus === 'short_leave' && (
                        <span className="text-[9px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 px-1 rounded">Leave</span>
                      )}
                      {staff.leaveStatus === 'yearly_vacation' && (
                        <span className="text-[9px] bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 px-1 rounded">Vacation</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}


          {/* Sourcing Queue List */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {dataEntryQueue.length === 0 ? (
              <div className="col-span-2 text-center py-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 text-sm">
                No contracts currently awaiting data entry loading.
              </div>
            ) : (
              dataEntryQueue.map((item) => {
                const tasksCompleted = getCompletedTasksCount(item.dataEntry);
                const isReady = tasksCompleted === 6;
                const staffColor = DEFAULT_STAFF_COLORS[item.sourcingDataEntryAgent || ''] || item.staffColorFlag;
                const diffScore = normalizeDifficulty(item.difficultyScore || 5);
                const expectedHours = item.expectedTurnaroundHours || calculateExpectedTurnaroundHours(diffScore);
                const actualHours = item.actualTurnaroundHours;
                const slaIndicator = actualHours ? getSLAIndicator(actualHours, expectedHours) : null;

                return (
                  <div
                    key={item.id}
                    data-testid="sourcing-l1-ticket"
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-600 transition space-y-3.5"
                  >
                    {/* Header with Metadata & Consistent Status Tags */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Category 1: Task Flag */}
                          {item.taskFlag ? (
                            <span className={`inline-flex items-center gap-1 h-6 px-2.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${item.taskFlag.badgeBg} ${item.taskFlag.badgeText} ${item.taskFlag.borderColor}`}>
                              <Flag className="w-3 h-3 shrink-0" />
                              <span>{item.taskFlag.label}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 whitespace-nowrap">
                              {item.contractType.replace(/_/g, ' ')}
                            </span>
                          )}

                          {/* Category 2: Staff Color Flag */}
                          {item.sourcingDataEntryAgent && (
                            <span 
                              className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold text-white whitespace-nowrap"
                              style={{ backgroundColor: staffColor?.hexCode || '#2563EB' }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                              <span>{item.sourcingDataEntryAgent}</span>
                            </span>
                          )}

                          {/* SLA Progression Scale */}
                          <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 tabular-nums whitespace-nowrap">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>{diffScore} Pts &bull; Max {expectedHours}h SLA</span>
                          </span>

                          {/* Staff Turnaround Indicator */}
                          {slaIndicator ? (
                            <span className={`inline-flex items-center gap-1 h-6 px-2.5 rounded-lg text-[11px] font-semibold border tabular-nums whitespace-nowrap ${slaIndicator.badgeClass}`}>
                              <span>{actualHours}h</span>
                              <span>({slaIndicator.formattedDiff})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 tabular-nums whitespace-nowrap">
                              Target &le; {expectedHours}h
                            </span>
                          )}

                          {item.stage === 'revision_needed' && (
                            <span className="inline-flex items-center h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 whitespace-nowrap">
                              Missing Point / Revision
                            </span>
                          )}
                        </div>

                        <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                          {item.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <strong className="font-semibold text-slate-800 dark:text-slate-100">{item.hotelName}</strong>
                            <span>({item.destinationCity}, {item.destinationCountry})</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex lg:flex-col items-center lg:items-end justify-between gap-1.5 shrink-0">
                        <span className="inline-flex items-center h-6 px-2.5 rounded-lg font-mono font-bold text-xs text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 tabular-nums whitespace-nowrap">
                          {item.currency || 'USD'}
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          Approached by <strong className="font-semibold text-slate-700 dark:text-slate-200">{item.contractingOwner}</strong>
                        </span>
                        {(item.sharedBy || item.sharedDateTime) && (
                          <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 font-mono tabular-nums whitespace-nowrap">
                            {item.sharedBy ? `Shared: ${item.sharedBy}` : 'Shared'}
                            {item.sharedDateTime ? ` • ${formatSharedDateTimeDisplay(item.sharedDateTime)}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Real-Time Ticket Duration SLA Timer (Starts independently when THIS ticket is opened) */}
                    <div className="pt-0.5">
                      <SlaTicketTimerBadge
                        ticket={item}
                        showSimControls={true}
                        canStartTicket={!isSupervisor && (item.sourcingDataEntryAgent === currentUser?.name || item.assignedSourcingAgent === currentUser?.name)}
                        onOpenTicket={() => {
                          openSourcingTicket(item.id);
                          onSelectContract(item.id);
                        }}
                        onToggleBreak={() => toggleTicketBreakPause(item.id)}
                      />
                    </div>

                    {/* Return Request / Supervision Approval Status Notice */}
                    {item.inquiries && item.inquiries.length > 0 && (
                      item.inquiries[0].status === 'pending_supervision_approval' ||
                      (item.inquiries[0].status === 'pending_mm_response' && !hasSupervisionReturnApproval(item.inquiries[0])) ? (
                        <div className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-lg p-2.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Return to MM Requested &bull; Pending Sourcing Supervision Approval:</span>
                          </div>
                          <ul className="list-disc list-inside text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                            {item.inquiries[0].missingPoints.map((mp, idx) => (
                              <li key={idx}>{mp}</li>
                            ))}
                          </ul>
                          <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-1 italic">
                            "{item.inquiries[0].inquiryNotes}" &bull; Requested by {item.inquiries[0].sentBy}
                          </p>
                        </div>
                      ) : item.inquiries[0].status === 'pending_mm_response' && hasSupervisionReturnApproval(item.inquiries[0]) ? (
                        <div className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-lg p-2.5 text-xs text-red-900 dark:text-red-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-bold">
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                            <span>Supervision Approved ({item.inquiries[0].supervisionApprovedBy}) &bull; Returned to {item.contractingOwner}:</span>
                          </div>
                          <ul className="list-disc list-inside text-[11px] text-red-800 dark:text-red-300 space-y-0.5">
                            {item.inquiries[0].missingPoints.map((mp, idx) => (
                              <li key={idx}>{mp}</li>
                            ))}
                          </ul>
                          <p className="text-[10px] text-slate-500 mt-1 italic">
                            Notes: "{item.inquiries[0].inquiryNotes}" &bull; Requested by {item.inquiries[0].sentBy}
                          </p>
                        </div>
                      ) : null
                    )}

                    {/* Task Assignment Controls (Supervisors only) vs Assigned Status (Specialist) */}
                    {isSupervisor ? (
                      <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Assign To Staff:</span>
                          <select
                            value={item.sourcingDataEntryAgent || ''}
                            onChange={(e) => {
                              const newStaffName = e.target.value;
                              const staffFlag = DEFAULT_STAFF_COLORS[newStaffName];
                              distributeTaskWithFlags(
                                item.id,
                                newStaffName,
                                item.taskFlag || DEFAULT_TASK_FLAGS[0],
                                staffFlag,
                                'Youssef Ahmed'
                              );
                            }}
                            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
                          >
                            <option value="">Select Sourcing Specialist...</option>
                            {dataEntryAgents.map((staff) => (
                              <option key={staff.id} value={staff.name}>
                                {staff.name} {staff.leaveStatus && staff.leaveStatus !== 'active_duty' ? `(${staff.leaveStatus.replace(/_/g, ' ')})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Task Flag:</span>
                          <select
                            value={item.taskFlag?.id || ''}
                            onChange={(e) => {
                              const flag = DEFAULT_TASK_FLAGS.find((f) => f.id === e.target.value);
                              if (flag) {
                                distributeTaskWithFlags(
                                  item.id,
                                  item.sourcingDataEntryAgent || 'Ezz Ayman',
                                  flag,
                                  item.staffColorFlag,
                                  'Karim Khamis'
                                );
                              }
                            }}
                            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
                          >
                            {DEFAULT_TASK_FLAGS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label} ({f.colorName})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-500">Assigned Specialist:</span>
                          <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span 
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: staffColor?.hexCode || '#2563EB' }}
                            />
                            {item.sourcingDataEntryAgent || currentUser?.name}
                          </span>
                        </div>
                        {item.taskFlag && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${item.taskFlag.badgeBg} ${item.taskFlag.badgeText} ${item.taskFlag.borderColor}`}>
                            {item.taskFlag.label}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 6 Core Data Entry Loading Checklist */}
                    <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span>Back-Office Loading Tasks:</span>
                        <span className={`font-semibold ${isReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                          {tasksCompleted}/6 Complete
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.ratePlansLoaded}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'ratePlansLoaded', item.dataEntry.ratePlansLoaded)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.ratePlansLoaded ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            1. Rate plans & seasons
                          </span>
                        </label>

                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.roomCategoriesMapped}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'roomCategoriesMapped', item.dataEntry.roomCategoriesMapped)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.roomCategoriesMapped ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            2. Room category mapping
                          </span>
                        </label>

                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.inventoryAllotmentsConfigured}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'inventoryAllotmentsConfigured', item.dataEntry.inventoryAllotmentsConfigured)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.inventoryAllotmentsConfigured ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            3. Daily allotments & cut-off
                          </span>
                        </label>

                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.mealPlansSet}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'mealPlansSet', item.dataEntry.mealPlansSet)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.mealPlansSet ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            4. Meal plans (RO/BB/HB/FB/AI)
                          </span>
                        </label>

                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.cancellationPoliciesLoaded}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'cancellationPoliciesLoaded', item.dataEntry.cancellationPoliciesLoaded)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.cancellationPoliciesLoaded ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            5. Cancellation policies
                          </span>
                        </label>

                        <label className="flex items-center gap-2 p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.dataEntry.taxesAndServiceChargesVerified}
                            onChange={() => handleQuickToggleDataEntry(item.id, 'taxesAndServiceChargesVerified', item.dataEntry.taxesAndServiceChargesVerified)}
                            className="rounded text-blue-600"
                          />
                          <span className={item.dataEntry.taxesAndServiceChargesVerified ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                            6. Taxes & city fees
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Actions Toolbar */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* RETURN TO MM VIA SOURCING SUPERVISION APPROVAL BUTTON */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedContractForInquiry(item);
                            setInquiryMissingPoints([]);
                            setInquiryNotes('');
                            setInquiryModalError(null);
                            const deSender =
                              currentUser?.role === 'sourcing_data_entry'
                                ? currentUser.name
                                : item.sourcingDataEntryAgent;
                            setInquirySentBy(
                              deSender
                                ? `${deSender} (Data Entry Specialist)`
                                : 'Sourcing Data Entry Desk'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-900 transition whitespace-nowrap cursor-pointer"
                          title="Request returning ticket to Market Manager through Sourcing Supervision approval"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span>Return to MM (Via Supervision Approval)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectContract(item.id)}
                          className="inline-flex items-center h-8 px-3 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 transition whitespace-nowrap cursor-pointer"
                        >
                          Checklist Details
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSubmitToQC(item)}
                        disabled={!isReady}
                        className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                          isReady
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs cursor-pointer'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <span>Send to Level 2 (QC)</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LEVEL 2 QUALITY CONTROL AUDIT LEADS */}
      {activeTab === 'level2_qc' && (
        <div className="space-y-4">
          {/* Isolation banner for QC Specialist */}
          {!isSupervisor && (
            <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-700/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200 shadow-sm">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <div className="font-bold text-indigo-950 dark:text-white flex items-center gap-2 flex-wrap">
                    <span>Personal QC Queue &bull; {currentUser?.name || 'QC Specialist'}</span>
                    <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900/80 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 px-2 py-0.2 rounded font-semibold">
                      Private View Active
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5">
                    Showing only tickets assigned to you for QC audit ({qcQueue.length} tickets). Sourcing leadership manages team distributions.
                  </p>
                </div>
              </div>
              <div className="text-[11px] font-mono text-indigo-800 dark:text-indigo-300 bg-white/80 dark:bg-black/40 px-2.5 py-1 rounded border border-indigo-200 dark:border-indigo-800/60">
                Colleagues' QC Tickets: Isolated
              </div>
            </div>
          )}

          {/* QC Team Legend & Live Workload (Visible to Sourcing Supervision) */}
          {isSupervisor ? (
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-xs">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-500" />
                  <span>The {qcAgents.length} Quality Control Specialists (Live Availability):</span>
                </span>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Free</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500 inline-block animate-pulse" /> Busy with Audits</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {qcAgents.map((qc) => {
                  const activeAudits = contracts.filter((c) => 
                    c.sourcingQcAgent === qc.name && 
                    (c.stage === 'sourcing_qc' || c.stage === 'assigned_to_qc')
                  ).length;
                  const isBusy = activeAudits > 0;

                  return (
                    <span
                      key={qc.id}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition ${
                        isBusy 
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200' 
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${isBusy ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                      <span className="font-bold">{qc.name}</span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full ${
                        isBusy ? 'bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-200' : 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-200'
                      }`}>
                        {isBusy ? `Busy (${activeAudits})` : 'Free'}
                      </span>
                      {qc.isCurrentStopSellDuty && (
                        <span className="text-[9px] bg-indigo-600 text-white px-1.5 rounded-full font-bold">Stop-Sell Duty</span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            {qcQueue.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 text-sm">
                No contracts currently waiting for Quality Control review.
              </div>
            ) : (
              qcQueue.map((item) => {
                const diffScore = normalizeDifficulty(item.difficultyScore || 5);
                const expectedHours = item.expectedTurnaroundHours || calculateExpectedTurnaroundHours(diffScore);
                const actualHours = item.actualTurnaroundHours;
                const slaIndicator = actualHours ? getSLAIndicator(actualHours, expectedHours) : null;

                return (
                  <div
                    key={item.id}
                    data-testid="sourcing-l2-ticket"
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-600 transition space-y-3.5"
                  >
                    {/* Row 1: Title, Clean Metadata Line & Uniform Status Tags */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                          {item.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Hotel:</span>
                            <strong className="font-semibold text-slate-900 dark:text-white">
                              {item.hotelName}
                            </strong>
                            <span className="text-slate-500 dark:text-slate-400">
                              ({item.destinationCountry})
                            </span>
                          </span>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            &middot;
                          </span>
                          <span>
                            Loaded By:{' '}
                            <strong className="font-semibold text-slate-900 dark:text-white">
                              {item.dataEntry.loadedBy || item.sourcingDataEntryAgent || 'Unassigned'}
                            </strong>
                          </span>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            &middot;
                          </span>
                          <span>
                            Currency:{' '}
                            <strong className="font-mono font-bold text-slate-900 dark:text-white">
                              {item.currency || 'USD'}
                            </strong>
                          </span>
                          {(item.sharedBy || item.sharedDateTime) && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                &middot;
                              </span>
                              <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300 font-semibold">
                                {item.sharedBy ? `Shared: ${item.sharedBy}` : 'Shared'}
                                {item.sharedDateTime ? ` (${formatSharedDateTimeDisplay(item.sharedDateTime)})` : ''}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.taskFlag && (
                          <span
                            className={`inline-flex items-center h-6 px-2.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${item.taskFlag.badgeBg} ${item.taskFlag.badgeText} ${item.taskFlag.borderColor}`}
                          >
                            {item.taskFlag.label}
                          </span>
                        )}

                        {/* SLA Progression Scale */}
                        <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 tabular-nums whitespace-nowrap">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{diffScore} Pts &bull; Max {expectedHours}h SLA</span>
                        </span>

                        {/* Staff Turnaround Indicator */}
                        {slaIndicator ? (
                          <span
                            className={`inline-flex items-center gap-1 h-6 px-2.5 rounded-lg text-[11px] font-semibold border tabular-nums whitespace-nowrap ${slaIndicator.badgeClass}`}
                          >
                            <span>{actualHours}h</span>
                            <span>({slaIndicator.formattedDiff})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center h-6 px-2.5 rounded-lg text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 tabular-nums whitespace-nowrap">
                            Target &le; {expectedHours}h
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Full-Width Real-Time Ticket SLA Timer */}
                    <SlaTicketTimerBadge
                      ticket={item}
                      showSimControls={true}
                      canStartTicket={!isSupervisor && item.sourcingQcAgent === currentUser?.name}
                      onOpenTicket={() => {
                        openSourcingTicket(item.id);
                        onSelectContract(item.id);
                      }}
                      onToggleBreak={() => toggleTicketBreakPause(item.id)}
                    />

                    {/* Return Request / Supervision Approval Status Notice on QC Card */}
                    {item.inquiries && item.inquiries.length > 0 && (
                      item.inquiries[0].status === 'pending_supervision_approval' ||
                      (item.inquiries[0].status === 'pending_mm_response' && !hasSupervisionReturnApproval(item.inquiries[0])) ? (
                        <div className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-lg p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>Return to MM Requested &bull; Pending Sourcing Supervision Approval</span>
                          </div>
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            {item.inquiries[0].missingPoints.join(' | ')}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                            "{item.inquiries[0].inquiryNotes}" &bull; Requested by {item.inquiries[0].sentBy}
                          </p>
                        </div>
                      ) : item.inquiries[0].status === 'pending_mm_response' && hasSupervisionReturnApproval(item.inquiries[0]) ? (
                        <div className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-lg p-3 text-xs text-red-900 dark:text-red-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-bold">
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                            <span>Supervision Approved ({item.inquiries[0].supervisionApprovedBy}) &bull; Returned to {item.contractingOwner}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                            "{item.inquiries[0].inquiryNotes}"
                          </p>
                        </div>
                      ) : null
                    )}

                    {/* Row 3: Consistent Action Footer Toolbar (32px height, rounded-lg, zero wrapping) */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectContract(item.id)}
                          className="inline-flex items-center h-8 px-3 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 transition whitespace-nowrap cursor-pointer"
                        >
                          Audit Checklist
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedContractForInquiry(item);
                            setInquiryMissingPoints([]);
                            setInquiryNotes('');
                            setInquiryModalError(null);
                            const qcSender =
                              currentUser?.role === 'sourcing_qc'
                                ? currentUser.name
                                : item.sourcingQcAgent;
                            setInquirySentBy(
                              qcSender
                                ? `${qcSender} (Quality Control Specialist)`
                                : 'Quality Control Audit Desk'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 transition whitespace-nowrap cursor-pointer"
                          title="QC Audit: Request returning ticket to Market Manager through Sourcing Supervision approval due to missing points"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                          <span>Return to MM (Via Supervision Approval)</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const notes = prompt('Enter loading revision instructions for Data Entry team:');
                            if (notes && notes.trim()) {
                              auditAndReviewQC(
                                item.id,
                                {},
                                'request_revision',
                                item.sourcingQcAgent || 'Ammar',
                                notes.trim()
                              );
                            }
                          }}
                          className="inline-flex items-center h-8 px-3 rounded-lg text-xs font-semibold border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950 transition whitespace-nowrap cursor-pointer"
                          title="Return to Data Entry for loading corrections"
                        >
                          Return to Data Entry
                        </button>

                        {canManageLive && (
                          <button
                            type="button"
                            onClick={() => {
                              auditAndReviewQC(
                                item.id,
                                {
                                  ratesAccurate: true,
                                  allotmentAndCutoffVerified: true,
                                  cancellationPenaltiesChecked: true,
                                  blackoutAndValidityDatesConfirmed: true,
                                  backOfficeReferenceMatch: true,
                                },
                                'approve_live',
                                qcAgents[0]?.name || 'Farah Sobhy',
                                'QC audit passed. Set LIVE on platform.'
                              );
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Approve &amp; Set LIVE</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
            })
          )}
          </div>
        </div>
      )}

      {/* TAB: RETURN TO MM (ROUTES TO SOURCING SUPERVISION APPROVAL BEFORE ASSIGNING TO MM) */}
      {activeTab === 'supervision_gate' && (
        <div className="space-y-6">
          {/* Header Ribbon */}
          <div className="bg-gradient-to-r from-slate-900 via-rose-950/60 to-slate-900 border border-rose-800/40 rounded-2xl p-4 text-white shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-extrabold px-2.5 py-0.5 rounded uppercase tracking-wider">
                    Return to MM &bull; Sourcing Supervision Approval Gate
                  </span>
                  <span className="text-xs text-slate-300">Approvers: Amer Alnajjar &bull; Youssef Ahmed &bull; Karim Khamis</span>
                </div>
                <h3 className="text-base font-extrabold text-white mt-1">
                  Return Ticket to Market Manager (Via Sourcing Supervision Approval)
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 max-w-3xl">
                  Submitting a return here does <strong>not</strong> alert the Market Manager immediately. Every return request from Data Entry (Level 1) or Quality Control (Level 2) goes directly to <strong>Sourcing Supervision Approval (Direct Supervision Pool)</strong> first before assigning back to the Market Manager.
                </p>
              </div>

              <div className="flex items-center gap-2 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 shrink-0">
                <div className="text-center px-2">
                  <div className="text-lg font-black text-rose-400">{pendingReturnApprovals.length}</div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Pending Approval</div>
                </div>
                <div className="h-6 w-px bg-slate-800" />
                <div className="text-center px-2">
                  <div className="text-lg font-black text-amber-400">{pendingReassignments.length}</div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Pending Reassign</div>
                </div>
                <div className="h-6 w-px bg-slate-800" />
                <div className="text-center px-2">
                  <div className="text-lg font-black text-emerald-400">{approvedAssignedToMm.length}</div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Approved to MM</div>
                </div>
              </div>
            </div>
          </div>

          {/* Inline Return Submission Form (DE / QC / Supervision) -> Always routes to Sourcing Supervision Approval */}
          <form
            onSubmit={handleSubmitTabReturnToMM}
            className="bg-white dark:bg-slate-900 border-2 border-rose-200 dark:border-rose-900/70 rounded-2xl p-5 shadow-sm space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CornerUpLeft className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Submit Return to MM Request (Routes to Supervision Approval)</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Select a sourcing ticket with missing contract details. It will be queued for Sourcing Supervision sign-off before alerting the Market Manager.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0">
                Requires Supervision Approval Before MM Alert
              </span>
            </div>

            {eligibleTicketsToReturn.length === 0 ? (
              <div className="text-center py-6 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-slate-500 text-xs">
                No active sourcing tickets currently assigned to you for return.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="sourcing-return-ticket-select"
                      className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Select Sourcing Ticket *
                    </label>
                    <select
                      id="sourcing-return-ticket-select"
                      value={tabReturnContractId}
                      onChange={(e) => setTabReturnContractId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold"
                    >
                      {eligibleTicketsToReturn.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.hotelName} &mdash; {c.title} (MM: {c.contractingOwner} &bull; {c.stage.replace(/_/g, ' ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sourcing-return-requester-select"
                      className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Return Requested By (DE / QC Specialist):
                    </label>
                    <select
                      id="sourcing-return-requester-select"
                      value={tabReturnSentBy}
                      onChange={(e) => setTabReturnSentBy(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <optgroup label="Sourcing Desks (Supervision Approval Required)">
                        <option value="Sourcing Data Entry Desk">Sourcing Data Entry Desk</option>
                        <option value="Quality Control Audit Desk">Quality Control Audit Desk</option>
                      </optgroup>
                      <optgroup label="Data Entry Specialists (Level 1)">
                        {dataEntryAgents.map((de) => (
                          <option key={de.id} value={`${de.name} (Data Entry Specialist)`}>
                            {de.name} (Data Entry Specialist)
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Quality Control Audit Specialists (Level 2)">
                        {qcAgents.map((qc) => (
                          <option key={qc.id} value={`${qc.name} (Quality Control Specialist)`}>
                            {qc.name} (Quality Control Specialist)
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sourcing-return-notes-textarea"
                    className="block font-bold text-slate-800 dark:text-slate-200 mb-1"
                  >
                    What is Missing &amp; What to Inquire About (Free Text) *
                  </label>
                  <textarea
                    id="sourcing-return-notes-textarea"
                    rows={3}
                    value={tabReturnNotes}
                    onChange={(e) => {
                      setTabReturnNotes(e.target.value);
                      if (tabReturnError) setTabReturnError(null);
                    }}
                    placeholder="Clearly write what details are missing or unclear so Sourcing Supervision can review and approve returning this ticket to the Market Manager..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-rose-300 dark:border-rose-700 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                  {tabReturnError && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                      {tabReturnError}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Quick-Pick Missing Checklist Points (Optional):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto p-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800">
                    {checklistOptionCandidates.map((opt, idx) => (
                      <label
                        key={idx}
                        className="flex items-center gap-2 p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={tabReturnMissingPoints.includes(opt)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setTabReturnMissingPoints((prev) => [...prev, opt]);
                            } else {
                              setTabReturnMissingPoints((prev) => prev.filter((p) => p !== opt));
                            }
                          }}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span className="text-[11px] text-slate-700 dark:text-slate-300">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Step 1: DE/QC submits here &rarr; Step 2: Sourcing Supervision approves &rarr; Step 3: Assigned to MM</span>
                  </span>
                  <button
                    type="submit"
                    className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Return for Supervision Approval</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Section 1: Tickets Awaiting Sourcing Supervision Approval for Return to Market Manager */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>1. Pending Sourcing Supervision Approval</span>
                  <span className="text-xs bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 px-2 py-0.5 rounded-full font-bold">
                    {pendingReturnApprovals.length} Awaiting Sign-Off
                  </span>
                </h4>
              </div>
              <span className="text-xs text-slate-400">Must be approved by Supervision before MM is notified</span>
            </div>

            {pendingReturnApprovals.length === 0 ? (
              <div className="text-center py-8 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5 opacity-80" />
                No ticket returns currently pending supervision approval. All returned tickets have been cleared.
              </div>
            ) : (
              pendingReturnApprovals.map(({ contract, inquiry }) => {
                const noteVal = supervisionApprovalNotes[inquiry.id] || '';
                return (
                  <div 
                    key={inquiry.id}
                    className="bg-white dark:bg-slate-900 border-2 border-rose-300 dark:border-rose-900/80 rounded-2xl p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded">
                            {contract.backOfficeCode || 'PENDING-BO'}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{contract.title}</span>
                          <span className="text-[10px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded border border-amber-500/30">
                            Pending Supervision Approval
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>{contract.hotelName} &bull; {contract.destinationCity}, {contract.destinationCountry}</span>
                          <span>&bull;</span>
                          <span>Target Market Manager: <strong className="text-slate-800 dark:text-slate-200">{contract.contractingOwner}</strong> (Not Yet Alerted)</span>
                        </div>
                      </div>

                      <div className="text-right text-xs text-slate-500 flex flex-col items-end gap-1.5">
                        <SlaRowCountdownTimer ticket={contract} />
                        <div>Requested by: <strong className="text-slate-800 dark:text-slate-200">{inquiry.sentBy}</strong></div>
                        <div className="text-[11px] text-slate-400">{new Date(inquiry.sentAt).toLocaleString()}</div>
                      </div>
                    </div>

                    <div className="bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3 text-xs space-y-2">
                      <div>
                        <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider block mb-1">
                          Missing Points Flagged by Specialist:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {inquiry.missingPoints.map((pt, i) => (
                            <span key={i} className="bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 px-2 py-0.5 rounded-md text-[11px] font-medium">
                              &bull; {pt}
                            </span>
                          ))}
                        </div>
                      </div>

                      {inquiry.inquiryNotes && (
                        <div>
                          <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider block">
                            Specialist Notes / Questions:
                          </span>
                          <p className="text-xs text-slate-700 dark:text-slate-300 italic mt-0.5">
                            "{inquiry.inquiryNotes}"
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Strict RBAC: Only Sourcing Supervisors can approve/reject returning to MM; DE/QC see read-only Supervision Lock */}
                    {isSupervisor ? (
                      <div className="pt-1 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <label
                              htmlFor={`return-decision-supervisor-${inquiry.id}`}
                              className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                            >
                              Approved / Rejected By:
                            </label>
                            <select
                              id={`return-decision-supervisor-${inquiry.id}`}
                              value={resolveReturnDecisionSupervisor(supervisionDecisionByMap[inquiry.id], defaultDecisionSupervisor)}
                              onChange={(e) =>
                                setSupervisionDecisionByMap((prev) => ({
                                  ...prev,
                                  [inquiry.id]: e.target.value,
                                }))
                              }
                              aria-label={`Assign supervisor for ${contract.hotelName}`}
                              className="bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300"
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
                            value={noteVal}
                            onChange={(e) => setSupervisionApprovalNotes(prev => ({ ...prev, [inquiry.id]: e.target.value }))}
                            placeholder="Optional supervisor approval / rejection remarks..."
                            className="flex-1 min-w-[200px] text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-800 dark:text-slate-200"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const assignedSupervisor = resolveReturnDecisionSupervisor(
                                supervisionDecisionByMap[inquiry.id],
                                defaultDecisionSupervisor
                              );
                              const reason = noteVal.trim() || 'Return rejected by supervision. Continue loading.';
                              supervisionRejectTicketReturn(contract.id, inquiry.id, assignedSupervisor, reason);
                              setSupervisionApprovalNotes((prev) => ({ ...prev, [inquiry.id]: '' }));
                              setInquirySubmissionToast(
                                `Rejected by ${assignedSupervisor}: Return request for "${contract.hotelName}" declined and kept in Sourcing.`
                              );
                              setTimeout(() => setInquirySubmissionToast(null), 5500);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            Reject Return
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const assignedSupervisor = resolveReturnDecisionSupervisor(
                                supervisionDecisionByMap[inquiry.id],
                                defaultDecisionSupervisor
                              );
                              supervisionApproveTicketReturn(
                                contract.id, 
                                inquiry.id, 
                                assignedSupervisor, 
                                noteVal.trim() || undefined
                              );
                              setSupervisionApprovalNotes((prev) => ({ ...prev, [inquiry.id]: '' }));
                              setInquirySubmissionToast(
                                `Approved by ${assignedSupervisor}: Alert dispatched to Market Manager ${contract.contractingOwner} for "${contract.hotelName}".`
                              );
                              setTimeout(() => setInquirySubmissionToast(null), 5500);
                            }}
                            className="px-4 py-1.5 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Approve Return &amp; Alarm Market Manager</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                        <div className="flex items-center gap-2 font-semibold">
                          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            Awaiting Sourcing Supervision approval (Youssef Ahmed / Karim Khamis / Amer Alnajjar) in Direct Supervision Pool before assigning back to Market Manager {contract.contractingOwner}.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectContract(contract.id)}
                          className="text-[11px] font-bold text-amber-800 dark:text-amber-300 underline shrink-0 cursor-pointer"
                        >
                          Open Dossier
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Section 2: Returned Tickets with Market Manager Feedback Awaiting Reassignment */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>2. Returned Tickets with MM Feedback &bull; Awaiting Reassignment</span>
                  <span className="text-xs bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full font-bold">
                    {pendingReassignments.length} Ready
                  </span>
                </h4>
              </div>
              <span className="text-xs text-slate-400">Supervisor reassigns to same or new specialist</span>
            </div>

            {pendingReassignments.length === 0 ? (
              <div className="text-center py-8 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5 opacity-80" />
                No returned tickets currently waiting for reassignment. All MM responses have been reassigned.
              </div>
            ) : (
              pendingReassignments.map(({ contract, inquiry }) => {
                const defaultTargetAgent = inquiry.sentBy.includes('Quality')
                  ? contract.sourcingQcAgent || qcAgents[0]?.name || 'Farah Sobhy'
                  : contract.sourcingDataEntryAgent || dataEntryAgents[0]?.name || 'Ezz Ayman';
                const chosenAgent = supervisionReassignStaff[inquiry.id] || defaultTargetAgent;
                const chosenStage = supervisionReassignStage[inquiry.id] || (inquiry.sentBy.includes('Quality') ? 'sourcing_qc' : 'sourcing_data_entry');
                const reassignmentNote = supervisionReassignNotes[inquiry.id] || '';

                return (
                  <div 
                    key={inquiry.id}
                    className="bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700/80 rounded-2xl p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded">
                            {contract.backOfficeCode || 'PENDING-BO'}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{contract.title}</span>
                          <span className="text-[10px] font-extrabold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
                            MM Feedback Provided
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>{contract.hotelName} &bull; {contract.destinationCity}, {contract.destinationCountry}</span>
                          <span>&bull;</span>
                          <span>Market Manager: <strong className="text-slate-800 dark:text-slate-200">{contract.contractingOwner}</strong></span>
                        </div>
                      </div>

                      <div className="text-right text-xs text-slate-500 flex flex-col items-end gap-1.5">
                        <SlaRowCountdownTimer ticket={contract} />
                        <div>MM Responded: {inquiry.mmRespondedAt ? new Date(inquiry.mmRespondedAt).toLocaleString() : 'Just now'}</div>
                        <div className="text-[11px] text-slate-400">Previous Specialist: {contract.sourcingDataEntryAgent || contract.sourcingQcAgent}</div>
                      </div>
                    </div>

                    {/* Market Manager Feedback Callout */}
                    <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-800/60 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Market Manager {contract.contractingOwner} Feedback:</span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900">
                        "{inquiry.mmResponseNotes || 'Conditions updated as requested.'}"
                      </p>
                    </div>

                    {/* Strict RBAC: Only Supervisors can execute ticket reassignment */}
                    {isSupervisor ? (
                      <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-3">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Sourcing Supervision Reassignment Decision:
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div>
                            <label className="block text-[11px] text-slate-500 font-semibold mb-1">
                              Assign To Specialist:
                            </label>
                            <select
                              value={chosenAgent}
                              onChange={(e) => setSupervisionReassignStaff(prev => ({ ...prev, [inquiry.id]: e.target.value }))}
                              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-200 font-medium"
                            >
                              <optgroup label="Same Specialist (Original Assignee)">
                                {contract.sourcingDataEntryAgent && (
                                  <option value={contract.sourcingDataEntryAgent}>
                                    {contract.sourcingDataEntryAgent} (Original Data Entry)
                                  </option>
                                )}
                                {contract.sourcingQcAgent && (
                                  <option value={contract.sourcingQcAgent}>
                                    {contract.sourcingQcAgent} (Original QC Auditor)
                                  </option>
                                )}
                              </optgroup>
                              <optgroup label="Data Entry Team (Level 1)">
                                {dataEntryAgents.map((ag) => (
                                  <option key={ag.id} value={ag.name}>{ag.name} (Data Entry)</option>
                                ))}
                              </optgroup>
                              <optgroup label="Quality Control Team (Level 2)">
                                {qcAgents.map((ag) => (
                                  <option key={ag.id} value={ag.name}>{ag.name} (QC Audit)</option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-500 font-semibold mb-1">
                              Workflow Target Stage:
                            </label>
                            <select
                              value={chosenStage}
                              onChange={(e) => setSupervisionReassignStage(prev => ({ ...prev, [inquiry.id]: e.target.value as any }))}
                              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-200 font-medium"
                            >
                              <option value="sourcing_data_entry">Level 1: Sourcing Data Entry</option>
                              <option value="sourcing_qc">Level 2: Sourcing Quality Control</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-500 font-semibold mb-1">
                              Supervisor Guidance / Notes:
                            </label>
                            <input
                              type="text"
                              value={reassignmentNote}
                              onChange={(e) => setSupervisionReassignNotes(prev => ({ ...prev, [inquiry.id]: e.target.value }))}
                              placeholder="Instructions for specialist..."
                              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              supervisionReassignReturnedTicket(
                                contract.id,
                                inquiry.id,
                                chosenAgent,
                                chosenStage,
                                currentUser?.name || 'Youssef Ahmed',
                                reassignmentNote || undefined
                              );
                            }}
                            className="px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>Reassign Ticket &amp; Resume Loading</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 font-medium flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Market Manager has replied. Awaiting Sourcing Supervision reassignment back to your loading/QC queue.</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Section 3: Supervision Approved — Assigned Back to Market Manager */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>3. Supervision Approved &bull; Assigned Back to Market Manager</span>
                  <span className="text-xs bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                    {approvedAssignedToMm.length} Approved
                  </span>
                </h4>
              </div>
              <span className="text-xs text-slate-400">MM alerted only after Supervision sign-off</span>
            </div>

            {approvedAssignedToMm.length === 0 ? (
              <div className="text-center py-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                No returns currently awaiting Market Manager response.
              </div>
            ) : (
              approvedAssignedToMm.map(({ contract, inquiry }) => (
                <div
                  key={inquiry.id}
                  className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/70 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{contract.hotelName}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Approved by {inquiry.supervisionApprovedBy}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        &rarr; Assigned to MM: <strong>{contract.contractingOwner}</strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                      "{inquiry.inquiryNotes}"
                    </p>
                    {inquiry.supervisionRemarks && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        Remarks ({inquiry.supervisionApprovedBy}): {inquiry.supervisionRemarks}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectContract(contract.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
                  >
                    Open Dossier
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Section 4: Supervision Rejected Returns — Kept in Sourcing */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>4. Supervision Rejected Returns &bull; Kept in Sourcing</span>
                  <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full font-bold">
                    {rejectedReturns.length} Rejected
                  </span>
                </h4>
              </div>
              <span className="text-xs text-slate-400">Assigned back to Data Entry / QC without alarming MM</span>
            </div>

            {rejectedReturns.length === 0 ? (
              <div className="text-center py-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                No rejected ticket return requests recorded.
              </div>
            ) : (
              rejectedReturns.map(({ contract, inquiry }) => {
                const rejectedBy = resolveReturnDecisionSupervisor(inquiry.supervisionRejectedBy);
                return (
                  <div
                    key={inquiry.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded">
                          {contract.backOfficeCode || 'PENDING-BO'}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{contract.hotelName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          Rejected by {rejectedBy}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Requested by: <strong>{inquiry.sentBy}</strong>
                        </span>
                      </div>
                      {inquiry.supervisionRejectionRemarks && (
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">
                          Rejection Reason ({rejectedBy}): "{inquiry.supervisionRejectionRemarks}"
                        </p>
                      )}
                      {inquiry.supervisionRejectedAt && (
                        <div className="text-[10px] text-slate-400">
                          {new Date(inquiry.supervisionRejectedAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectContract(contract.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
                    >
                      Open Dossier
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE CONTRACTS */}
      {activeTab === 'live_contracts' && canManageLive && (
        <div className="space-y-3">
          {liveContracts.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 text-sm">
              No contracts currently live.
            </div>
          ) : (
            liveContracts.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 shadow-xs flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</span>
                    <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                      LIVE ON BOOKING PLATFORM
                    </span>
                    <span className="font-mono text-xs bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                      {item.backOfficeCode}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-3">
                    <span>{item.hotelName} ({item.destinationCity}, {item.destinationCountry})</span>
                    <span>&bull;</span>
                    <span>Market Manager: {item.contractingOwner}</span>
                    <span>&bull;</span>
                    <span>Loaded By: {item.dataEntry.loadedBy}</span>
                    <span>&bull;</span>
                    <span>QC Auditor: {item.qcAudit.qcAgent}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <SlaRowCountdownTimer ticket={item} />
                  <button
                    onClick={() => onSelectContract(item.id)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 hover:bg-blue-100 transition"
                  >
                    View Live Dossier
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MISSING POINT INQUIRY MODAL */}
      {selectedContractForInquiry && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div 
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CornerUpLeft className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Inquire Market Manager on Missing Points
                  </h3>
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    Send ticket back to {selectedContractForInquiry.contractingOwner} ({selectedContractForInquiry.contractingOwner.toLowerCase().replace(/\s+/g, '.')}@nowworld.com)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedContractForInquiry(null)}
                className="text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendInquiry} className="p-6 space-y-4 text-xs">
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Supervision Workflow Protocol:</strong>
                  <span className="block text-amber-800 dark:text-amber-300 mt-0.5">
                    Tickets returned by Data Entry or QC must go through Sourcing Supervision (Youssef Ahmed / Karim Khamis) for approval before alarming Market Manager {selectedContractForInquiry.contractingOwner}.
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Return Requested By (DE / QC Specialist):
                </label>
                <select
                  value={inquirySentBy}
                  onChange={(e) => setInquirySentBy(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <optgroup label="Sourcing Desks (Supervision Approval Required)">
                    <option value="Sourcing Data Entry Desk">Sourcing Data Entry Desk</option>
                    <option value="Quality Control Audit Desk">Quality Control Audit Desk</option>
                  </optgroup>
                  <optgroup label="Quality Control Audit Specialists (Level 2)">
                    {qcAgents.map((qc) => (
                      <option key={qc.id} value={`${qc.name} (Quality Control Specialist)`}>
                        {qc.name} (Quality Control Specialist)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Data Entry Loading Specialists (Level 1)">
                    {dataEntryAgents.map((de) => (
                      <option key={de.id} value={`${de.name} (Data Entry Specialist)`}>
                        {de.name} (Data Entry Specialist)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  What is Missing &amp; What to Inquire About (Free Text) *
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  Write clearly in this free-text box what is missing and what needs clarification from the Market Manager.
                </p>
                <textarea
                  rows={3}
                  required
                  value={inquiryNotes}
                  onChange={(e) => {
                    setInquiryNotes(e.target.value);
                    if (inquiryModalError) setInquiryModalError(null);
                  }}
                  placeholder="e.g. Please clarify if the rate includes the local tourism tax, missing extra-bed rate, or unconfirmed amenity..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-rose-300 dark:border-rose-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
                {inquiryModalError && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                    {inquiryModalError}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Quick-Pick Missing Checklist Points (Optional):
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800">
                  {checklistOptionCandidates.map((opt, i) => (
                    <label key={i} className="flex items-center gap-2 p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inquiryMissingPoints.includes(opt)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setInquiryMissingPoints((prev) => [...prev, opt]);
                          } else {
                            setInquiryMissingPoints((prev) => prev.filter((p) => p !== opt));
                          }
                        }}
                        className="rounded text-rose-600 focus:ring-rose-500"
                      />
                      <span className="text-[11px] text-slate-700 dark:text-slate-300">{opt}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedContractForInquiry(null)}
                  className="px-3 py-1.5 text-slate-500 hover:text-slate-900"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Return to Supervision Pool</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
