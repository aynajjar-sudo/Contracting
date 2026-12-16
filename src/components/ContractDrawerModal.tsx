import React, { useState } from 'react';
import { 
  X, 
  Building, 
  MapPin, 
  Calendar, 
  Percent, 
  DollarSign, 
  User, 
  FileCheck2, 
  ShieldCheck, 
  Radio, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRight,
  Clock,
  Send,
  MessageSquare,
  ListChecks,
  CornerUpLeft,
  Mail,
  Flag,
  ShieldAlert,
  ClipboardCheck,
  Check,
  RotateCcw,
  Flame,
  CheckCircle,
  HelpCircle,
  Paperclip,
  FileText,
  FileCode2,
  Trash2,
  HardDrive,
  Loader2
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { formatSharedDateTimeDisplay } from '../utils/contractShareUtils.ts';
import type { ContractAttachment, ContractPromotionItem, QuickNoteItem } from '../types/crm.ts';
import {
  validateContractAttachmentFile,
  formatFileSize,
  createPcContractAttachmentRecord,
  triggerBrowserPcDownload,
  downloadContractAttachmentMetadataJson,
} from '../utils/contractAttachments.ts';
import { 
  isDataEntryReadyForQC, 
  isReadyToGoLive, 
  getCompletedTasksCount,
  validateMarketManagerChecklist,
  DEFAULT_TASK_FLAGS,
  DEFAULT_STAFF_COLORS
} from '../utils/crmLogic.ts';
import { canSourcingStaffViewContract } from '../utils/sourcingAccess.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import {
  isContractInMissingPoints,
  getActiveMissingPointInquiry,
  hasSupervisionReturnApproval,
} from '../utils/missingPointsUtils.ts';
import { SlaTicketTimerBadge } from './SlaTicketTimerBadge.tsx';
import { canViewQcDifficultyRating, canManageLiveContracts } from '../utils/rolePermissions.ts';

interface ContractDrawerModalProps {
  contractId: string;
  onClose: () => void;
}

