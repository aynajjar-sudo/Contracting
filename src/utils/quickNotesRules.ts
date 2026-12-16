import type {
  QuickNoteCategory,
  QuickNoteItem,
  TeamMember,
  TeamRole,
} from '../types/crm.ts';

/**
 * Only the Head of Contracting may view "All Staff Notes" and inspect other colleagues' notebooks.
 */
export function canViewAllStaffNotes(role?: TeamRole): boolean {
  return role === 'head_of_contracting';
}

/**
 * Determine if an author can assign/dedicate a Quick Note / Team Handover to a specific target.
 * Rule for Market Managers (role === 'contracting'):
 *  - May assign to themselves, 'all' (Team Handover), another Market Manager ('contracting'),
 *    or Sourcing Leadership ('sourcing_leadership').
 *  - May NOT assign to individual sourcing specialists ('sourcing_data_entry' or 'sourcing_qc').
 */
export function canAssignQuickNoteToTarget(
  authorRole: TeamRole | undefined,
  authorId: string | undefined,
  targetStaffId: string,
  targetMemberRole?: TeamRole
): boolean {
  if (!targetStaffId) return false;
  if (targetStaffId === 'all' || targetStaffId === authorId) return true;

  if (authorRole === 'contracting') {
    return (
      targetMemberRole === 'contracting' ||
      targetMemberRole === 'sourcing_leadership'
    );
  }

  return true;
}

/**
 * Filter candidate assignees for the Quick Notes composer dropdown.
 */
export function getAssignableQuickNoteTargets(
  author: TeamMember | undefined,
  teamMembers: TeamMember[]
): {
  marketManagers: TeamMember[];
  sourcingLeadership: TeamMember[];
  sourcingSpecialists: TeamMember[];
} {
  const marketManagers = teamMembers.filter((m) => m.role === 'contracting');
  const sourcingLeadership = teamMembers.filter((m) => m.role === 'sourcing_leadership');
  const sourcingSpecialists =
    author?.role === 'contracting'
      ? []
      : teamMembers.filter(
          (m) => m.role === 'sourcing_data_entry' || m.role === 'sourcing_qc'
        );

  return {
    marketManagers,
    sourcingLeadership,
    sourcingSpecialists,
  };
}

export function isOwnQuickNote(note: QuickNoteItem, currentUser?: TeamMember): boolean {
  if (!currentUser) return false;
  return Boolean(
    (note.assignedStaffId && note.assignedStaffId === currentUser.id) ||
      (note.assignedStaffName && note.assignedStaffName === currentUser.name) ||
      (note.authorId && note.authorId === currentUser.id) ||
      note.authorName === currentUser.name
  );
}

export function isTeamHandoverNoteVisibleToUser(
  note: QuickNoteItem,
  currentUser?: TeamMember
): boolean {
  if (!currentUser) return false;

  const isDirectColleagueHandover = Boolean(
    note.assignedStaffId &&
      note.assignedStaffId !== 'all' &&
      note.assignedStaffId !== note.authorId &&
      !note.isPrivateToStaff
  );

  if (canViewAllStaffNotes(currentUser.role)) {
    return (
      note.assignedStaffId === 'all' ||
      isDirectColleagueHandover ||
      (!(note.isPrivateToStaff && note.assignedStaffId !== 'all') &&
        (note.category === 'shift_handover' || note.category === 'qc_notice'))
    );
  }

  if (note.assignedStaffId === 'all') {
    return true;
  }

  if (isDirectColleagueHandover) {
    return isOwnQuickNote(note, currentUser);
  }

  const isHandoverCategory = note.category === 'shift_handover' || note.category === 'qc_notice';
  if (!isHandoverCategory) {
    return false;
  }

  // Private or 1-to-1 handover notes are hidden unless authored by or assigned to currentUser
  if (note.isPrivateToStaff || (note.assignedStaffId && note.assignedStaffId !== 'all')) {
    return isOwnQuickNote(note, currentUser);
  }

  return true;
}

export interface QuickNoteFilterParams {
  staffScope: string;
  filterStatus: 'all' | 'active' | 'completed';
  filterCategory: QuickNoteCategory | 'all';
  searchQuery: string;
}

export function filterVisibleQuickNotes(
  notes: QuickNoteItem[],
  currentUser: TeamMember | undefined,
  params: QuickNoteFilterParams
): QuickNoteItem[] {
  const canSeeAll = canViewAllStaffNotes(currentUser?.role);
  const effectiveScope =
    !canSeeAll && params.staffScope !== 'my_notes' && params.staffScope !== 'team_broadcasts'
      ? 'my_notes'
      : params.staffScope;

  const q = params.searchQuery.toLowerCase().trim();

  return notes
    .filter((n) => {
      if (effectiveScope === 'my_notes') {
        if (!isOwnQuickNote(n, currentUser)) return false;
      } else if (effectiveScope === 'team_broadcasts') {
        if (!isTeamHandoverNoteVisibleToUser(n, currentUser)) return false;
      } else if (canSeeAll && effectiveScope !== 'all') {
        const matchesStaff =
          n.assignedStaffId === effectiveScope ||
          n.authorId === effectiveScope ||
          n.assignedStaffName === effectiveScope;
        if (!matchesStaff) return false;
      } else if (!canSeeAll) {
        return false;
      }

      if (params.filterStatus === 'active' && n.isCompleted) return false;
      if (params.filterStatus === 'completed' && !n.isCompleted) return false;
      if (params.filterCategory !== 'all' && n.category !== params.filterCategory) return false;

      if (q) {
        const matchTitle = n.title.toLowerCase().includes(q);
        const matchContent = n.content.toLowerCase().includes(q);
        const matchAuthor = n.authorName.toLowerCase().includes(q);
        const matchAssigned = n.assignedStaffName?.toLowerCase().includes(q);
        const matchHotel = n.hotelName?.toLowerCase().includes(q);
        if (!matchTitle && !matchContent && !matchAuthor && !matchHotel && !matchAssigned) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      if (!a.isCompleted && b.isCompleted) return -1;
      if (a.isCompleted && !b.isCompleted) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
}

export function canAcknowledgeQuickNote(
  note: QuickNoteItem,
  currentUser?: TeamMember
): boolean {
  if (!currentUser) return false;
  if (note.authorId === currentUser.id || note.authorName === currentUser.name) {
    return false;
  }
  const isDirectedToUser =
    note.assignedStaffId === currentUser.id ||
    note.assignedStaffName === currentUser.name ||
    note.assignedStaffId === 'all';
  return isDirectedToUser;
}
