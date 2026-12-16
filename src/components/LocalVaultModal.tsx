import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  HardDrive,
  Loader2,
  Paperclip,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { formatFileSize, triggerBrowserPcDownload } from '../utils/contractAttachments.ts';
import { canAccessLocalVault } from '../utils/rolePermissions.ts';
import {
  computeVaultSummary,
  filterVaultContracts,
  filterVaultDocuments,
  formatVaultDateLabel,
  validateVaultBackupPayload,
  validateVaultDocumentFile,
  type VaultDocumentRecord,
} from '../utils/localVaultSync.ts';

interface LocalVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FORMAT_BADGE_STYLES: Record<VaultDocumentRecord['fileFormat'], string> = {
  pdf: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
  excel: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
  word: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800',
  csv: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800',
  text: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
  image: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800',
};

export const LocalVaultModal: React.FC<LocalVaultModalProps> = ({ isOpen, onClose }) => {
  const {
    currentUser,
    contracts,
    hotels,
    lostHotels,
    teamMembers,
    attendanceRecords,
    leaveRequests,
    shiftSwapRequests,
    localVaultLastSavedAt,
    localVaultStateBytes,
    saveNowToLocalVault,
    exportLocalVaultSnapshot,
    restoreLocalVaultSnapshot,
  } = useCRM();

  const hasVaultAccess = canAccessLocalVault(currentUser);

  const staffAuthHeaders = useMemo(
    () => ({
      'x-staff-id': currentUser?.id || '',
      'x-staff-name': currentUser?.name || '',
      'x-staff-role': currentUser?.role || '',
    }),
    [currentUser?.id, currentUser?.name, currentUser?.role]
  );

  const [documents, setDocuments] = useState<VaultDocumentRecord[]>([]);
  const [serverStateBytes, setServerStateBytes] = useState<number>(localVaultStateBytes);
  const [isLoadingDocs, setIsLoadingDocs] = useState<boolean>(false);
  const [isSavingSnapshot, setIsSavingSnapshot] = useState<boolean>(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState<boolean>(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [docSearch, setDocSearch] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [vaultViewTab, setVaultViewTab] = useState<'all' | 'documents' | 'contracts'>('all');
  const [uploadCategory, setUploadCategory] = useState<string>('Contract Document');
  const [uploadHotelName, setUploadHotelName] = useState<string>('');
  const [uploadNotes, setUploadNotes] = useState<string>('');

  const fetchDocuments = useCallback(async () => {
    if (!hasVaultAccess) return;
    setIsLoadingDocs(true);
    try {
      const res = await fetch('/api/local-vault/documents', {
        headers: staffAuthHeaders,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Could not load Local Vault documents.');
      }
      const data = (await res.json()) as {
        documents?: VaultDocumentRecord[];
        stateSizeBytes?: number;
      };
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
      if (typeof data.stateSizeBytes === 'number') {
        setServerStateBytes(data.stateSizeBytes);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to reach Local Vault storage.'
      );
    } finally {
      setIsLoadingDocs(false);
    }
  }, [hasVaultAccess, staffAuthHeaders]);

  useEffect(() => {
    if (!isOpen || !hasVaultAccess) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDocSearch('');
    setDateFilter('');
    void fetchDocuments();
  }, [isOpen, hasVaultAccess, fetchDocuments]);

  const summary = useMemo(
    () =>
      computeVaultSummary(
        {
          contracts,
          hotels,
          lostHotels,
          teamMembers,
          attendanceRecords,
          leaveRequests,
          shiftSwapRequests,
        },
        documents,
        serverStateBytes || localVaultStateBytes
      ),
    [
      contracts,
      hotels,
      lostHotels,
      teamMembers,
      attendanceRecords,
      leaveRequests,
      shiftSwapRequests,
      documents,
      serverStateBytes,
      localVaultStateBytes,
    ]
  );

  const filteredDocuments = useMemo(
    () => filterVaultDocuments(documents, docSearch, dateFilter),
    [documents, docSearch, dateFilter]
  );

  const filteredContracts = useMemo(
    () => filterVaultContracts(contracts, docSearch, dateFilter),
    [contracts, docSearch, dateFilter]
  );

  const hasActiveFilter = Boolean(docSearch.trim() || dateFilter.trim());
  const visibleTotalCount =
    vaultViewTab === 'documents'
      ? filteredDocuments.length
      : vaultViewTab === 'contracts'
      ? filteredContracts.length
      : filteredDocuments.length + filteredContracts.length;

  const handleManualSave = async () => {
    if (!hasVaultAccess) return;
    setIsSavingSnapshot(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await saveNowToLocalVault();
    setIsSavingSnapshot(false);
    if (!res.saved) {
      setErrorMessage(res.error || 'Could not save CRM data to Local Vault.');
      return;
    }
    setStatusMessage('All CRM datasets saved to the Local Vault.');
    void fetchDocuments();
  };

  const handleExportBackup = () => {
    if (!hasVaultAccess) return;
    setErrorMessage(null);
    const snapshot = exportLocalVaultSnapshot();
    const payload = JSON.stringify({ snapshot }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const dateStamp = new Date().toISOString().split('T')[0];
    anchor.href = url;
    anchor.download = `now-crm-local-vault-${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setStatusMessage('Local Vault JSON backup exported.');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!hasVaultAccess) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = JSON.parse(text) as unknown;
        const validation = validateVaultBackupPayload(parsed);
        if (!validation.valid || !validation.snapshot) {
          setErrorMessage(validation.error || 'Invalid Local Vault backup file.');
          return;
        }
        const restored = await restoreLocalVaultSnapshot(validation.snapshot);
        if (!restored.restored) {
          setErrorMessage(restored.error || 'Failed to restore backup into Local Vault.');
          return;
        }
        setStatusMessage('Local Vault backup restored across all CRM datasets.');
        void fetchDocuments();
      } catch {
        setErrorMessage('Backup file must be valid JSON exported from Local Vault.');
      }
    };
    reader.onerror = () => {
      setErrorMessage('Could not read the selected backup file.');
    };
    reader.readAsText(file);
  };

  const handleUploadVaultDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!hasVaultAccess) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    const validation = validateVaultDocumentFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Unsupported document type.');
      return;
    }

    setIsUploadingDoc(true);
    try {
      triggerBrowserPcDownload(file, file.name);
      const res = await fetch('/api/local-vault/documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...staffAuthHeaders,
        },
        body: JSON.stringify({
          metadataOnly: true,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileSizeBytes: file.size,
          uploadedBy: currentUser?.name || 'Head of Contracting',
          category: uploadCategory,
          hotelName: uploadHotelName.trim() || undefined,
          notes: uploadNotes.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        document?: VaultDocumentRecord;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setErrorMessage(data.error || 'Failed to log PC-saved document reference.');
        return;
      }
      setDocuments((prev) => [data.document!, ...prev]);
      setUploadHotelName('');
      setUploadNotes('');
      setStatusMessage(
        `"${data.document.fileName}" saved directly to your PC (0 system & CRM space used).`
      );
    } catch {
      setErrorMessage('Network error while logging PC-saved document reference.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDeleteVaultDocument = async (doc: VaultDocumentRecord) => {
    if (!hasVaultAccess) return;
    setDeletingDocId(doc.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/local-vault/documents/${doc.id}`, {
        method: 'DELETE',
        headers: staffAuthHeaders,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setErrorMessage(errBody?.error || 'Could not remove document from Local Vault.');
        return;
      }
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
      setStatusMessage(`Removed "${doc.fileName}" from Local Vault.`);
    } catch {
      setErrorMessage('Network error while deleting document from Local Vault.');
    } finally {
      setDeletingDocId(null);
    }
  };

  if (!isOpen || !hasVaultAccess) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Local Vault Storage and Document Manager"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] bg-white dark:bg-[#0d0d10] text-slate-900 dark:text-white border border-slate-200 dark:border-[#c59b27]/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Local Vault &amp; Document Storage
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Head of Contracting exclusive vault for CRM backups and PC-saved document logs with zero Firestore quota usage.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Local Vault manager"
            className="p-1.5 rounded-xl text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Status / Error Feedback */}
          {statusMessage && (
            <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/70 text-emerald-800 dark:text-emerald-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-700/70 text-rose-800 dark:text-rose-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {/* Top Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                Auto-Saved CRM Records
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-neutral-400">Contracts &amp; Promos:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right tabular-nums">
                  {summary.contractsCount}
                </span>
                <span className="text-slate-500 dark:text-neutral-400">Contracted Hotels:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right tabular-nums">
                  {summary.hotelsCount}
                </span>
                <span className="text-slate-500 dark:text-neutral-400">Team Members:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right tabular-nums">
                  {summary.teamMembersCount}
                </span>
                <span className="text-slate-500 dark:text-neutral-400">Attendance / Leaves:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right tabular-nums">
                  {summary.attendanceCount} / {summary.leaveRequestsCount}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746]">
                Vault Disk &amp; Documents
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-neutral-400">CRM Vault Snapshot:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right font-mono">
                  {formatFileSize(summary.estimatedSnapshotBytes)}
                </span>
                <span className="text-slate-500 dark:text-neutral-400">Logged Documents:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right tabular-nums">
                  {summary.documentsCount} files
                </span>
                <span className="text-slate-500 dark:text-neutral-400">System File Space:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 text-right font-mono">
                  {formatFileSize(summary.totalDocumentBytes)}
                </span>
                <span className="text-slate-500 dark:text-neutral-400">Last Auto-Save:</span>
                <span className="font-medium text-slate-700 dark:text-neutral-200 text-right truncate">
                  {localVaultLastSavedAt
                    ? new Date(localVaultLastSavedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Active'}
                </span>
              </div>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Firestore Quota Consumption
                </div>
                <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                  0 Bytes
                </div>
                <p className="text-[11px] text-slate-600 dark:text-neutral-300 mt-1">
                  All changes save automatically to your browser IndexedDB and server disk vault.
                </p>
              </div>
            </div>
          </div>

          {/* Backup & Sync Controls */}
          <div className="bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Vault Snapshot &amp; Portable Backups
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                Export all CRM contracts, hotels, roster, attendance, and settings as a single JSON backup or restore anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualSave}
                disabled={isSavingSnapshot}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
              >
                {isSavingSnapshot ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Now to Local Vault</span>
              </button>

              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#c59b27] hover:brightness-110 text-black text-xs font-black transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Backup (.json)</span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 dark:bg-black dark:hover:bg-neutral-900 border border-slate-300 dark:border-neutral-700 text-slate-800 dark:text-neutral-200 text-xs font-bold transition cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746]" />
                <span>Restore Backup (.json)</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreBackup}
                  aria-label="Restore Local Vault JSON backup"
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Save Standalone Document Directly to PC & Log Reference */}
          <div className="bg-slate-50 dark:bg-[#141418] border border-amber-300/80 dark:border-[#c59b27]/35 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#8c6910] dark:text-[#dfb746] uppercase tracking-wider">
                  Save Document Copy to My PC (Log Reference Only)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                  PDF, Excel, Word, CSV, TXT, or Image files up to 15 MB save directly to your PC with zero system or CRM storage used.
                </p>
              </div>
              <label
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                  isUploadingDoc
                    ? 'bg-slate-200 dark:bg-neutral-800 text-slate-400 dark:text-neutral-400 cursor-wait'
                    : 'bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black hover:brightness-110'
                }`}
              >
                {isUploadingDoc ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving to PC...</span>
                  </>
                ) : (
                  <>
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Save to My PC &amp; Log</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.xls,.xlsx,.doc,.docx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                  disabled={isUploadingDoc}
                  onChange={(e) => void handleUploadVaultDocument(e)}
                  aria-label="Save document copy to my PC and log reference"
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="vault-doc-category"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1"
                >
                  Category
                </label>
                <select
                  id="vault-doc-category"
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="w-full bg-white dark:bg-black border border-slate-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-[#c59b27] focus:outline-none"
                >
                  <option value="Contract Document">Contract Document</option>
                  <option value="Promotion Sheet">Promotion Sheet</option>
                  <option value="Rate Sheet">Rate Sheet</option>
                  <option value="Legal & KYC">Legal &amp; KYC</option>
                  <option value="Commercial Document">Commercial Document</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="vault-doc-hotel"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1"
                >
                  Hotel / Reference (Optional)
                </label>
                <input
                  id="vault-doc-hotel"
                  type="text"
                  value={uploadHotelName}
                  onChange={(e) => setUploadHotelName(e.target.value)}
                  placeholder="e.g. Rixos Bab Al Bahr"
                  className="w-full bg-white dark:bg-black border border-slate-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 focus:border-[#c59b27] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="vault-doc-notes"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-neutral-300 mb-1"
                >
                  Notes (Optional)
                </label>
                <input
                  id="vault-doc-notes"
                  type="text"
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="e.g. Signed 2027 addendum"
                  className="w-full bg-white dark:bg-black border border-slate-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 focus:border-[#c59b27] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Stored Contracts & Documents Search + List */}
          <div className="bg-white dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-neutral-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#a9801a] dark:text-[#dfb746]" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Stored Contracts &amp; Documents ({visibleTotalCount})
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    role="tablist"
                    aria-label="Local Vault stored items filter"
                    className="inline-flex items-center bg-slate-200/70 dark:bg-[#141418] border border-slate-200 dark:border-neutral-800 rounded-lg p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultViewTab === 'all'}
                      onClick={() => setVaultViewTab('all')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        vaultViewTab === 'all'
                          ? 'bg-[#c59b27] text-black'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      All ({filteredDocuments.length + filteredContracts.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultViewTab === 'documents'}
                      onClick={() => setVaultViewTab('documents')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        vaultViewTab === 'documents'
                          ? 'bg-[#c59b27] text-black'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Documents ({filteredDocuments.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vaultViewTab === 'contracts'}
                      onClick={() => setVaultViewTab('contracts')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                        vaultViewTab === 'contracts'
                          ? 'bg-[#c59b27] text-black'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Contracts ({filteredContracts.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void fetchDocuments()}
                    aria-label="Refresh Local Vault documents"
                    className="p-1.5 rounded-lg bg-white dark:bg-[#141418] border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDocs ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Search Bar by File Name or Date */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search stored contracts & documents by file name, hotel, or date (e.g. 2026-10-18, Dec 8)..."
                    aria-label="Search stored contracts and documents by file name or date"
                    className="w-full bg-white dark:bg-[#141418] border border-slate-300 dark:border-neutral-700 rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 focus:border-[#c59b27] focus:outline-none"
                  />
                  {docSearch && (
                    <button
                      type="button"
                      onClick={() => setDocSearch('')}
                      aria-label="Clear search query"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="relative sm:w-44 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    aria-label="Filter stored contracts and documents by date"
                    className="w-full bg-white dark:bg-[#141418] border border-slate-300 dark:border-neutral-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-white dark:[color-scheme:dark] focus:border-[#c59b27] focus:outline-none"
                  />
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocSearch('');
                      setDateFilter('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-[#141418] hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold text-slate-700 dark:text-neutral-200 transition cursor-pointer shrink-0"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>

            {visibleTotalCount === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-neutral-400">
                {isLoadingDocs && vaultViewTab !== 'contracts'
                  ? 'Loading stored records from Local Vault...'
                  : hasActiveFilter
                  ? 'No stored contracts or documents match your search or date filter.'
                  : 'No contracts or documents stored in the Local Vault yet.'}
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/80">
                {vaultViewTab !== 'contracts' && filteredDocuments.length > 0 && (
                  <>
                    {vaultViewTab === 'all' && (
                      <div className="px-4 py-1.5 bg-slate-50 dark:bg-neutral-950/90 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 border-b border-slate-200 dark:border-neutral-800/80">
                        Uploaded Documents &amp; Attachments ({filteredDocuments.length})
                      </div>
                    )}
                    {filteredDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        data-testid={`vault-doc-row-${doc.id}`}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-neutral-900/50 transition"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border shrink-0 mt-0.5 ${
                              FORMAT_BADGE_STYLES[doc.fileFormat]
                            }`}
                          >
                            {doc.fileFormat}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-md">
                                {doc.fileName}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                {formatFileSize(doc.fileSizeBytes)}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${
                                  doc.source === 'contract_attachment'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                }`}
                              >
                                {doc.source === 'contract_attachment'
                                  ? 'Contract Attachment'
                                  : doc.category || 'Vault Document'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 flex flex-wrap items-center gap-2">
                              {doc.hotelName && (
                                <span className="text-slate-700 dark:text-neutral-200">
                                  {doc.hotelName}
                                </span>
                              )}
                              {doc.hotelName && <span>&bull;</span>}
                              <span>Uploaded by {doc.uploadedBy}</span>
                              <span>&bull;</span>
                              <span className="font-mono text-slate-600 dark:text-neutral-300">
                                {formatVaultDateLabel(doc.uploadedAt) ||
                                  new Date(doc.uploadedAt).toLocaleDateString()}
                              </span>
                              {doc.notes && (
                                <>
                                  <span>&bull;</span>
                                  <span className="text-slate-600 dark:text-neutral-300 truncate max-w-xs">
                                    {doc.notes}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-bold px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            Saved on My PC (0 System Space)
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteVaultDocument(doc)}
                            disabled={deletingDocId === doc.id}
                            aria-label={`Delete ${doc.fileName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {vaultViewTab !== 'documents' && filteredContracts.length > 0 && (
                  <>
                    {vaultViewTab === 'all' && (
                      <div className="px-4 py-1.5 bg-slate-50 dark:bg-neutral-950/90 text-[10px] font-bold uppercase tracking-wider text-[#8c6910] dark:text-[#dfb746] border-b border-slate-200 dark:border-neutral-800/80">
                        Stored Contracts &amp; Promotions ({filteredContracts.length})
                      </div>
                    )}
                    {filteredContracts.map((contract) => (
                      <div
                        key={contract.id}
                        data-testid={`vault-contract-row-${contract.id}`}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-neutral-900/50 transition"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded border shrink-0 mt-0.5 bg-amber-50 text-[#8c6910] border-amber-200 dark:bg-amber-950/60 dark:text-[#dfb746] dark:border-[#c59b27]/50">
                            <FileCheck2 className="w-3 h-3" />
                            <span>Contract</span>
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-md">
                                {contract.attachment?.fileName || contract.title}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-slate-200 dark:border-neutral-700 bg-slate-100 dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 uppercase">
                                {contract.stage.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 flex flex-wrap items-center gap-2">
                              <span className="text-slate-700 dark:text-neutral-200 font-medium">
                                {contract.hotelName}
                              </span>
                              {contract.attachment?.fileName && (
                                <>
                                  <span>&bull;</span>
                                  <span className="text-slate-600 dark:text-neutral-300 truncate max-w-xs">
                                    {contract.title}
                                  </span>
                                </>
                              )}
                              <span>&bull;</span>
                              <span>MM: {contract.contractingOwner}</span>
                              <span>&bull;</span>
                              <span className="font-mono text-slate-600 dark:text-neutral-300">
                                Approached: {formatVaultDateLabel(contract.approachedDate) || contract.approachedDate}
                              </span>
                              <span>&bull;</span>
                              <span className="font-mono text-slate-600 dark:text-neutral-300">
                                Updated: {formatVaultDateLabel(contract.lastUpdatedDate) || contract.lastUpdatedDate}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {contract.attachment ? (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/60">
                              Saved on My PC (0 System Space)
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono text-slate-500 dark:text-neutral-500 px-2 py-1 rounded border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-black/50">
                              Saved Record ({contract.id})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