export const ContractDrawerModal: React.FC<ContractDrawerModalProps> = ({
  contractId,
  onClose,
}) => {
  const { 
    contracts, 
    updateContract, 
    assignToSourcing, 
    updateDataEntryChecklist, 
    auditAndReviewQC,
    sendMissingPointInquiry,
    resolveMissingPointInquiry,
    teamMembers,
    currentUser,
    flagQcMistakeAlarm,
    openSourcingTicket,
    toggleTicketBreakPause
  } = useCRM();

  const contract = contracts.find((c) => c.id === contractId);
  const canManageLive = canManageLiveContracts(currentUser);
  const initialIsMissingPoints = contract ? isContractInMissingPoints(contract) : false;
  const initialTab = initialIsMissingPoints
    ? 'checklist_inquiries'
    : (contract?.stage === 'sourcing_qc' || contract?.stage === 'revision_needed' || (contract?.stage === 'live_on_platform' && canManageLive))
    ? 'qc_audit'
    : (contract?.stage === 'sourcing_data_entry' || contract?.stage === 'assigned_to_sourcing' ? 'data_entry' : 'overview');
  const [activeTab, setActiveTab] = useState<'overview' | 'checklist_inquiries' | 'data_entry' | 'qc_audit' | 'return_to_mm'>(initialTab);
  const [revisionNote, setRevisionNote] = useState('');
  const [showRevisionInput, setShowRevisionInput] = useState(false);

  // Inquiry form state
  const [showInquiryForm, setShowInquiryForm] = useState(false);
  const [inquiryMissingPoints, setInquiryMissingPoints] = useState<string[]>([]);
  const [inquiryNotes, setInquiryNotes] = useState('');
  const [inquiryFormError, setInquiryFormError] = useState<string | null>(null);
  const [inquirySuccessNotice, setInquirySuccessNotice] = useState<string | null>(null);
  const [inquirySentBy, setInquirySentBy] = useState(() => {
    if (currentUser?.role === 'sourcing_qc') {
      return `${currentUser.name} (Quality Control Specialist)`;
    }
    if (currentUser?.role === 'sourcing_data_entry') {
      return `${currentUser.name} (Data Entry Specialist)`;
    }
    return 'Sourcing Data Entry Desk';
  });

  // QC Mistake remarks & alarm state
  const [mistakeRemarksText, setMistakeRemarksText] = useState(contract?.qcAudit?.dataEntryMistakeRemarks || '');
  const [mistakeAlarmSuccess, setMistakeAlarmSuccess] = useState<string | null>(null);

  // MM Resolution response state
  const [resolvingInquiryId, setResolvingInquiryId] = useState<string | null>(null);
  const [mmResolutionNotes, setMmResolutionNotes] = useState('');

  // Dedicated QC Action modal states
  const [showQcReturnToMMModal, setShowQcReturnToMMModal] = useState(false);
  const [qcReturnMmPoints, setQcReturnMmPoints] = useState<string[]>([]);
  const [qcReturnMmNotes, setQcReturnMmNotes] = useState('');
  const [qcReturnMmError, setQcReturnMmError] = useState<string | null>(null);
  const [showQcDataEntryRevisionModal, setShowQcDataEntryRevisionModal] = useState(false);
  const [qcDataEntryNotes, setQcDataEntryNotes] = useState('');

  // Sourcing Supervision Post-QC Difficulty Rating state
  const [postQcDifficulty, setPostQcDifficulty] = useState<number>(contract?.qcDifficultyScore ?? contract?.difficultyScore ?? 5);
  const [postQcReason, setPostQcReason] = useState<string>(contract?.qcDifficultyAdjustmentReason || '');
  const [qcAdjustmentSavedMessage, setQcAdjustmentSavedMessage] = useState<string | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState<boolean>(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  // Automated notification system helper triggering alert in QuickNotesSidebar for assigned MM owner
  const triggerMMStatusAlert = (targetContract: ContractPromotionItem, newStage: string, extraNote?: string) => {
    const stageLabels: Record<string, string> = {
      contracting_approached: 'Contracting Approached',
      missing_points: 'Missing Points Inquiry (Returned to MM)',
      assigned_to_sourcing: 'Assigned to Sourcing Desk',
      sourcing_data_entry: 'Data Entry (Level 1)',
      assigned_to_qc: 'Dispatched to QC Audit',
      sourcing_qc: 'QC Audit (Level 2)',
      revision_needed: 'Revision Requested by QC',
      live_on_platform: 'Set LIVE on Platform'
    };

    const stageLabel = stageLabels[newStage] || newStage;
    const isLive = newStage === 'live_on_platform';
    const isRevision = newStage === 'revision_needed';

    const mmMember = teamMembers.find(
      (m) => m.name.toLowerCase() === targetContract.contractingOwner.toLowerCase()
    );

    const newNote: QuickNoteItem = {
      id: `alert-${targetContract.id}-${Date.now()}`,
      title: `⚡ [${targetContract.hotelName}] Status: ${stageLabel}`,
      content: `Contract/Promotion for "${targetContract.hotelName}" (${targetContract.destinationCity}, ${targetContract.destinationCountry}) stage updated to: ${stageLabel} by ${currentUser?.name || 'Sourcing Desk'}. ${extraNote || ''}`.trim(),
      category: isRevision ? 'contract_issue' : isLive ? 'qc_notice' : 'reminder',
      priority: isRevision ? 'urgent' : isLive ? 'high' : 'medium',
      authorName: currentUser?.name || 'Sourcing Supervisor',
      authorRole: currentUser?.title || 'Sourcing Desk',
      authorId: currentUser?.id || 'sourcing-lead-1',
      assignedStaffId: mmMember ? mmMember.id : 'mm-1',
      assignedStaffName: targetContract.contractingOwner,
      hotelName: targetContract.hotelName,
      isPrivateToStaff: false,
      createdAt: new Date().toISOString(),
      isCompleted: false,
      isPinned: isRevision || isLive,
    };

    try {
      const raw = localStorage.getItem('now_crm_quick_notes_v3_staff_custom');
      const existing: QuickNoteItem[] = raw ? JSON.parse(raw) : [];
      const updated = [newNote, ...existing];
      localStorage.setItem('now_crm_quick_notes_v3_staff_custom', JSON.stringify(updated));
    } catch (err) {
      console.warn('Failed to save status alert note:', err);
    }

    window.dispatchEvent(new CustomEvent('now_contract_status_alert', { detail: newNote }));
  };

  const canSeeQcDifficultyRating = canViewQcDifficultyRating(currentUser);

  const handleSaveQcDifficultyAdjustment = () => {
    if (!canSeeQcDifficultyRating) return;
    updateContract(contract!.id, {
      qcDifficultyScore: postQcDifficulty,
      qcDifficultyAdjustedBy: currentUser?.name || 'Yousef Ahmed',
      qcDifficultyAdjustmentReason: postQcReason.trim() || undefined,
      qcDifficultyAdjustedAt: new Date().toISOString(),
    });
    setQcAdjustmentSavedMessage('Difficulty rating & evaluation saved successfully');
    setTimeout(() => setQcAdjustmentSavedMessage(null), 3500);
  };

  const handleUploadDrawerAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !contract) return;

    setAttachmentError(null);
    const validation = validateContractAttachmentFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      setAttachmentError(validation.error || 'Unsupported document format.');
      return;
    }

    setIsUploadingAttachment(true);
    try {
      triggerBrowserPcDownload(file, file.name);
      const record = createPcContractAttachmentRecord({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSizeBytes: file.size,
        uploadedBy: currentUser?.name || contract.contractingOwner,
      });
      updateContract(contract.id, { attachment: record });
    } catch (err) {
      setAttachmentError(
        err instanceof Error ? err.message : 'Unable to save contract copy to your PC.'
      );
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleDetachDrawerAttachment = () => {
    if (!contract?.attachment) return;
    const attachmentId = contract.attachment.id;
    const legacyDownloadUrl = contract.attachment.downloadUrl;
    updateContract(contract.id, { attachment: undefined });
    if (legacyDownloadUrl?.startsWith('/api/contract-attachments/')) {
      void fetch(`/api/contract-attachments/${attachmentId}`, {
        method: 'DELETE',
      }).catch(() => {
        // ignore disk cleanup error
      });
    }
  };

  if (!contract) return null;

  const canView = canSourcingStaffViewContract(contract, currentUser);
  if (!canView) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
        <div className="bg-[#121215] border border-red-800/60 rounded-2xl p-6 max-w-md w-full shadow-2xl text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-950/80 border border-red-700/60 text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Access Restricted</h3>
            <p className="text-xs text-neutral-400 mt-1">
              This contract is assigned to another specialist (<strong>{contract.sourcingDataEntryAgent || contract.sourcingQcAgent || 'Unassigned'}</strong>).
            </p>
            <p className="text-xs text-neutral-400 mt-2">
              In accordance with Sourcing Operations isolation policies, non-supervisory sourcing team members may only access tickets assigned directly to them. Sourcing Supervision manages all assignments.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-full bg-[#1e1e24] hover:bg-neutral-800 text-white text-xs font-bold py-2 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const dataEntryAgents = teamMembers.filter((m) => m.role === 'sourcing_data_entry');
  const qcAgents = teamMembers.filter((m) => m.role === 'sourcing_qc');

  const handleDataEntryCheck = (key: keyof ContractPromotionItem['dataEntry']) => {
    updateDataEntryChecklist(contract.id, {
      [key]: !contract.dataEntry[key],
    });
  };

  const handleQCCheck = (key: keyof ContractPromotionItem['qcAudit']) => {
    updateContract(contract.id, {
      qcAudit: {
        ...contract.qcAudit,
        [key]: !contract.qcAudit[key],
      },
    });
  };

  const mandatoryAuditFields = [
    { id: 'hotel_legal_name', label: '1. Hotel Legal Entity & Tax ID', category: 'Supplier Profile', desc: 'Trade name matches registered supplier company name & official VAT certificate.' },
    { id: 'validity_and_seasons', label: '2. Contract Validity & Seasonality Dates', category: 'Validity', desc: 'High, low, and shoulder period date boundaries confirmed with zero gaps.' },
    { id: 'net_tariffs_currency', label: '3. Base Net Tariffs & Currency Parity', category: 'Rates', desc: 'Contract currency (USD/EUR/AED) and base nightly rates cross-checked against sign-off.' },
    { id: 'allotment_commitments', label: '4. Guaranteed Allotment & Release Days', category: 'Inventory', desc: 'Daily room commitment counts and release cut-off periods set without overbooking risk.' },
    { id: 'room_categories_mapping', label: '5. Room Category & Code Nomenclature', category: 'Inventory', desc: 'Standard, Deluxe, Suite room codes mapped correctly to PMS/CRS inventory pools.' },
    { id: 'board_basis_meal_plans', label: '6. Meal Plan & Board Basis Specs', category: 'Tariffs', desc: 'RO, BB, HB, FB, AI terms and mandatory Gala dinner supplements defined.' },
    { id: 'cancellation_penalty_tiers', label: '7. Cancellation Penalties & Deadlines', category: 'Policies', desc: 'Standard, high-season, and peak penalty policies match supplier signed terms.' },
    { id: 'child_and_extrabed_policy', label: '8. Child Policy & Extra Bed Allowances', category: 'Policies', desc: 'Child age brackets (0-5.99 free, 6-11.99), extra rollaway charges explicitly set.' },
    { id: 'payment_and_vcc_terms', label: '9. Payment Method, VCC & Credit Terms', category: 'Finance', desc: 'Direct virtual credit card, prepayment deadline, bank wiring conditions mapped.' },
    { id: 'taxes_and_service_fees', label: '10. Local Taxes, VAT & Municipality Fees', category: 'Finance', desc: 'Tax inclusion/exclusion, city tax, tourism fee, and service surcharge compliance.' },
    { id: 'blackout_and_min_stay', label: '11. Blackout Windows & Minimum Night Stays', category: 'Restrictions', desc: 'Holiday blackouts, event blackout dates, and minimum night stay restrictions.' },
    { id: 'backoffice_code_parity', label: '12. Back-Office Code & Live Search Parity', category: 'Technical', desc: 'Back-office code linked, tested, and ready for live platform search distribution.' },
  ];

  const currentMandatoryChecklist = contract.qcAudit.mandatoryFieldsChecklist || {};
  const mandatoryFieldsCheckedCount = mandatoryAuditFields.filter(f => !!currentMandatoryChecklist[f.id]).length;
  const mandatoryFieldsPercent = Math.round((mandatoryFieldsCheckedCount / mandatoryAuditFields.length) * 100);

  const handleToggleMandatoryField = (fieldId: string) => {
    const updated = {
      ...currentMandatoryChecklist,
      [fieldId]: !currentMandatoryChecklist[fieldId],
    };
    updateContract(contract.id, {
      qcAudit: {
        ...contract.qcAudit,
        mandatoryFieldsChecklist: updated,
      },
    });
  };

  const handleSelectAllMandatoryFields = () => {
    const allChecked: Record<string, boolean> = {};
    mandatoryAuditFields.forEach(f => {
      allChecked[f.id] = true;
    });
    updateContract(contract.id, {
      qcAudit: {
        ...contract.qcAudit,
        mandatoryFieldsChecklist: allChecked,
      },
    });
  };

  const handleResetMandatoryFields = () => {
    updateContract(contract.id, {
      qcAudit: {
        ...contract.qcAudit,
        mandatoryFieldsChecklist: {},
      },
    });
  };

  const readyForQC = isDataEntryReadyForQC(contract.dataEntry);
  const isPromo = (contract.contractType && contract.contractType.includes('promo')) || contract.contractType === 'stay_pay_offer';
  const checklistValidation = validateMarketManagerChecklist(contract.mmChecklist, isPromo);

  const checklistOptionCandidates = [
    'Duration: Seasonality dates missing or unclear',
    'Currency: Not explicitly mentioned',
    'Markets: All Markets vs Exclusivity not stated',
    'Allotment: Free Sale or number of rooms not defined',
    'Release Period: Cut-off release days missing',
    'Children Policy: Age limits or charges not specified',
    'Cancellation Policy: Penalties or deadlines missing',
    'Extra-Bed: Triple room rate or third adult surcharge missing',
    'Meal Plan: Board basis (RO/BB/HB/FB/AI) undefined',
    'Payment: VCC vs Credit Facility undefined',
    'Tax/VAT: Inclusive vs Subject To undefined',
    'Mailing List: Hotel reservation or Nirvana email missing',
  ];

  const activeInquiry = getActiveMissingPointInquiry(contract);

  const handleSendInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryFormError(null);
    if (!inquiryNotes.trim() && inquiryMissingPoints.length === 0) {
      setInquiryFormError('Please describe what is missing and what to inquire about in the free-text box.');
      return;
    }
    if (!inquiryNotes.trim()) {
      setInquiryFormError('Please enter a clear explanation in the free-text inquiry box so the Market Manager and Sourcing Supervision understand what is missing.');
      return;
    }

    sendMissingPointInquiry(
      contract.id,
      inquiryMissingPoints.length > 0 ? inquiryMissingPoints : ['Custom Free-Text Inquiry'],
      inquiryNotes.trim(),
      inquirySentBy
    );

    setShowInquiryForm(false);
    setInquiryMissingPoints([]);
    setInquiryNotes('');
    setInquirySuccessNotice(
      `Return request submitted to Direct Supervision Pool for Sourcing Supervision approval before assigning back to Market Manager ${contract.contractingOwner}.`
    );
  };

  const handleResolveInquiry = (inquiryId: string) => {
    if (!mmResolutionNotes.trim()) {
      alert('Please enter Market Manager clarification notes.');
      return;
    }
    resolveMissingPointInquiry(contract.id, inquiryId, mmResolutionNotes.trim());
    setResolvingInquiryId(null);
    setMmResolutionNotes('');
  };

  return (
    <div className="fixed inset-0 z-[80] overflow-hidden bg-slate-950/80 flex justify-end animate-in fade-in duration-200">
      <div 
        className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800"
        role="dialog"
        aria-label="Contract Details Drawer"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900">
                {(contract.contractType || 'contract').replace(/_/g, ' ')}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                Stage: {(contract.stage || '').replace(/_/g, ' ')}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                {contract.receivedBy === 'WhatsApp' ? '💬 Received Via WhatsApp' : '📧 Received Via Email'}
              </span>
              {contract.sharedBy && (
                <span
                  data-testid="drawer-shared-by-badge"
                  className="text-[10px] font-bold px-2 py-0.5 rounded border bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 flex items-center gap-1"
                >
                  {contract.sharedBy === 'WhatsApp' ? 'Shared Via WhatsApp' : 'Shared Via Email'}
                </span>
              )}
              {contract.sharedDateTime && (
                <span
                  data-testid="drawer-shared-datetime-badge"
                  className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 font-mono tabular-nums flex items-center gap-1"
                >
                  Shared: {formatSharedDateTimeDisplay(contract.sharedDateTime)}
                </span>
              )}
              {contract.taskFlag && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${contract.taskFlag.badgeBg} ${contract.taskFlag.badgeText} ${contract.taskFlag.borderColor}`}>
                  <Flag className="w-2.5 h-2.5 inline mr-1" />
                  {contract.taskFlag.label}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
              {contract.title}
            </h2>
            <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                <Building className="w-3.5 h-3.5" />
                {contract.hotelName}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {contract.destinationCity}, {contract.destinationCountry}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close contract drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Visual Progress Bar (Lifecycle Stages: Draft/Approached -> Sourcing Pool -> Data Entry -> QC Audit -> Live) */}
        <div className="px-6 py-3.5 bg-slate-100/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <span>Contract Lifecycle Tracker</span>
              {isContractInMissingPoints(contract) && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  activeInquiry?.status === 'pending_supervision_approval' ||
                  (activeInquiry?.status === 'pending_mm_response' && !hasSupervisionReturnApproval(activeInquiry))
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : activeInquiry?.status === 'pending_supervision_reassign'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                }`}>
                  {activeInquiry?.status === 'pending_supervision_approval' ||
                  (activeInquiry?.status === 'pending_mm_response' && !hasSupervisionReturnApproval(activeInquiry))
                    ? 'Missing Points • Awaiting Supervision Approval'
                    : activeInquiry?.status === 'pending_supervision_reassign'
                    ? 'MM Responded • Pending Reassignment'
                    : 'Returned to MM (Missing Points)'}
                </span>
              )}
              {!isContractInMissingPoints(contract) && contract.stage === 'revision_needed' && (
                <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold px-2 py-0.5 rounded-full border border-rose-300 dark:border-rose-800 animate-pulse">
                  ⚠️ QC Revision Requested
                </span>
              )}
              {contract.stage === 'live_on_platform' && (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                  🟢 LIVE on Platform
                </span>
              )}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              MM Owner: <strong className="text-slate-700 dark:text-slate-300">{contract.contractingOwner}</strong>
            </span>
          </div>

          {/* Visual Steps Tracker */}
          <div className="relative flex items-center justify-between px-2">
            {/* Background connector bar */}
            <div className="absolute top-1/2 left-6 right-6 h-1 bg-slate-200 dark:bg-slate-800 -translate-y-1/2 z-0" />
            <div 
              className="absolute top-1/2 left-6 h-1 bg-blue-600 transition-all duration-500 -translate-y-1/2 z-0"
              style={{
                width: contract.stage === 'live_on_platform'
                  ? 'calc(100% - 48px)'
                  : contract.stage === 'sourcing_qc' || contract.stage === 'assigned_to_qc'
                  ? '75%'
                  : contract.stage === 'sourcing_data_entry' || contract.stage === 'revision_needed'
                  ? '50%'
                  : contract.stage === 'assigned_to_sourcing'
                  ? '25%'
                  : '0%'
              }}
            />

            {/* Stage 1: Approached (Draft) */}
            {(() => {
              const isPast = ['assigned_to_sourcing', 'sourcing_data_entry', 'assigned_to_qc', 'sourcing_qc', 'live_on_platform', 'revision_needed'].includes(contract.stage);
              const isCurrent = contract.stage === 'contracting_approached';
              return (
                <div className="relative z-10 flex flex-col items-center">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition shadow-xs ${
                    isPast ? 'bg-emerald-600 text-white' : isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/60' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {isPast ? <Check className="w-4 h-4" /> : '1'}
                  </div>
                  <span className={`text-[10px] mt-1 font-semibold ${isCurrent ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-slate-500'}`}>
                    Draft / Approached
                  </span>
                </div>
              );
            })()}

            {/* Stage 2: Sourcing Assigned */}
            {(() => {
              const isPast = ['sourcing_data_entry', 'assigned_to_qc', 'sourcing_qc', 'live_on_platform', 'revision_needed'].includes(contract.stage);
              const isCurrent = contract.stage === 'assigned_to_sourcing';
              return (
                <div className="relative z-10 flex flex-col items-center">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition shadow-xs ${
                    isPast ? 'bg-emerald-600 text-white' : isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/60' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {isPast ? <Check className="w-4 h-4" /> : '2'}
                  </div>
                  <span className={`text-[10px] mt-1 font-semibold ${isCurrent ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-slate-500'}`}>
                    Sourcing Pool
                  </span>
                </div>
              );
            })()}

            {/* Stage 3: Data Entry */}
            {(() => {
              const isPast = ['assigned_to_qc', 'sourcing_qc', 'live_on_platform'].includes(contract.stage);
              const isCurrent = contract.stage === 'sourcing_data_entry' || contract.stage === 'revision_needed';
              const isRevision = contract.stage === 'revision_needed';
              return (
                <div className="relative z-10 flex flex-col items-center">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition shadow-xs ${
                    isPast ? 'bg-emerald-600 text-white' : isRevision ? 'bg-rose-600 text-white ring-4 ring-rose-100 dark:ring-rose-900/60' : isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/60' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {isPast ? <Check className="w-4 h-4" /> : isRevision ? '!' : '3'}
                  </div>
                  <span className={`text-[10px] mt-1 font-semibold ${isRevision ? 'text-rose-600 dark:text-rose-400 font-bold' : isCurrent ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-slate-500'}`}>
                    {isRevision ? 'Revision' : 'Data Entry'}
                  </span>
                </div>
              );
            })()}

            {/* Stage 4: QC Audit */}
            {(() => {
              const isPast = contract.stage === 'live_on_platform';
              const isCurrent = contract.stage === 'sourcing_qc' || contract.stage === 'assigned_to_qc';
              return (
                <div className="relative z-10 flex flex-col items-center">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition shadow-xs ${
                    isPast ? 'bg-emerald-600 text-white' : isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/60' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {isPast ? <Check className="w-4 h-4" /> : '4'}
                  </div>
                  <span className={`text-[10px] mt-1 font-semibold ${isCurrent ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-slate-500'}`}>
                    QC Audit
                  </span>
                </div>
              );
            })()}

            {/* Stage 5: Live on Platform */}
            {(() => {
              const isLive = contract.stage === 'live_on_platform';
              return (
                <div className="relative z-10 flex flex-col items-center">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition shadow-xs ${
                    isLive ? 'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-900/60' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {isLive ? <Radio className="w-3.5 h-3.5 animate-pulse" /> : '5'}
                  </div>
                  <span className={`text-[10px] mt-1 font-semibold ${isLive ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-500'}`}>
                    Live
                  </span>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 text-xs font-medium bg-white dark:bg-slate-900 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Commercial Overview
          </button>

          <button
            onClick={() => setActiveTab('checklist_inquiries')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'checklist_inquiries'
                ? 'border-purple-600 text-purple-600 dark:text-purple-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 text-purple-500" />
            <span>12-Point Checklist & Inquiries</span>
            {(contract.inquiries || []).length > 0 && (
              <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 px-1.5 py-0.2 rounded-full font-bold">
                {(contract.inquiries || []).length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('data_entry')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'data_entry'
                ? 'border-amber-600 text-amber-600 dark:text-amber-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Level 1: Data Entry</span>
            <span className="text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-1.5 py-0.2 rounded-full font-bold">
              {getCompletedTasksCount(contract.dataEntry)}/6
            </span>
          </button>

          <button
            onClick={() => setActiveTab('qc_audit')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'qc_audit'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Level 2: QC Audit</span>
            {contract.stage === 'live_on_platform' ? (
              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full font-bold">LIVE</span>
            ) : contract.stage === 'revision_needed' ? (
              <span className="text-[10px] bg-rose-100 text-rose-800 px-1.5 py-0.2 rounded-full font-bold">REV</span>
            ) : (
              <span className="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded-full font-bold">PENDING</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setInquiryFormError(null);
              if (currentUser?.role === 'sourcing_qc') {
                setInquirySentBy(`${currentUser.name} (Quality Control Specialist)`);
              } else if (currentUser?.role === 'sourcing_data_entry') {
                setInquirySentBy(`${currentUser.name} (Data Entry Specialist)`);
              } else if (contract.stage === 'sourcing_qc' && contract.sourcingQcAgent) {
                setInquirySentBy(`${contract.sourcingQcAgent} (Quality Control Specialist)`);
              } else if (contract.sourcingDataEntryAgent) {
                setInquirySentBy(`${contract.sourcingDataEntryAgent} (Data Entry Specialist)`);
              }
              setActiveTab('return_to_mm');
            }}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'return_to_mm'
                ? 'border-rose-600 text-rose-600 dark:text-rose-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-rose-600 dark:hover:text-rose-400'
            }`}
            title="Return ticket to Market Manager — goes to Sourcing Supervision Approval first"
          >
            <CornerUpLeft className="w-3.5 h-3.5 text-rose-500" />
            <span>Return to MM</span>
            {activeInquiry && activeInquiry.status !== 'resolved' && activeInquiry.status !== 'supervision_rejected' && (
              <span className="text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.2 rounded-full font-bold">
                Gate
              </span>
            )}
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Commercial Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">Contract Currency</span>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5 block">
                    {contract.currency || contract.mmChecklist?.currencyCode || 'USD'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">OTA Commission</span>
                  <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                    {contract.commissionPercentage}% Net
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">Daily Allotment</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white mt-0.5 block">
                    {contract.allotmentRoomsPerDay ? `${contract.allotmentRoomsPerDay} rooms/day` : 'On Request'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">Validity Period</span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
                    {contract.validFrom} &rarr; {contract.validTo}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">Discount Offered</span>
                  <span className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5 block">
                    {contract.discountPercentage ? `${contract.discountPercentage}% Off` : 'Contracted Rates'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 block">Back-Office Ref</span>
                  <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 block">
                    {contract.backOfficeCode || 'Pending BO Code'}
                  </span>
                </div>
              </div>

              {/* Handover & Responsibilities */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                  Operational Responsibilities & Sourcing Routing
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px] block">1. Contracting Lead:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{contract.contractingOwner}</strong>
                    <span className="text-[10px] text-slate-400 block">Approached {contract.approachedDate}</span>
                  </div>

                  <div>
                    <span className="text-slate-400 text-[11px] block">2. Data Entry Specialist (L1):</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {contract.sourcingDataEntryAgent || 'Unassigned'}
                    </strong>
                    <span className="text-[10px] text-slate-400 block">
                      {contract.dataEntryCompletedDate ? `Completed ${contract.dataEntryCompletedDate}` : 'In progress'}
                    </span>
                  </div>

                  <div>
                    <span className="text-slate-400 text-[11px] block">3. QC Auditor (L2 Filter):</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {contract.sourcingQcAgent || 'Pending audit'}
                    </strong>
                    <span className="text-[10px] text-slate-400 block">
                      {contract.setLiveDate ? `Set LIVE on ${contract.setLiveDate}` : 'Pending final review'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Contract Copy Saved Directly on User PC */}
              <div
                data-testid="drawer-local-vault-attachment"
                className="border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <h3 className="font-semibold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                        Contract Copy (Saved on My PC)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Uploaded copies save directly to your PC (0 system &amp; CRM storage used). Only the filename reference is kept on this ticket.
                      </p>
                    </div>
                  </div>
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      isUploadingAttachment
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-wait'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                    }`}
                  >
                    {isUploadingAttachment ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving to PC...</span>
                      </>
                    ) : (
                      <>
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>{contract.attachment ? 'Replace & Save to PC' : 'Attach & Save to PC'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.xls,.xlsx,.doc,.docx"
                      disabled={isUploadingAttachment}
                      onChange={handleUploadDrawerAttachment}
                      aria-label="Attach contract copy to save on my PC"
                      className="hidden"
                    />
                  </label>
                </div>

                {attachmentError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {attachmentError}
                  </p>
                )}

                {contract.attachment ? (
                  <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {contract.attachment.fileName}
                          </span>
                          {(contract.attachment.storageLocation === 'pc' ||
                            !contract.attachment.downloadUrl) && (
                            <span className="text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded shrink-0">
                              Saved on My PC (0 System Space)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="font-mono">{formatFileSize(contract.attachment.fileSizeBytes)}</span>
                          <span>&bull;</span>
                          <span>Attached by {contract.attachment.uploadedBy}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadContractAttachmentMetadataJson({
                            ticketTitle: contract.title,
                            hotelName: contract.hotelName,
                            destinationCountry: contract.destinationCountry,
                            destinationCity: contract.destinationCity,
                            contractType: contract.contractType,
                            currency: contract.currency,
                            validFrom: contract.validFrom,
                            validTo: contract.validTo,
                            contractingOwner: contract.contractingOwner,
                            fileName: contract.attachment?.fileName,
                            fileFormat: contract.attachment?.fileFormat,
                            fileSizeBytes: contract.attachment?.fileSizeBytes,
                            notes: contract.notes || '',
                          })
                        }
                        aria-label="Export contract metadata JSON to PC"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>Metadata (.json)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDetachDrawerAttachment}
                        aria-label="Detach contract document"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No contract copy attached yet. Attach PDF, Excel, or Word documents to save a copy directly on your PC without using CRM storage.
                  </p>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Internal Contracting & Commercial Notes:
                </label>
                <textarea
                  value={contract.notes || ''}
                  onChange={(e) => updateContract(contract.id, { notes: e.target.value })}
                  rows={3}
                  placeholder="Add notes about special terms, overrides, or sales discussions..."
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {/* Quick stage transition if in Contracting */}
              {contract.stage === 'contracting_approached' && (
                <div className="p-4 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 rounded-xl space-y-2">
                  <h4 className="font-semibold text-xs text-purple-900 dark:text-purple-200">
                    Handover to Sourcing Department
                  </h4>
                  <p className="text-xs text-purple-700 dark:text-purple-300">
                    Once agreement is signed, hand this case over to the sourcing queue so data entry specialists can begin loading into back-office.
                  </p>
                  <button
                    onClick={() => {
                      updateContract(contract.id, {
                        stage: 'assigned_to_sourcing',
                        assignedToSourcingDate: new Date().toISOString().split('T')[0],
                      });
                    }}
                    className="mt-2 text-xs px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-lg flex items-center gap-1.5 transition"
                  >
                    <span>Assign to Sourcing Department</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: 12 PRE-HANDOVER CHECKLIST & INQUIRIES */}
          {activeTab === 'checklist_inquiries' && (
            <div className="space-y-5">
              {/* Sourcing Email Inboxes Confirmation */}
              <div className="p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-xl text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-200">
                  <Mail className="w-4 h-4 text-blue-600" />
                  <span>Ticket Dispatch Destination Inboxes:</span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] font-mono text-blue-800 dark:text-blue-300">
                  <span className="bg-blue-100 dark:bg-blue-900/60 px-2 py-0.5 rounded">contracting@nowworld.com</span>
                  <span className="bg-blue-100 dark:bg-blue-900/60 px-2 py-0.5 rounded">youssef.ahmed@nowworld.com</span>
                  <span className="bg-blue-100 dark:bg-blue-900/60 px-2 py-0.5 rounded">karim.khamis@nowworld.com</span>
                </div>
                <div className="text-[11px] text-blue-700 dark:text-blue-300">
                  Market Manager: <strong>{contract.contractingOwner}</strong> ({`${contract.contractingOwner.toLowerCase().replace(/\s+/g, '.')}@nowworld.com`})
                </div>
              </div>

              {/* 12 Checklist Conditions Status Card */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      The 12 Pre-Handover Conditions Checklist
                    </h4>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    checklistValidation.isValid
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {checklistValidation.isValid ? '12/12 Checked' : `${checklistValidation.missingPoints.length} Missing`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.durationChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">1. Duration & Seasonality</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.durationSeasonalityNotes || 'Verified periods'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.currencyChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white block mb-1">2. Currency</span>
                      <select
                        value={contract.currency || contract.mmChecklist.currencyCode || 'USD'}
                        onChange={(e) => {
                          const newCode = e.target.value;
                          updateContract(contract.id, {
                            currency: newCode,
                            mmChecklist: {
                              ...contract.mmChecklist,
                              currencyChecked: true,
                              currencyCode: newCode,
                            },
                          });
                        }}
                        aria-label="Contract Currency"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 cursor-pointer focus:ring-2 focus:ring-blue-500"
                      >
                        <WorldCurrencyOptions />
                      </select>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.marketsChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">3. Markets Validity</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.targetMarkets === 'all_markets' ? 'All Markets' : 'Exclusive Market'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.allotmentChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">4. Allotment Type</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.allotmentType === 'free_sale' ? 'Free Sale' : `${contract.allotmentRoomsPerDay || 8} Rooms Commit`}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.releasePeriodChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">5. Release Period</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.releaseDays || 3} days release</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.childrenPolicyChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">6. Children Policy</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.childrenPolicyNotes || 'Children policy specified'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.cancellationPolicyChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">7. Cancellation Policy</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.cancellationPolicyNotes || 'Standard policy verified'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.extraBedChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">8. Extra-Bed / 3rd Adult</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.extraBedNotes || 'Triple rate / 3rd adult specified'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.mealPlanChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">9. Meal Plan</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.mealPlanType || 'Bed & Breakfast (BB)'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.paymentMethodChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">10. Payment Method</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.paymentMethod || 'VCC (Virtual Credit Card)'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.taxesAndVatChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">11. Tax, VAT & Service Charge</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.taxPolicy === 'inclusive_all' ? 'Inclusive of All Taxes' : 'Subject To City Tax'}</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
                    <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${contract.mmChecklist.mailingListChecked ? 'text-emerald-500' : 'text-slate-300'}`} />
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white block">12. Mailing List</span>
                      <span className="text-[11px] text-slate-500">{contract.mmChecklist.hotelReservationEmail || 'Hotel reservations & Nirvana stop-sell email verified'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sourcing Team Inquiries & Send Back Ticket Action */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-rose-500" />
                      <span>Sourcing Missing Points Inquiries</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      If any point is missing, send the ticket back to Market Manager <strong className="text-slate-700 dark:text-slate-300">{contract.contractingOwner}</strong>.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setInquiryFormError(null);
                      setInquirySuccessNotice(null);
                      if (currentUser?.role === 'sourcing_qc') {
                        setInquirySentBy(`${currentUser.name} (Quality Control Specialist)`);
                      } else if (currentUser?.role === 'sourcing_data_entry') {
                        setInquirySentBy(`${currentUser.name} (Data Entry Specialist)`);
                      } else if (contract.stage === 'sourcing_qc' && contract.sourcingQcAgent) {
                        setInquirySentBy(`${contract.sourcingQcAgent} (Quality Control Specialist)`);
                      } else if (contract.sourcingDataEntryAgent) {
                        setInquirySentBy(`${contract.sourcingDataEntryAgent} (Data Entry Specialist)`);
                      }
                      setShowInquiryForm(!showInquiryForm);
                    }}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5" />
                    <span>Return to MM (Via Supervision Approval)</span>
                  </button>
                </div>

                {inquirySuccessNotice && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{inquirySuccessNotice}</span>
                  </div>
                )}

                {/* Inquiry Form */}
                {showInquiryForm && (
                  <form onSubmit={handleSendInquiry} className="p-4 bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl space-y-3 text-xs">
                    <div className="font-bold text-rose-900 dark:text-rose-200">
                      Request Ticket Return to Market Manager ({contract.contractingOwner}) &mdash; Requires Supervision Approval:
                    </div>

                    {inquiryFormError && (
                      <div className="p-2.5 rounded-lg bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-[11px] font-semibold">
                        {inquiryFormError}
                      </div>
                    )}

                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                        What is Missing &amp; What to Inquire About (Free Text) *
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                        Explain clearly in free text what details are missing or need clarification. Submitted tickets enter the <strong>Supervision Pool &rarr; Missing Points</strong> tab for Sourcing Supervision approval before the Market Manager is alerted.
                      </p>
                      <textarea
                        rows={3}
                        value={inquiryNotes}
                        onChange={(e) => setInquiryNotes(e.target.value)}
                        placeholder="Clearly write what is missing and what you need the Market Manager to clarify (e.g., Missing extra-bed rate for Peak Season, unclear VAT inclusion, or unconfirmed room amenity)..."
                        className="w-full p-2.5 rounded-lg border-2 border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                        Quick-Pick Missing Checklist Condition(s) (Optional):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-1 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                        {checklistOptionCandidates.map((opt) => (
                          <label key={opt} className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 rounded cursor-pointer text-[11px]">
                            <input
                              type="checkbox"
                              checked={inquiryMissingPoints.includes(opt)}
                              onChange={() => {
                                setInquiryMissingPoints((prev) =>
                                  prev.includes(opt) ? prev.filter((p) => p !== opt) : [...prev, opt]
                                );
                              }}
                              className="rounded text-rose-600 focus:ring-rose-500"
                            />
                            <span className="text-slate-800 dark:text-slate-200">{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                        Return Requested By (DE / QC Specialist):
                      </label>
                      <select
                        value={inquirySentBy}
                        onChange={(e) => setInquirySentBy(e.target.value)}
                        className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        <optgroup label="Sourcing Desks (Supervision Approval Required)">
                          <option value="Sourcing Data Entry Desk">Sourcing Data Entry Desk (Supervision Approval Required)</option>
                          <option value="Quality Control Audit Desk">Quality Control Audit Desk (Supervision Approval Required)</option>
                        </optgroup>
                        <optgroup label="Data Entry Specialists (Level 1)">
                          {dataEntryAgents.map((a) => (
                            <option key={a.id} value={`${a.name} (Data Entry Specialist)`}>
                              {a.name} (Data Entry Specialist)
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Quality Control Specialists (Level 2)">
                          {qcAgents.map((a) => (
                            <option key={a.id} value={`${a.name} (Quality Control Specialist)`}>
                              {a.name} (Quality Control Specialist)
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowInquiryForm(false)}
                        className="px-3 py-1 text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Return to Supervision Pool</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Inquiry History */}
                <div className="space-y-2">
                  {(contract.inquiries || []).length === 0 ? (
                    <div className="text-center py-4 text-xs text-slate-400">
                      No missing points inquiries recorded. All conditions verified.
                    </div>
                  ) : (
                    (contract.inquiries || []).map((inq) => (
                      <div
                        key={inq.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                            <span>From: {inq.sentBy}</span>
                            <span className="text-slate-400 font-normal">&rarr; {inq.marketManagerName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              inq.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : inq.status === 'pending_supervision_approval' ||
                                  (inq.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inq))
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : inq.status === 'supervision_rejected'
                                ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}>
                              {inq.status === 'resolved'
                                ? 'Resolved'
                                : inq.status === 'pending_supervision_approval' ||
                                  (inq.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inq))
                                ? 'Pending Supervision Approval'
                                : inq.status === 'supervision_rejected'
                                ? `Rejected by ${inq.supervisionRejectedBy || 'Youssef Ahmed'}`
                                : inq.status === 'pending_supervision_reassign'
                                ? 'MM Responded (Pending Reassign)'
                                : `Approved by ${inq.supervisionApprovedBy} • Assigned to MM`}
                            </span>
                            {inq.supervisionApprovedBy && inq.status !== 'supervision_rejected' && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Approved by {inq.supervisionApprovedBy}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-slate-700 dark:text-slate-300">
                          <strong className="text-rose-600 dark:text-rose-400">Missing Points:</strong> {inq.missingPoints.join('; ')}
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                          "{inq.inquiryNotes}"
                        </p>

                        {inq.status === 'supervision_rejected' && inq.supervisionRejectionRemarks && (
                          <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                            <strong>Rejected by {inq.supervisionRejectedBy || 'Youssef Ahmed'}:</strong> {inq.supervisionRejectionRemarks}
                          </div>
                        )}

                        {inq.mmResponseNotes && (
                          <div className="p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-[11px] text-emerald-900 dark:text-emerald-200">
                            <strong>Market Manager Resolution:</strong> {inq.mmResponseNotes}
                          </div>
                        )}

                        {inq.status === 'pending_mm_response' && hasSupervisionReturnApproval(inq) && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60">
                            {resolvingInquiryId === inq.id ? (
                              <div className="space-y-2">
                                <textarea
                                  rows={2}
                                  value={mmResolutionNotes}
                                  onChange={(e) => setMmResolutionNotes(e.target.value)}
                                  placeholder="Market Manager response: specify verified rate, seasonality period, or contract amendment..."
                                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => setResolvingInquiryId(null)}
                                    className="px-2 py-1 text-slate-500 hover:text-slate-800 text-xs"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => handleResolveInquiry(inq.id)}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-xs"
                                  >
                                    Submit Clarification & Resume Loading
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => setResolvingInquiryId(inq.id)}
                                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                              >
                                <CornerUpLeft className="w-3.5 h-3.5" />
                                <span>Answer & Resolve Inquiry as {contract.contractingOwner}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LEVEL 1 DATA ENTRY */}
          {activeTab === 'data_entry' && (
            <div className="space-y-5">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                <span className="font-semibold">Level 1 Objective:</span> Sourcing specialist inputs all rates, allotments, room categories and cancellation policies into the OTA back-office system.
              </div>

              <SlaTicketTimerBadge
                ticket={contract}
                canStartTicket={
                  (currentUser?.role === 'sourcing_data_entry' || currentUser?.role === 'stop_sell_duty') &&
                  contract.sourcingDataEntryAgent === currentUser?.name
                }
                onOpenTicket={() => openSourcingTicket(contract.id)}
                onToggleBreak={() => toggleTicketBreakPause(contract.id)}
              />

              {/* Assignment */}
              <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Assigned Data Entry Specialist:</span>
                <select
                  value={contract.sourcingDataEntryAgent || ''}
                  onChange={(e) => assignToSourcing(contract.id, e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="">Choose Sourcing Specialist...</option>
                  {dataEntryAgents.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name} (Sourcing L1)
                    </option>
                  ))}
                </select>
              </div>

              {/* 6 Checklist Items */}
              <div className="space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2">
                  Back-Office Loading Tasks
                </h4>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.ratePlansLoaded}
                    onChange={() => handleDataEntryCheck('ratePlansLoaded')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      1. Rate Plans, Seasons & Currencies Loaded
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Base rates, net/gross calculation, seasonal tariffs and supplement pricing.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.roomCategoriesMapped}
                    onChange={() => handleDataEntryCheck('roomCategoriesMapped')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      2. Room Categories Mapped
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Standard, Deluxe, Suites mapped to internal OTA inventory taxonomy.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.inventoryAllotmentsConfigured}
                    onChange={() => handleDataEntryCheck('inventoryAllotmentsConfigured')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      3. Daily Inventory Allotments & Release Cut-off
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Guaranteed daily room commitments and agreed release days (e.g. 3-day cut-off).
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.mealPlansSet}
                    onChange={() => handleDataEntryCheck('mealPlansSet')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      4. Meal Plans & Board Basis
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Room Only (RO), Bed & Breakfast (BB), Half Board (HB), Full Board (FB), All Inclusive (AI).
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.cancellationPoliciesLoaded}
                    onChange={() => handleDataEntryCheck('cancellationPoliciesLoaded')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      5. Cancellation Policies & Penalties
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Free cancellation windows, non-refundable rates and no-show charges.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.dataEntry.taxesAndServiceChargesVerified}
                    onChange={() => handleDataEntryCheck('taxesAndServiceChargesVerified')}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      6. Taxes, City Tourism Fees & Service Charges
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Local municipality taxes, VAT percentage, resort fees and destination charges.
                    </span>
                  </div>
                </label>
              </div>

              {/* Data Entry Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Data Entry Loading Notes:
                </label>
                <textarea
                  value={contract.dataEntry.dataEntryNotes || ''}
                  onChange={(e) =>
                    updateDataEntryChecklist(contract.id, {
                      dataEntryNotes: e.target.value,
                    })
                  }
                  rows={2}
                  placeholder="Specify back-office room codes, special rules, or remarks for QC..."
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {/* Data Entry Actions: Return to MM (Via Supervision Approval) or Submit to QC */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setInquiryFormError(null);
                    setInquirySuccessNotice(null);
                    const senderName =
                      currentUser?.role === 'sourcing_data_entry'
                        ? currentUser.name
                        : contract.sourcingDataEntryAgent;
                    setInquirySentBy(
                      senderName
                        ? `${senderName} (Data Entry Specialist)`
                        : 'Sourcing Data Entry Desk'
                    );
                    setActiveTab('return_to_mm');
                  }}
                  className="text-xs px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                  title="Request ticket return to Market Manager through Sourcing Supervision approval due to missing contract points"
                >
                  <CornerUpLeft className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>Return to MM (Via Supervision Approval)</span>
                </button>

                <button
                  onClick={() => {
                    if (!readyForQC) {
                      alert('Please complete all 6 loading checklist tasks before submitting to Quality Control.');
                      return;
                    }
                    updateDataEntryChecklist(contract.id, {}, true);
                    triggerMMStatusAlert(contract, 'sourcing_qc', 'Data entry completed all 6 loading checklist tasks; submitted to QC Audit.');
                    setActiveTab('qc_audit');
                  }}
                  disabled={!readyForQC}
                  className={`text-xs px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition ${
                    readyForQC
                      ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span>Submit to Quality Control (Level 2 Filter)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: LEVEL 2 QUALITY CONTROL AUDIT */}
          {activeTab === 'qc_audit' && (
            <div className="space-y-5">
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-xl text-xs text-indigo-900 dark:text-indigo-200">
                <span className="font-semibold">Level 2 Objective (The Second Filter):</span> QC independently audits the loaded back-office setup to guarantee zero pricing errors, allotment cut-off issues or policy discrepancies before setting it live on the travel platform.
              </div>

              <SlaTicketTimerBadge
                ticket={contract}
                canStartTicket={
                  (currentUser?.role === 'sourcing_qc' || currentUser?.role === 'stop_sell_duty') &&
                  contract.sourcingQcAgent === currentUser?.name
                }
                onOpenTicket={() => openSourcingTicket(contract.id)}
                onToggleBreak={() => toggleTicketBreakPause(contract.id)}
              />

              {/* Maker-Checker Status */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-400 text-[11px] block">Maker (Data Entry Loaded By):</span>
                  <strong className="text-slate-800 dark:text-slate-200">{contract.sourcingDataEntryAgent || 'Data Entry Agent'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Checker (QC Auditor):</span>
                  <select
                    value={contract.sourcingQcAgent || 'Ammar'}
                    onChange={(e) => updateContract(contract.id, { sourcingQcAgent: e.target.value })}
                    className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-0.5 text-xs text-slate-800 dark:text-slate-200 font-medium"
                  >
                    {qcAgents.map((a) => (
                      <option key={a.id} value={a.name}>{a.name} (QC Lead)</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5 QC Audit Verifications */}
              <div className="space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2">
                  Quality Audit Verifications
                </h4>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.qcAudit.ratesAccurate}
                    onChange={() => handleQCCheck('ratesAccurate')}
                    className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      1. Rates & Commission Margin Verified Accurate
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Cross-checked against signed contract sheet. Zero pricing discrepancy.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.qcAudit.allotmentAndCutoffVerified}
                    onChange={() => handleQCCheck('allotmentAndCutoffVerified')}
                    className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      2. Allotment Commitments & Cut-off Days Confirmed
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Inventory pools correctly allocated without overbooking exposure.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.qcAudit.cancellationPenaltiesChecked}
                    onChange={() => handleQCCheck('cancellationPenaltiesChecked')}
                    className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      3. Cancellation Penalties & Deadlines Cross-checked
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Rules match supplier conditions.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.qcAudit.blackoutAndValidityDatesConfirmed}
                    onChange={() => handleQCCheck('blackoutAndValidityDatesConfirmed')}
                    className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      4. Validity Windows & Blackout Dates Confirmed
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Peak dates, holiday blackouts and promotion minimum night stays mapped.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contract.qcAudit.backOfficeReferenceMatch}
                    onChange={() => handleQCCheck('backOfficeReferenceMatch')}
                    className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      5. Booking Engine Parity & Reference ID Check
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Back-office code linked and ready for real-time customer search.
                    </span>
                  </div>
                </label>
              </div>

              {/* INTERACTIVE QUALITY CONTROL CHECKLIST: MANDATORY CONTRACT FIELDS */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/50 dark:bg-slate-900/60 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center ring-1 ring-indigo-500/20">
                      <ClipboardCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                        <span>Quality Control Checklist: Mandatory Contract Fields</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {mandatoryFieldsCheckedCount}/{mandatoryAuditFields.length} Verified
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Mandatory verification protocol for QC Auditors & Managers prior to live commercial deployment.
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={handleSelectAllMandatoryFields}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      <span>Verify All (12)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetMandatoryFields}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Progress Meter */}
                <div className="space-y-1.5 bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <span>Audit Verification Progress:</span>
                      <strong className={mandatoryFieldsPercent === 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}>
                        {mandatoryFieldsPercent}% Complete
                      </strong>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {mandatoryFieldsCheckedCount === mandatoryAuditFields.length ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> All 12 Fields Validated
                        </span>
                      ) : (
                        <span>{mandatoryAuditFields.length - mandatoryFieldsCheckedCount} remaining to audit</span>
                      )}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${
                        mandatoryFieldsPercent === 100
                          ? 'bg-emerald-500'
                          : mandatoryFieldsPercent >= 50
                          ? 'bg-indigo-600'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${mandatoryFieldsPercent}%` }}
                    />
                  </div>
                </div>

                {/* Grid of 12 Checklist Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {mandatoryAuditFields.map((field) => {
                    const isChecked = !!currentMandatoryChecklist[field.id];
                    return (
                      <div
                        key={field.id}
                        onClick={() => handleToggleMandatoryField(field.id)}
                        className={`p-3 rounded-xl border text-xs cursor-pointer transition flex items-start gap-2.5 select-none ${
                          isChecked
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-900 dark:text-slate-100 ring-1 ring-emerald-500/20'
                            : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} 
                          className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 shrink-0 pointer-events-none"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className={`font-bold text-xs truncate ${isChecked ? 'text-emerald-900 dark:text-emerald-200 line-through opacity-90' : 'text-slate-900 dark:text-white'}`}>
                              {field.label}
                            </span>
                            <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-700/80 text-slate-500 shrink-0">
                              {field.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {field.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* QC Status Banner if returned */}
              {contract.qcAudit.qcStatus === 'returned_to_market_manager' && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-700 rounded-xl text-xs space-y-2">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-bold">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Returned to Market Manager by QC Audit (Checklist Missing Points)</span>
                  </div>
                  <p className="text-amber-900 dark:text-amber-100 text-[11px] leading-relaxed">
                    <strong>Auditor Discrepancy Note:</strong> {contract.qcAudit.qcFeedbackNotes}
                  </p>
                  {contract.qcAudit.missingChecklistPoints && contract.qcAudit.missingChecklistPoints.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {contract.qcAudit.missingChecklistPoints.map((pt, idx) => (
                        <span key={idx} className="bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10px] font-semibold px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700">
                          &bull; {pt}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="text-[10px] text-amber-700 dark:text-amber-400 flex items-center justify-between pt-1 border-t border-amber-200 dark:border-amber-800">
                    <span>Awaiting Market Manager ({contract.contractingOwner}) resolution.</span>
                    <button
                      onClick={() => setActiveTab('checklist_inquiries')}
                      className="font-bold underline hover:text-amber-900 dark:hover:text-amber-100"
                    >
                      View Inquiries & Response History &rarr;
                    </button>
                  </div>
                </div>
              )}

              {contract.qcAudit.qcStatus === 'rejected_for_revisions' && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-900 dark:text-rose-200 space-y-1">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Returned to Data Entry for Back-Office Loading Revision</span>
                  </div>
                  <p className="text-[11px] text-rose-800 dark:text-rose-300">
                    {contract.qcAudit.qcFeedbackNotes || 'Loading corrections required.'}
                  </p>
                </div>
              )}

              {/* QC Auditor Feedback Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  QC Audit Feedback / Discrepancy Log:
                </label>
                <textarea
                  value={contract.qcAudit.qcFeedbackNotes || ''}
                  onChange={(e) =>
                    updateContract(contract.id, {
                      qcAudit: {
                        ...contract.qcAudit,
                        qcFeedbackNotes: e.target.value,
                      },
                    })
                  }
                  rows={2}
                  placeholder="Record verification notes or details if sending back for revisions or checklist missing points..."
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {/* QC MISTAKE REMARKS & ALARM FOR SOURCING SUPERVISION (YOUSEF & KARIM) */}
              <div className="p-4 bg-rose-50/70 dark:bg-rose-950/30 border-2 border-rose-300 dark:border-rose-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <h5 className="text-xs font-extrabold text-rose-900 dark:text-rose-200 uppercase tracking-wider">
                      Flag Data Entry Mistake & QC Alarm
                    </h5>
                  </div>
                  <span className="text-[10px] bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200 font-bold px-2 py-0.5 rounded">
                    Alarms Sourcing Supervision (Yousef & Karim)
                  </span>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Record any loading errors, rate typos, or missed checklist policies committed by Data Entry Specialist <strong className="text-slate-900 dark:text-white">({contract.sourcingDataEntryAgent || 'Maker'})</strong>. Submitting this sends an immediate alarm to Sourcing Supervision (<strong>Yousef Ahmed</strong> &amp; <strong>Karim Khamis</strong>) to review and assign minus points (-1 to -30).
                </p>

                <textarea
                  value={mistakeRemarksText}
                  onChange={(e) => setMistakeRemarksText(e.target.value)}
                  rows={2}
                  placeholder="Describe specific data entry mistake (e.g. incorrect weekend supplement, wrong child age bracket, unapplied discount code)..."
                  className="w-full text-xs p-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />

                {mistakeAlarmSuccess && (
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>{mistakeAlarmSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-500">
                    Logged by QC Specialist: <strong>{contract.sourcingQcAgent || currentUser.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!mistakeRemarksText.trim()) {
                        alert('Please enter mistake remarks before dispatching the alarm.');
                        return;
                      }
                      updateContract(contract.id, {
                        qcAudit: {
                          ...contract.qcAudit,
                          dataEntryMistakeRemarks: mistakeRemarksText.trim(),
                          mistakeFlaggedForLeadership: true,
                          mistakeFlaggedAt: new Date().toISOString(),
                        }
                      });
                      flagQcMistakeAlarm({
                        contractId: contract.id,
                        contractTitle: contract.title,
                        hotelName: contract.hotelName,
                        destinationCountry: contract.destinationCountry,
                        flaggedByQcName: contract.sourcingQcAgent || currentUser.name,
                        dataEntryAgentName: contract.sourcingDataEntryAgent || 'Data Entry Specialist',
                        mistakeRemarks: mistakeRemarksText.trim(),
                      });
                      setMistakeAlarmSuccess('QC Mistake Alarm dispatched! Sourcing Supervision (Yousef & Karim) has been alerted to review minus points.');
                    }}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Send Mistake Alarm to Supervision</span>
                  </button>
                </div>
              </div>

              {/* Sourcing Supervision Post-QC Difficulty Rating & Evaluation Card (Hidden from Sourcing Team Members) */}
              {canSeeQcDifficultyRating && (
                <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-purple-950/20 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        <Flame className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Sourcing Supervision QC Difficulty Rating</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            Supervision Authority
                          </span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Authority for Yousef Ahmed & Karim Khamis to adjust difficulty after completing the ticket with rationale
                        </p>
                      </div>
                    </div>

                    {contract.qcDifficultyAdjustedAt && (
                      <span className="text-[10px] text-slate-500 bg-white dark:bg-slate-800 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 shrink-0">
                        Evaluated by <strong>{contract.qcDifficultyAdjustedBy || 'Supervision'}</strong>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Post-QC Difficulty Rating (1-10):
                      </label>
                      <select
                        value={postQcDifficulty}
                        onChange={(e) => setPostQcDifficulty(Number(e.target.value))}
                        className="w-full bg-white dark:bg-slate-800 border-2 border-indigo-300 dark:border-indigo-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-indigo-950 dark:text-indigo-200 focus:ring-2 focus:ring-indigo-500"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                          <option key={num} value={num}>
                            Level {num} / 10 {num <= 3 ? '(Very Easy / Fast Promo)' : num <= 6 ? '(Standard Contract)' : num <= 8 ? '(High Complexity / Multi-Meal)' : '(Max / Multi-Season Resort)'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Explanation for Rating Increase or Decrease:
                      </label>
                      <input
                        type="text"
                        value={postQcReason}
                        onChange={(e) => setPostQcReason(e.target.value)}
                        placeholder="Explain why rating was adjusted (e.g. Rate plans exceeded 12 categories, complex tax rules, or clean direct promo)..."
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">
                      Pre-Assignment Rating: <strong className="text-slate-700 dark:text-slate-300">{contract.difficultyScore || 5}/10</strong>
                      {contract.qcDifficultyScore !== undefined && (
                        <span className="ml-2 font-bold text-indigo-600 dark:text-indigo-400">
                          &bull; Supervised Final Rating: {contract.qcDifficultyScore}/10
                        </span>
                      )}
                      {contract.qcDifficultyAdjustmentReason && (
                        <span className="block text-[10px] text-slate-400 italic mt-0.5">
                          &quot;{contract.qcDifficultyAdjustmentReason}&quot;
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {qcAdjustmentSavedMessage && (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {qcAdjustmentSavedMessage}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveQcDifficultyAdjustment}
                        className="text-xs px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Supervision Evaluation</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* QC Decisions (Dual Return Capability: Data Entry or Market Manager) */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Action 1: Return to Market Manager due to Missing Checklist Points (Via Supervision Gate Tab) */}
                  <button
                    type="button"
                    onClick={() => {
                      setInquiryFormError(null);
                      setInquirySuccessNotice(null);
                      const qcName =
                        currentUser?.role === 'sourcing_qc'
                          ? currentUser.name
                          : contract.sourcingQcAgent;
                      setInquirySentBy(
                        qcName
                          ? `${qcName} (Quality Control Specialist)`
                          : 'Quality Control Audit Desk'
                      );
                      setActiveTab('return_to_mm');
                    }}
                    className="text-xs px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                    title="Request ticket return to Market Manager through Sourcing Supervision approval due to missing points"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Return to MM (Via Supervision Approval)</span>
                  </button>

                  {/* Action 2: Return to Data Entry */}
                  <button
                    onClick={() => {
                      setQcDataEntryNotes(contract.qcAudit.qcFeedbackNotes || '');
                      setShowQcDataEntryRevisionModal(true);
                    }}
                    className="text-xs px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950 font-semibold transition"
                    title="Return to Data Entry specialist for loading corrections"
                  >
                    Return to Data Entry
                  </button>
                </div>

                {/* Action 3: Set Live or Live Status */}
                {contract.stage === 'live_on_platform' ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-3 py-2 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold border border-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Live on Platform ({contract.backOfficeCode || 'Active'})</span>
                    </span>
                    {canManageLive && (
                      <button
                        type="button"
                        onClick={() => {
                          updateContract(contract.id, { stage: 'sourcing_qc', lastUpdatedDate: new Date().toISOString().split('T')[0] });
                          triggerMMStatusAlert(contract, 'sourcing_qc', 'Re-opened for Quality Control audit');
                        }}
                        className="text-xs px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
                        title="Flag discrepancy and return to QC Audit"
                      >
                        Re-Audit in QC
                      </button>
                    )}
                  </div>
                ) : canManageLive ? (
                  <button
                    onClick={() => {
                      auditAndReviewQC(
                        contract.id,
                        {
                          ratesAccurate: true,
                          allotmentAndCutoffVerified: true,
                          cancellationPenaltiesChecked: true,
                          blackoutAndValidityDatesConfirmed: true,
                          backOfficeReferenceMatch: true,
                        },
                        'approve_live',
                        contract.sourcingQcAgent || 'Ammar',
                        '100% Quality Audit Passed. Contract is live on platform.'
                      );
                      triggerMMStatusAlert(contract, 'live_on_platform', '100% Quality Audit passed. Contract is officially LIVE on booking platform.');
                      onClose();
                    }}
                    className="text-xs px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md shadow-emerald-600/20 flex items-center gap-2 transition cursor-pointer"
                  >
                    <Radio className="w-4 h-4" />
                    <span>Set LIVE on Booking Platform</span>
                  </button>
                ) : (
                  <span className="text-[11px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 font-medium">
                    Live publication &amp; re-audit are restricted to Quality Control &amp; Supervision.
                  </span>
                )}
              </div>

              {/* MODAL: Return to Market Manager from QC */}
              {showQcReturnToMMModal && (
                <div className="fixed inset-0 z-60 bg-slate-950/75 flex items-center justify-center p-3">
                  <div className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl p-5 max-w-xl w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                            QC Level 2 Audit Return
                          </span>
                          <span className="text-xs text-slate-500">12-Point Commercial Checklist</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                          Return Ticket to Market Manager: {contract.contractingOwner}
                        </h3>
                      </div>
                      <button
                        onClick={() => setShowQcReturnToMMModal(false)}
                        className="p-1 rounded text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="bg-blue-50/70 dark:bg-blue-950/40 p-2.5 rounded-lg border border-blue-200 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-300 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Official Dispatch Route:</span>
                      </div>
                      <div>&bull; Recipient: <strong>{contract.contractingOwner}</strong> ({`${contract.contractingOwner.toLowerCase().replace(/\s+/g, '.')}@nowworld.com`})</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        &bull; CC: contracting@nowworld.com, youssef.ahmed@nowworld.com, karim.khamis@nowworld.com
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        What is Missing &amp; What to Inquire About (Free Text) *
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Specify clearly in free text what is missing or needs clarification. This return request goes directly to the Supervision Pool (Missing Points tab) for Sourcing Supervision approval before alerting the Market Manager.
                      </p>
                      <textarea
                        value={qcReturnMmNotes}
                        onChange={(e) => {
                          setQcReturnMmNotes(e.target.value);
                          if (qcReturnMmError) setQcReturnMmError(null);
                        }}
                        placeholder="Explain what is missing and what you need to inquire about..."
                        rows={3}
                        required
                        className="w-full text-xs p-2.5 rounded-lg border-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    {qcReturnMmError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold">
                        {qcReturnMmError}
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        Quick-Pick Missing Checklist Points (Optional):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {checklistOptionCandidates.map((opt, i) => {
                          const isSelected = qcReturnMmPoints.includes(opt);
                          return (
                            <label
                              key={i}
                              className={`flex items-start gap-2 p-2 rounded text-xs cursor-pointer transition ${
                                isSelected
                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-transparent'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {
                                  if (isSelected) {
                                    setQcReturnMmPoints(qcReturnMmPoints.filter((p) => p !== opt));
                                  } else {
                                    setQcReturnMmPoints([...qcReturnMmPoints, opt]);
                                  }
                                }}
                                className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                              />
                              <span className="text-[11px] leading-snug">{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        onClick={() => setShowQcReturnToMMModal(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          if (!qcReturnMmNotes.trim()) {
                            setQcReturnMmError('Please write in the free-text box what is missing and what to inquire about.');
                            return;
                          }
                          const qcSenderName =
                            (currentUser?.role === 'sourcing_qc'
                              ? currentUser.name
                              : contract.sourcingQcAgent) || 'Farah Sobhy';
                          auditAndReviewQC(
                            contract.id,
                            {},
                            'return_to_market_manager',
                            qcSenderName,
                            qcReturnMmNotes.trim(),
                            qcReturnMmPoints.length > 0 ? qcReturnMmPoints : ['Custom QC Free-Text Inquiry']
                          );
                          setShowQcReturnToMMModal(false);
                          setInquirySuccessNotice(
                            `Return request by QC (${qcSenderName}) submitted to Direct Supervision Pool for Sourcing Supervision approval before assigning back to Market Manager ${contract.contractingOwner}.`
                          );
                          setActiveTab('checklist_inquiries');
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-sm flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Return to Supervision Pool</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MODAL: Return to Data Entry from QC */}
              {showQcDataEntryRevisionModal && (
                <div className="fixed inset-0 z-60 bg-slate-950/75 flex items-center justify-center p-3">
                  <div className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-800">
                          QC Loading Revision
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                          Return to Data Entry Specialist: {contract.sourcingDataEntryAgent || 'Data Entry Agent'}
                        </h3>
                      </div>
                      <button
                        onClick={() => setShowQcDataEntryRevisionModal(false)}
                        className="p-1 rounded text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Specify Back-Office Loading Flaws:
                      </label>
                      <textarea
                        value={qcDataEntryNotes}
                        onChange={(e) => setQcDataEntryNotes(e.target.value)}
                        placeholder="e.g. Room categories misconfigured, tax calculation discrepancy, meal plan missing..."
                        rows={3}
                        className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        onClick={() => setShowQcDataEntryRevisionModal(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          if (!qcDataEntryNotes.trim()) {
                            alert('Please specify the revision instructions for the Data Entry team.');
                            return;
                          }
                          auditAndReviewQC(
                            contract.id,
                            {},
                            'request_revision',
                            contract.sourcingQcAgent || 'Ammar',
                            qcDataEntryNotes.trim()
                          );
                          triggerMMStatusAlert(contract, 'revision_needed', `QC requested loading revision: ${qcDataEntryNotes.trim()}`);
                          setShowQcDataEntryRevisionModal(false);
                          setActiveTab('qc_audit');
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition"
                      >
                        Send Revision to Data Entry
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: RETURN TO MM (ROUTES TO SOURCING SUPERVISION APPROVAL FIRST) */}
          {activeTab === 'return_to_mm' && (
            <div className="space-y-5 text-xs">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 font-extrabold text-sm">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Sourcing Supervision Approval Gate (Before Assigning to MM)</span>
                </div>
                <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                  Submitting a return request on this tab sends the ticket directly to <strong>Direct Supervision Pool &rarr; Missing Points</strong> for sign-off by <strong>Yousef Ahmed / Karim Khamis / Amer Alnajjar</strong>. Market Manager <strong>{contract.contractingOwner}</strong> will NOT be alerted or assigned the ticket until Sourcing Supervision explicitly approves the return.
                </p>
              </div>

              {inquirySuccessNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{inquirySuccessNotice}</span>
                </div>
              )}

              <form
                onSubmit={handleSendInquiry}
                className="p-4 bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl space-y-3"
              >
                <div className="font-bold text-rose-900 dark:text-rose-200 text-sm">
                  Request Ticket Return to Market Manager ({contract.contractingOwner})
                </div>

                {inquiryFormError && (
                  <div className="p-2.5 rounded-lg bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-[11px] font-semibold">
                    {inquiryFormError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="drawer-return-mm-notes"
                    className="block text-slate-700 dark:text-slate-300 font-bold mb-1"
                  >
                    What is Missing &amp; What to Inquire About (Free Text) *
                  </label>
                  <textarea
                    id="drawer-return-mm-notes"
                    rows={3}
                    value={inquiryNotes}
                    onChange={(e) => {
                      setInquiryNotes(e.target.value);
                      if (inquiryFormError) setInquiryFormError(null);
                    }}
                    placeholder="Clearly write what details are missing or need clarification (e.g. missing extra-bed rate, seasonal dates, VAT rule)..."
                    className="w-full p-2.5 rounded-lg border-2 border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <span className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Quick-Pick Missing Checklist Condition(s) (Optional):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    {checklistOptionCandidates.map((opt) => (
                      <label
                        key={opt}
                        className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 rounded cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={inquiryMissingPoints.includes(opt)}
                          onChange={() => {
                            setInquiryMissingPoints((prev) =>
                              prev.includes(opt) ? prev.filter((p) => p !== opt) : [...prev, opt]
                            );
                          }}
                          className="rounded text-rose-600 focus:ring-rose-500"
                        />
                        <span className="text-slate-800 dark:text-slate-200">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="drawer-return-mm-requester"
                    className="block text-slate-700 dark:text-slate-300 font-semibold mb-1"
                  >
                    Return Requested By (DE / QC Specialist):
                  </label>
                  <select
                    id="drawer-return-mm-requester"
                    value={inquirySentBy}
                    onChange={(e) => setInquirySentBy(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <optgroup label="Sourcing Desks (Supervision Approval Required)">
                      <option value="Sourcing Data Entry Desk">Sourcing Data Entry Desk (Supervision Approval Required)</option>
                      <option value="Quality Control Audit Desk">Quality Control Audit Desk (Supervision Approval Required)</option>
                    </optgroup>
                    <optgroup label="Data Entry Specialists (Level 1)">
                      {dataEntryAgents.map((a) => (
                        <option key={a.id} value={`${a.name} (Data Entry Specialist)`}>
                          {a.name} (Data Entry Specialist)
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Quality Control Specialists (Level 2)">
                      {qcAgents.map((a) => (
                        <option key={a.id} value={`${a.name} (Quality Control Specialist)`}>
                          {a.name} (Quality Control Specialist)
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                    Routes to Supervision Approval before MM notification
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Return to Supervision Approval</span>
                  </button>
                </div>
              </form>

              {/* Ticket Return History & Approval Status */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                  Return &amp; Supervision Approval History ({(contract.inquiries || []).length})
                </h4>
                {(contract.inquiries || []).length === 0 ? (
                  <div className="text-center py-4 text-slate-400">
                    No return-to-MM requests recorded for this contract.
                  </div>
                ) : (
                  (contract.inquiries || []).map((inq) => (
                    <div
                      key={inq.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          From: {inq.sentBy} &rarr; MM: {inq.marketManagerName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            inq.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : inq.status === 'pending_supervision_approval' ||
                                (inq.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inq))
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : inq.status === 'supervision_rejected'
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {inq.status === 'resolved'
                            ? `Resolved${inq.supervisionApprovedBy ? ` (Approved by ${inq.supervisionApprovedBy})` : ''}`
                            : inq.status === 'pending_supervision_approval' ||
                              (inq.status === 'pending_mm_response' && !hasSupervisionReturnApproval(inq))
                            ? 'Pending Supervision Approval (MM Not Yet Alerted)'
                            : inq.status === 'supervision_rejected'
                            ? `Rejected by ${inq.supervisionRejectedBy || 'Youssef Ahmed'}`
                            : inq.status === 'pending_supervision_reassign'
                            ? `MM Responded${inq.supervisionApprovedBy ? ` • Approved by ${inq.supervisionApprovedBy}` : ''}`
                            : `Approved by ${inq.supervisionApprovedBy} • Assigned to MM`}
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">
                        <strong className="text-rose-600 dark:text-rose-400">Missing Points:</strong> {inq.missingPoints.join('; ')}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                        "{inq.inquiryNotes}"
                      </p>
                      {inq.status === 'supervision_rejected' && inq.supervisionRejectionRemarks && (
                        <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                          <strong>Rejected by {inq.supervisionRejectedBy || 'Youssef Ahmed'}:</strong> {inq.supervisionRejectionRemarks}
                        </div>
                      )}
                      {inq.mmResponseNotes && (
                        <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-[11px] text-emerald-900 dark:text-emerald-200">
                          <strong>Market Manager Response:</strong> {inq.mmResponseNotes}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
