import type {
  AttendanceRecord,
  ContractPromotionItem,
  LeaveRequest,
  QCDistakeAlarm,
  ShiftSwapRequest,
  StaffPenalty,
  StaffShiftSchedule,
  StopSellRoster,
  TeamMember,
} from '../types/crm.ts';

/**
 * Maps legacy short Sourcing team names (and old IDs such as qc-8 -> de-10)
 * to the official 20-member Sourcing team roster.
 */
export const LEGACY_SOURCING_MEMBER_ID_MAP: Record<string, string> = {
  'qc-8': 'de-10', // Marko Tawfik Wassef moved from QC to Data Entry
};

export const LEGACY_SOURCING_NAME_MAP: Record<string, string> = {
  'Yousef Ahmed': 'Youssef Ahmed',
  'Youssef Ahmed': 'Youssef Ahmed',
  'Karim Khamis': 'Karim Khamis',
  'Ezz Ayman': 'Ezzeldin Ayman Mohammed',
  'Ezzeldin Ayman Mohammed': 'Ezzeldin Ayman Mohammed',
  'Farah Hesham': 'Farah Hesham Abdelatif',
  'Farah Hesham Abdelatif': 'Farah Hesham Abdelatif',
  'Gehad': 'Gehad Fekry Fawzy',
  'Gehad Fekry': 'Gehad Fekry Fawzy',
  'Gehad Fekry Fawzy': 'Gehad Fekry Fawzy',
  'Mostafa Said': 'Mostafa Saied Muhammed',
  'Mostafa Saied': 'Mostafa Saied Muhammed',
  'Mostafa Saied Muhammed': 'Mostafa Saied Muhammed',
  'Moustafa Abd Elsamie': 'Mostafa Abdelsamie Gaballah',
  'Mostafa Abdelsamie': 'Mostafa Abdelsamie Gaballah',
  'Mostafa Abdelsamie Gaballah': 'Mostafa Abdelsamie Gaballah',
  'Mohamed Hassan': 'Mohammed Hassan Abotaleb',
  'Mohammed Hassan': 'Mohammed Hassan Abotaleb',
  'Mohammed Hassan Abotaleb': 'Mohammed Hassan Abotaleb',
  'Omnia Ebrahim': 'Omnia Ibrahim Saad',
  'Omnia Ibrahim': 'Omnia Ibrahim Saad',
  'Omnia Ibrahim Saad': 'Omnia Ibrahim Saad',
  'Nada Refat': 'Nada Refaat Tawfiq',
  'Nada Refaat': 'Nada Refaat Tawfiq',
  'Nada Refaat Tawfiq': 'Nada Refaat Tawfiq',
  'Noha Fathy': 'Noha Fathy Nazmi',
  'Noha Fathy Nazmi': 'Noha Fathy Nazmi',
  'Marko Tawfiq': 'Marko Tawfik Wassef',
  'Marko Tawfik Wassef': 'Marko Tawfik Wassef',
  'Youssef Shohdy Ali': 'Youssef Shohdy Ali',
  'Mohammed Ammar': 'Mohammed Mohammed Ammar',
  'Ammar': 'Mohammed Mohammed Ammar',
  'Mohammed Mohammed Ammar': 'Mohammed Mohammed Ammar',
  'Amr Ashraf': 'Amr Ashraf Anwar Fahmy',
  'Amr Ashraf Anwar Fahmy': 'Amr Ashraf Anwar Fahmy',
  'Farah Sobhy': 'Farah Sobhy Abdellah',
  'Farah Sobhy Abdellah': 'Farah Sobhy Abdellah',
  'Omar': 'Omar Magdy Youssef',
  'Omar Magdy': 'Omar Magdy Youssef',
  'Omar Magdy Youssef': 'Omar Magdy Youssef',
  'Alaa Ahmed': 'Alaa Ahmed Abdeltawab',
  'Alaa Ahmed Abdeltawab': 'Alaa Ahmed Abdeltawab',
  'Mariam Mohammed': 'Mariam Mohammed Emam',
  'Mariam Mohammed Emam': 'Mariam Mohammed Emam',
  'Yehia': 'Mohammed Yehia Zakaria',
  'Mohammed Yehia': 'Mohammed Yehia Zakaria',
  'Mohammed Yehia Zakaria': 'Mohammed Yehia Zakaria',
};

