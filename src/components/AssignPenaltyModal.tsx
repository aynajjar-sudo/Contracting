import React, { useState } from 'react';
import { 
  X, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  User, 
  Flame, 
  Scale, 
  Trash2, 
  History,
  Shield,
  Sparkles
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { PenaltyPointsValue, StaffPenalty } from '../types/crm.ts';
import { ALLOWED_PENALTY_POINTS, canAssignMistakePenalty } from '../utils/performance.ts';

interface AssignPenaltyModalProps {
  isOpen?: boolean;
  onClose: () => void;
  preselectedStaffMemberId?: string;
  preselectedContractId?: string;
}

export const AssignPenaltyModal: React.FC<AssignPenaltyModalProps> = ({
  isOpen = true,
  onClose,
  preselectedStaffMemberId,
  preselectedContractId
}) => {
  const { 
    teamMembers, 
    contracts, 
    currentUser, 
    loginAsStaff,
    penalties, 
    addStaffPenalty, 
    removeStaffPenalty 
  } = useCRM();

  const [activeTab, setActiveTab] = useState<'assign' | 'log'>('assign');

  // Staff lists
  const dataEntryStaff = teamMembers.filter((m) => m.role === 'sourcing_data_entry');
  const qcStaff = teamMembers.filter((m) => m.role === 'sourcing_qc');
  const sourcingStaff = [...dataEntryStaff, ...qcStaff];

  // Default target
  const initialStaff = sourcingStaff.find(s => s.id === preselectedStaffMemberId) || sourcingStaff[0];

  const [selectedStaffId, setSelectedStaffId] = useState<string>(initialStaff?.id || 'de-1');
  const [selectedContractId, setSelectedContractId] = useState<string>(preselectedContractId || '');
  const [pointsValue, setPointsValue] = useState<PenaltyPointsValue>(-1);
  const [reason, setReason] = useState<string>('');
  const [supervisorName, setSupervisorName] = useState<string>(
    currentUser.name === 'Karim Khamis' ? 'Karim Khamis' : 'Youssef Ahmed'
  );

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  if (!isOpen) return null;

  const targetMember = teamMembers.find(m => m.id === selectedStaffId);
  const targetRole = targetMember?.role === 'sourcing_qc' ? 'qc' : 'data_entry';
  const targetContract = contracts.find(c => c.id === selectedContractId);

  const isSupervisorAuthorized = canAssignMistakePenalty(supervisorName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (!targetMember) {
      setErrorBanner('Please select a valid staff member.');
      return;
    }

    if (!reason.trim()) {
      setErrorBanner('Please provide a specific reason for the mistake penalty.');
      return;
    }

    const res = addStaffPenalty({
      staffMemberId: targetMember.id,
      staffMemberName: targetMember.name,
      taskRole: targetRole,
      contractId: targetContract?.id,
      contractTitle: targetContract?.title,
      hotelName: targetContract?.hotelName,
      points: pointsValue,
      reason: reason.trim(),
      assignedBy: supervisorName,
    });

    if (res.success) {
      setSuccessBanner(`Successfully assigned ${pointsValue} points penalty to ${targetMember.name} by ${supervisorName}.`);
      setReason('');
      setTimeout(() => {
        setSuccessBanner(null);
        setActiveTab('log');
      }, 1500);
    } else {
      setErrorBanner(res.error || 'Failed to assign penalty.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-rose-100 dark:border-rose-950/80 bg-gradient-to-r from-rose-950 via-slate-900 to-indigo-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/20 flex items-center justify-center text-rose-300 ring-2 ring-rose-500/30">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-white">
                  Sourcing Leadership Penalty Authority
                </h2>
                <span className="bg-rose-500/30 text-rose-200 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-rose-400/30">
                  Minus Points (-1 to -30)
                </span>
              </div>
              <p className="text-xs text-rose-200/80">
                Authorized exclusively for Youssef Ahmed & Karim Khamis to deduct points for Data Entry or QC mistakes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-white/10 p-0.5 rounded-xl flex items-center text-xs font-bold mr-1">
              <button
                type="button"
                onClick={() => setActiveTab('assign')}
                className={`px-3 py-1 rounded-lg transition ${
                  activeTab === 'assign' ? 'bg-white text-slate-900 shadow-xs' : 'text-rose-100 hover:text-white'
                }`}
              >
                Assign Minus Points
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('log')}
                className={`px-3 py-1 rounded-lg transition flex items-center gap-1 ${
                  activeTab === 'log' ? 'bg-white text-slate-900 shadow-xs' : 'text-rose-100 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Log ({penalties.length})</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Supervisor Authority Check Banner */}
        <div className="p-3.5 bg-slate-100 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-slate-600 dark:text-slate-300 font-semibold">Authorized Sourcing Supervisor:</span>
            <span className="font-extrabold text-purple-700 dark:text-purple-300">
              {supervisorName}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
            <span className="text-slate-400 px-1 font-normal">Switch:</span>
            <button
              type="button"
              onClick={() => {
                setSupervisorName('Youssef Ahmed');
                loginAsStaff('lead-1');
              }}
              className={`px-2 py-0.5 rounded transition ${
                supervisorName === 'Youssef Ahmed' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Youssef Ahmed
            </button>
            <button
              type="button"
              onClick={() => {
                setSupervisorName('Karim Khamis');
                loginAsStaff('lead-2');
              }}
              className={`px-2 py-0.5 rounded transition ${
                supervisorName === 'Karim Khamis' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Karim Khamis
            </button>
          </div>
        </div>

        {/* Success Banner */}
        {successBanner && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border-b border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
        )}

        {/* Error Banner */}
        {errorBanner && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/80 border-b border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* TAB 1: ASSIGN FORM */}
        {activeTab === 'assign' ? (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Target Staff Member Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sourcing Team Member <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500"
                >
                  <optgroup label="Level 1: Data Entry Specialists (8)">
                    {dataEntryStaff.map((de) => (
                      <option key={de.id} value={de.id}>
                        👤 {de.name} (Data Entry)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Level 2: QC Specialists (7)">
                    {qcStaff.map((qc) => (
                      <option key={qc.id} value={qc.id}>
                        🛡️ {qc.name} (Quality Control)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Task Role Indicator */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mistake Stage Role
                </label>
                <div className="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold flex items-center justify-between">
                  <span className={targetRole === 'qc' ? 'text-cyan-600' : 'text-amber-600'}>
                    {targetRole === 'qc' ? '🛡️ Quality Control Task Mistake' : '📄 Data Entry Task Mistake'}
                  </span>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-mono">
                    Auto-selected
                  </span>
                </div>
              </div>
            </div>

            {/* Minus Points Selector (-1 to -30) */}
            <div>
              <label
                htmlFor="minus-points-select"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                <span>Minus Points Deduction (-1 to -30) <span className="text-rose-500">*</span></span>
              </label>

              <select
                id="minus-points-select"
                value={pointsValue}
                onChange={(e) => setPointsValue(Number(e.target.value) as PenaltyPointsValue)}
                className="w-full bg-rose-50/50 dark:bg-rose-950/30 border-2 border-rose-300 dark:border-rose-800 rounded-xl px-3 py-2 text-xs font-black text-rose-700 dark:text-rose-300 focus:ring-2 focus:ring-rose-500 tabular-nums"
              >
                {ALLOWED_PENALTY_POINTS.map((pts) => (
                  <option key={pts} value={pts}>
                    {pts}
                  </option>
                ))}
              </select>
            </div>

            {/* Related Contract (Optional) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Related Contract / Deal (Optional)
              </label>
              <select
                value={selectedContractId}
                onChange={(e) => setSelectedContractId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 font-medium"
              >
                <option value="">-- No specific contract (General workflow error) --</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    📄 {c.title} &bull; {c.hotelName} ({c.destinationCountry})
                  </option>
                ))}
              </select>
            </div>

            {/* Mistake Reason / Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mistake Reason & Corrective Instructions <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Detail what error occurred (e.g., incorrect breakfast supplement entered, missed seasonal validity dates, failed 2nd verification) and guidance for the staff member."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {/* Performance Calculation Preview */}
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300">Staff Performance Impact:</span>
                <span className="font-black text-rose-600 dark:text-rose-400">
                  {pointsValue} Points Deducted
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                The minus points will be subtracted from {targetMember?.name}'s total performance score (collected via 1-10 difficulty rating and stop-sell actions), immediately lowering their ranking in the Top Achievers leaderboard.
              </p>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Supervisor: <strong>{supervisorName}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Confirm Minus Points ({pointsValue})</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* TAB 2: PENALTIES LOG */
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Sourcing Team Mistakes & Penalties Log
              </h3>
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
                {penalties.length} Total Records
              </span>
            </div>

            {penalties.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No mistake penalties recorded. The sourcing team currently has a clean record!
              </div>
            ) : (
              <div className="space-y-3">
                {penalties.map((pen) => (
                  <div
                    key={pen.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {pen.staffMemberName}
                        </span>
                        <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-1.5 py-0.2 rounded uppercase">
                          {pen.taskRole === 'qc' ? 'QC Specialist' : 'Data Entry Specialist'}
                        </span>
                        <span className="font-black text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-950 px-2 py-0.2 rounded-full text-xs">
                          {pen.points} pts
                        </span>
                      </div>

                      <p className="text-slate-700 dark:text-slate-300 font-medium">
                        {pen.reason}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400 pt-1">
                        <span>Assigned by: <strong className="text-purple-600 dark:text-purple-400">{pen.assignedBy}</strong></span>
                        {pen.hotelName && <span>Hotel: {pen.hotelName}</span>}
                        <span>Date: {new Date(pen.assignedAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {/* Delete / Revoke Penalty Button */}
                    <button
                      type="button"
                      onClick={() => removeStaffPenalty(pen.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg transition"
                      title="Revoke / Remove Penalty Record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
