import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, RotateCcw, Save, Search } from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { canEditLeaveBalances } from '../utils/rolePermissions.ts';
import {
  DEFAULT_ANNUAL_LEAVE_ALLOWANCE,
  formatLeaveDays,
  getMemberLeaveSnapshot,
  roundToQuarter,
} from '../utils/leaveBalanceUtils.ts';
import { StaffAvatar } from './StaffAvatar.tsx';
import type { TeamMember } from '../types/crm.ts';

type RoleGroupFilter =
  | 'all'
  | 'market_managers'
  | 'sourcing_supervision'
  | 'sourcing_data_entry'
  | 'sourcing_qc';

interface TeamLeaveBalanceEditorProps {
  compact?: boolean;
}

export const TeamLeaveBalanceEditor: React.FC<TeamLeaveBalanceEditorProps> = ({ compact = false }) => {
  const { currentUser, teamMembers, updateStaffLeaveBalances } = useCRM();
  const isHead = canEditLeaveBalances(currentUser);

  const [roleFilter, setRoleFilter] = useState<RoleGroupFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [bulkDaysInput, setBulkDaysInput] = useState<string>('30');
  const [draftBalances, setDraftBalances] = useState<Record<string, { remaining: string; allowance: string }>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, { remaining: string; allowance: string }> = {};
    for (const member of teamMembers) {
      const snap = getMemberLeaveSnapshot(member);
      initial[member.id] = {
        remaining: formatLeaveDays(snap.remainingDays),
        allowance: formatLeaveDays(snap.totalDays),
      };
    }
    setDraftBalances(initial);
  }, [teamMembers]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return teamMembers.filter((m) => {
      if (roleFilter === 'market_managers' && m.role !== 'contracting') return false;
      if (roleFilter === 'sourcing_supervision' && m.role !== 'sourcing_leadership') return false;
      if (roleFilter === 'sourcing_data_entry' && m.role !== 'sourcing_data_entry') return false;
      if (roleFilter === 'sourcing_qc' && m.role !== 'sourcing_qc') return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.role.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [teamMembers, roleFilter, searchTerm]);

  if (!isHead) return null;

  const parseDraftNumber = (raw: string | undefined, fallback: number): number => {
    const num = parseFloat(raw ?? '');
    if (!Number.isFinite(num) || num < 0) return fallback;
    return roundToQuarter(num);
  };

  const handleFieldChange = (
    memberId: string,
    field: 'remaining' | 'allowance',
    value: string
  ) => {
    setSaveMessage(null);
    setErrorMessage(null);
    setDraftBalances((prev) => ({
      ...prev,
      [memberId]: {
        remaining: field === 'remaining' ? value : prev[memberId]?.remaining ?? '30',
        allowance: field === 'allowance' ? value : prev[memberId]?.allowance ?? '30',
      },
    }));
  };

  const handleApplyToFiltered = () => {
    const parsed = parseFloat(bulkDaysInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setErrorMessage('Enter a valid non-negative number of days (e.g., 30 or 15.5).');
      return;
    }
    const normalized = formatLeaveDays(roundToQuarter(parsed));
    setDraftBalances((prev) => {
      const next = { ...prev };
      for (const m of filteredMembers) {
        const curAllowance = parseDraftNumber(next[m.id]?.allowance, DEFAULT_ANNUAL_LEAVE_ALLOWANCE);
        next[m.id] = {
          remaining: normalized,
          allowance: formatLeaveDays(Math.max(curAllowance, roundToQuarter(parsed))),
        };
      }
      return next;
    });
    setErrorMessage(null);
    setSaveMessage(
      `Staged ${normalized} remaining days for ${filteredMembers.length} shown staff. Click "Save Team Leave Balances" to apply.`
    );
  };

  const handleResetDrafts = () => {
    const reset: Record<string, { remaining: string; allowance: string }> = {};
    for (const m of teamMembers) {
      const snap = getMemberLeaveSnapshot(m);
      reset[m.id] = {
        remaining: formatLeaveDays(snap.remainingDays),
        allowance: formatLeaveDays(snap.totalDays),
      };
    }
    setDraftBalances(reset);
    setSaveMessage(null);
    setErrorMessage(null);
  };

  const handleSaveAll = () => {
    const updates = teamMembers.map((member) => {
      const snap = getMemberLeaveSnapshot(member);
      const draft = draftBalances[member.id];
      const remainingDays = parseDraftNumber(draft?.remaining, snap.remainingDays);
      const totalAllowanceDays = parseDraftNumber(draft?.allowance, snap.totalDays);
      return {
        memberId: member.id,
        remainingDays,
        totalAllowanceDays,
      };
    });

    const result = updateStaffLeaveBalances(updates);
    if (!result.success) {
      setErrorMessage(result.error || 'Failed to update leave balances.');
      return;
    }
    setErrorMessage(null);
    setSaveMessage(
      `Saved starting remaining leave balances for ${result.updatedCount} team members. Future approved leave requests (¼, ½, 1–30 days) will auto-deduct from these balances.`
    );
  };

  const getDirtyCount = (members: TeamMember[]) =>
    members.filter((m) => {
      const snap = getMemberLeaveSnapshot(m);
      const draft = draftBalances[m.id];
      if (!draft) return false;
      return (
        parseDraftNumber(draft.remaining, snap.remainingDays) !== snap.remainingDays ||
        parseDraftNumber(draft.allowance, snap.totalDays) !== snap.totalDays
      );
    }).length;

  const dirtyCount = getDirtyCount(teamMembers);

  return (
    <div
      className="bg-white dark:bg-[#111113] border border-[#c59b27]/40 rounded-xl overflow-hidden text-neutral-900 dark:text-slate-100 shadow-xs"
      data-testid="head-leave-balance-editor"
    >
      <div className="p-4 border-b border-neutral-200 dark:border-[#27272A] bg-amber-50/70 dark:bg-[#161510] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#C59B27]/15 border border-[#C59B27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746] shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 dark:text-white">
                Team Remaining Leave Balance Configuration
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#C59B27]/15 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] border border-[#C59B27]/40">
                Head of Contracting Only
              </span>
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-slate-400 mt-0.5">
              Set the starting remaining leave balance for the entire team ({teamMembers.length} members). Approved leave requests will automatically deduct from these balances.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {dirtyCount > 0 && (
            <button
              type="button"
              onClick={handleResetDrafts}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-neutral-300 dark:border-[#27272A] text-neutral-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            className="px-4 py-1.5 rounded-lg bg-[#C59B27] hover:bg-[#DFB746] text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              Save Team Leave Balances{dirtyCount > 0 ? ` (${dirtyCount} Modified)` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Filters + Bulk Quick-Set Bar */}
      <div className="px-4 py-3 border-b border-neutral-200 dark:border-[#27272A] bg-neutral-50 dark:bg-[#0C0C0E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter staff name..."
              aria-label="Filter team members by name"
              className="bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg pl-8 pr-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:border-[#C59B27] focus:outline-none w-44"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleGroupFilter)}
            aria-label="Filter team group for leave balance"
            className="bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-900 dark:text-white focus:border-[#C59B27] focus:outline-none cursor-pointer"
          >
            <option value="all">Entire Team ({teamMembers.length})</option>
            <option value="market_managers">Market Managers (6)</option>
            <option value="sourcing_supervision">Sourcing Supervision (2)</option>
            <option value="sourcing_data_entry">Sourcing Data Entry (9)</option>
            <option value="sourcing_qc">Sourcing QC (8)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-neutral-600 dark:text-slate-400 font-semibold">Set visible remaining days:</span>
          <input
            type="number"
            step="0.25"
            min="0"
            max="60"
            value={bulkDaysInput}
            onChange={(e) => setBulkDaysInput(e.target.value)}
            aria-label="Bulk starting remaining days"
            className="w-20 bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-neutral-900 dark:text-white text-right focus:border-[#C59B27] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyToFiltered}
            className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#C59B27]/40 text-[#8c6910] dark:text-[#DFB746] text-[11px] font-bold cursor-pointer transition"
          >
            Apply to Shown ({filteredMembers.length})
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="mx-4 mt-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs font-semibold">
          {errorMessage}
        </div>
      )}

      {saveMessage && (
        <div className="mx-4 mt-3 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      <div className={`overflow-x-auto ${compact ? 'max-h-72' : 'max-h-96'} overflow-y-auto`}>
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-100 dark:bg-[#18181B] text-neutral-700 dark:text-slate-300 uppercase text-[10px] font-extrabold border-b border-neutral-200 dark:border-[#27272A] sticky top-0 z-10">
            <tr>
              <th className="py-2.5 px-3">Staff Member</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3 text-right">Annual Allowance</th>
              <th className="py-2.5 px-3 text-right">Used (Auto)</th>
              <th className="py-2.5 px-3 text-right">Remaining Balance (Days)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-[#27272A]">
            {filteredMembers.map((member) => {
              const snap = getMemberLeaveSnapshot(member);
              const draft = draftBalances[member.id] ?? {
                remaining: formatLeaveDays(snap.remainingDays),
                allowance: formatLeaveDays(snap.totalDays),
              };
              const remainingVal = parseDraftNumber(draft.remaining, snap.remainingDays);
              const allowanceVal = Math.max(
                parseDraftNumber(draft.allowance, snap.totalDays),
                remainingVal
              );
              const computedUsed = Math.max(0, roundToQuarter(allowanceVal - remainingVal));
              const isModified =
                remainingVal !== snap.remainingDays || allowanceVal !== snap.totalDays;

              return (
                <tr
                  key={member.id}
                  className={isModified ? 'bg-[#C59B27]/10' : 'hover:bg-neutral-50 dark:hover:bg-black/40'}
                >
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2">
                      <StaffAvatar
                        name={member.name}
                        role={member.role}
                        staffColorHex={member.staffColorHex}
                        size="sm"
                      />
                      <span className="font-bold text-neutral-900 dark:text-white">{member.name}</span>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-neutral-600 dark:text-slate-400 capitalize text-[11px]">
                    {member.role.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="60"
                      value={draft.allowance}
                      onChange={(e) => handleFieldChange(member.id, 'allowance', e.target.value)}
                      aria-label={`Annual allowance for ${member.name}`}
                      className="w-20 bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] rounded px-2 py-1 text-right font-mono tabular-nums text-neutral-900 dark:text-slate-200 focus:border-[#C59B27] focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#8c6910] dark:text-[#DFB746] font-bold">
                    {formatLeaveDays(computedUsed)} Days
                  </td>
                  <td className="py-2 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        max="60"
                        value={draft.remaining}
                        onChange={(e) => handleFieldChange(member.id, 'remaining', e.target.value)}
                        aria-label={`Remaining leave balance for ${member.name}`}
                        data-testid={`leave-balance-input-${member.id}`}
                        className="w-24 bg-white dark:bg-black border border-[#C59B27]/50 rounded px-2 py-1 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 focus:border-[#DFB746] focus:outline-none"
                      />
                      <span className="text-[11px] text-neutral-500 dark:text-slate-400">Days</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