const SOURCING_ROLES = new Set<string>([
  'sourcing_leadership',
  'sourcing_data_entry',
  'sourcing_qc',
  'stop_sell_duty',
]);

export function normalizeSourcingMemberId(id: string | undefined): string {
  if (!id) return '';
  return LEGACY_SOURCING_MEMBER_ID_MAP[id] || id;
}

export function normalizeLegacySourcingName(name: string | undefined): string {
  if (!name) return '';
  const trimmed = name.trim();
  // Also handle formatted sender strings like "Farah Sobhy (Quality Control Specialist)"
  const parenIdx = trimmed.indexOf(' (');
  if (parenIdx > 0) {
    const base = trimmed.slice(0, parenIdx).trim();
    const mapped = LEGACY_SOURCING_NAME_MAP[base];
    if (mapped) {
      return `${mapped}${trimmed.slice(parenIdx)}`;
    }
  }
  return LEGACY_SOURCING_NAME_MAP[trimmed] || name;
}

/**
 * Reconciles persisted TeamMember records (from localStorage or Local Vault)
 * with the authoritative SEED_TEAM_MEMBERS Sourcing roster.
 * - Non-sourcing members (Head of Contracting, Market Managers) are preserved cleanly.
 * - Sourcing members are updated to the latest official names, roles, titles, and emails
 *   while preserving runtime user state (custom passwords, leave balances, duty shifts, IPs).
 * - Legacy qc-8 (Marko Tawfiq) is migrated to de-10 (Marko Tawfik Wassef, Data Entry).
 * - New members (e.g. de-11 Youssef Shohdy Ali) are added automatically.
 */
export function reconcileTeamMembersWithSeed(
  persistedMembers: TeamMember[],
  seedMembers: TeamMember[]
): TeamMember[] {
  if (!Array.isArray(persistedMembers) || persistedMembers.length === 0) {
    return seedMembers;
  }

  const byId = new Map<string, TeamMember>();
  for (const m of persistedMembers) {
    if (!m || !m.id) continue;
    const mappedId = normalizeSourcingMemberId(m.id);
    if (!byId.has(mappedId) || m.id === mappedId) {
      byId.set(mappedId, m);
    }
  }

  const reconciledSeed = seedMembers.map((seed) => {
    const existing = byId.get(seed.id);
    if (!existing) {
      return seed;
    }

    if (SOURCING_ROLES.has(seed.role)) {
      return {
        ...existing,
        id: seed.id,
        name: seed.name,
        email: seed.email,
        role: seed.role,
        title: seed.title,
        monthlyTarget: existing.monthlyTarget ?? seed.monthlyTarget,
        staffColorHex: seed.staffColorHex ?? existing.staffColorHex,
        avatar: seed.avatar || existing.avatar,
      };
    }

    return {
      ...seed,
      ...existing,
      id: seed.id,
    };
  });

  const seedIdSet = new Set(seedMembers.map((m) => m.id));
  const extraNonSourcing = persistedMembers.filter(
    (m) => m && m.id && !seedIdSet.has(normalizeSourcingMemberId(m.id)) && !SOURCING_ROLES.has(m.role)
  );

  return [...reconciledSeed, ...extraNonSourcing];
}

export function reconcileCurrentUserWithRoster(
  user: TeamMember | null | undefined,
  reconciledRoster: TeamMember[]
): TeamMember {
  if (!user) return reconciledRoster[0];
  const targetId = normalizeSourcingMemberId(user.id);
  const byId = reconciledRoster.find((m) => m.id === targetId);
  if (byId) return byId;

  const normalizedName = normalizeLegacySourcingName(user.name);
  const byName = reconciledRoster.find((m) => m.name === normalizedName);
  if (byName) return byName;

  return reconciledRoster[0];
}

export function reconcileContractsSourcingNames(
  contracts: ContractPromotionItem[]
): ContractPromotionItem[] {
  return contracts.map((c) => ({
    ...c,
    assignedSourcingAgent: c.assignedSourcingAgent
      ? normalizeLegacySourcingName(c.assignedSourcingAgent)
      : c.assignedSourcingAgent,
    sourcingDataEntryAgent: c.sourcingDataEntryAgent
      ? normalizeLegacySourcingName(c.sourcingDataEntryAgent)
      : c.sourcingDataEntryAgent,
    sourcingQcAgent: c.sourcingQcAgent
      ? normalizeLegacySourcingName(c.sourcingQcAgent)
      : c.sourcingQcAgent,
    assignedBy: c.assignedBy ? normalizeLegacySourcingName(c.assignedBy) : c.assignedBy,
    assignedToSourcingBy: c.assignedToSourcingBy
      ? normalizeLegacySourcingName(c.assignedToSourcingBy)
      : c.assignedToSourcingBy,
    assignedToQcBy: c.assignedToQcBy
      ? normalizeLegacySourcingName(c.assignedToQcBy)
      : c.assignedToQcBy,
    difficultyAssignedBy: c.difficultyAssignedBy
      ? normalizeLegacySourcingName(c.difficultyAssignedBy)
      : c.difficultyAssignedBy,
    qcDifficultyAdjustedBy: c.qcDifficultyAdjustedBy
      ? normalizeLegacySourcingName(c.qcDifficultyAdjustedBy)
      : c.qcDifficultyAdjustedBy,
    dataEntry: c.dataEntry
      ? {
          ...c.dataEntry,
          loadedBy: c.dataEntry.loadedBy
            ? normalizeLegacySourcingName(c.dataEntry.loadedBy)
            : c.dataEntry.loadedBy,
        }
      : c.dataEntry,
    qcAudit: c.qcAudit
      ? {
          ...c.qcAudit,
          qcAgent: c.qcAudit.qcAgent
            ? normalizeLegacySourcingName(c.qcAudit.qcAgent)
            : c.qcAudit.qcAgent,
          auditedBy: c.qcAudit.auditedBy
            ? normalizeLegacySourcingName(c.qcAudit.auditedBy)
            : c.qcAudit.auditedBy,
        }
      : c.qcAudit,
    inquiries: Array.isArray(c.inquiries)
      ? c.inquiries.map((inq) => ({
          ...inq,
          sentBy: inq.sentBy ? normalizeLegacySourcingName(inq.sentBy) : inq.sentBy,
          supervisionApprovedBy: inq.supervisionApprovedBy
            ? normalizeLegacySourcingName(inq.supervisionApprovedBy)
            : inq.supervisionApprovedBy,
          reassignedToAgent: inq.reassignedToAgent
            ? normalizeLegacySourcingName(inq.reassignedToAgent)
            : inq.reassignedToAgent,
          supervisionReassignedBy: inq.supervisionReassignedBy
            ? normalizeLegacySourcingName(inq.supervisionReassignedBy)
            : inq.supervisionReassignedBy,
        }))
      : c.inquiries,
  }));
}

export function reconcilePenaltiesSourcingNames(penalties: StaffPenalty[]): StaffPenalty[] {
  return penalties.map((p) => {
    const staffMemberId = normalizeSourcingMemberId(p.staffMemberId);
    return {
      ...p,
      staffMemberId,
      staffMemberName: normalizeLegacySourcingName(p.staffMemberName),
      assignedBy: normalizeLegacySourcingName(p.assignedBy),
      taskRole: staffMemberId === 'de-10' ? 'data_entry' : p.taskRole,
    };
  });
}

export function reconcileShiftSwapsSourcingNames(
  swaps: ShiftSwapRequest[]
): ShiftSwapRequest[] {
  return swaps.map((s) => {
    const requesterId = normalizeSourcingMemberId(s.requesterId);
    const targetColleagueId = normalizeSourcingMemberId(s.targetColleagueId);
    return {
      ...s,
      requesterId,
      requesterName: normalizeLegacySourcingName(s.requesterName),
      requesterRole: requesterId === 'de-10' ? 'sourcing_data_entry' : s.requesterRole,
      targetColleagueId,
      targetColleagueName: normalizeLegacySourcingName(s.targetColleagueName),
      targetColleagueRole:
        targetColleagueId === 'de-10' ? 'sourcing_data_entry' : s.targetColleagueRole,
      supervisorActionBy: s.supervisorActionBy
        ? normalizeLegacySourcingName(s.supervisorActionBy)
        : s.supervisorActionBy,
    };
  });
}

export function reconcileLeaveRequestsSourcingNames(
  leaves: LeaveRequest[]
): LeaveRequest[] {
  return leaves.map((l) => {
    const staffId = normalizeSourcingMemberId(l.staffId);
    return {
      ...l,
      staffId,
      staffName: normalizeLegacySourcingName(l.staffName),
      staffRole: staffId === 'de-10' ? 'sourcing_data_entry' : l.staffRole,
      reviewedBy: l.reviewedBy ? normalizeLegacySourcingName(l.reviewedBy) : l.reviewedBy,
    };
  });
}

export function reconcileAttendanceSourcingNames(
  records: AttendanceRecord[]
): AttendanceRecord[] {
  return records.map((r) => {
    const memberId = normalizeSourcingMemberId(r.memberId);
    return {
      ...r,
      memberId,
      memberName: normalizeLegacySourcingName(r.memberName),
      role: memberId === 'de-10' ? 'sourcing_data_entry' : r.role,
    };
  });
}

export function reconcileQcAlarmsSourcingNames(alarms: QCDistakeAlarm[]): QCDistakeAlarm[] {
  return alarms.map((a) => ({
    ...a,
    flaggedByQcName: normalizeLegacySourcingName(a.flaggedByQcName),
    dataEntryAgentName: normalizeLegacySourcingName(a.dataEntryAgentName),
    reviewedBy: a.reviewedBy ? normalizeLegacySourcingName(a.reviewedBy) : a.reviewedBy,
  }));
}

export function reconcileStaffShiftsSourcingNames(
  shifts: StaffShiftSchedule[],
  seedShifts: StaffShiftSchedule[] = []
): StaffShiftSchedule[] {
  const normalized = shifts.map((s) => {
    const memberId = normalizeSourcingMemberId(s.memberId);
    return {
      ...s,
      memberId,
      memberName: normalizeLegacySourcingName(s.memberName),
      role: memberId === 'de-10' ? 'sourcing_data_entry' : s.role,
    };
  });

  if (seedShifts.length === 0) return normalized;
  const existingIds = new Set(normalized.map((s) => s.memberId));
  const missingSeeds = seedShifts.filter((s) => !existingIds.has(s.memberId));
  return [...normalized, ...missingSeeds];
}

export function reconcileRosterSourcingNames(roster: StopSellRoster): StopSellRoster {
  return {
    ...roster,
    currentOnDutyAgentId: normalizeSourcingMemberId(roster.currentOnDutyAgentId),
    backupAgentId: roster.backupAgentId
      ? normalizeSourcingMemberId(roster.backupAgentId)
      : roster.backupAgentId,
    hourlyAssignments: Array.isArray(roster.hourlyAssignments)
      ? roster.hourlyAssignments.map((slot) => {
          const agentId = normalizeSourcingMemberId(slot.agentId);
          return {
            ...slot,
            agentId,
            agentName: normalizeLegacySourcingName(slot.agentName),
            agentRole: agentId === 'de-10' ? 'sourcing_data_entry' : slot.agentRole,
            assignedBy: slot.assignedBy
              ? normalizeLegacySourcingName(slot.assignedBy)
              : slot.assignedBy,
          };
        })
      : roster.hourlyAssignments,
  };
}
