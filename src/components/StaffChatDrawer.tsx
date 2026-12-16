import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building,
  Building2,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock,
  Copy,
  Globe2,
  Hash,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Radio,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  User,
  Users,
  Users2,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { useStaffChat } from '../context/StaffChatContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import type { StaffChatMessageKind, StaffChatPriority } from '../types/chat.ts';
import type {
  QuickNoteCategory,
  QuickNoteItem,
  QuickNotePriority,
} from '../types/crm.ts';
import {
  canUserAccessRoom,
  canUserAcknowledgeMessage,
  countUnreadForRoom,
  filterMessagesForRoom,
  getAccessibleChannelsForUser,
  getDirectRoomId,
  getRoomDisplayInfo,
  isLeadershipOrMMNoteSender,
  parseDirectRoomParticipants,
} from '../utils/staffChat.ts';
import {
  canAcknowledgeQuickNote,
  canAssignQuickNoteToTarget,
  canViewAllStaffNotes,
  filterVisibleQuickNotes,
  getAssignableQuickNoteTargets,
  isOwnQuickNote,
} from '../utils/quickNotesRules.ts';
import { canSourcingStaffViewContract } from '../utils/sourcingAccess.ts';

const QUICK_NOTES_STORAGE_KEY = 'now_crm_quick_notes_v3_staff_custom';

const INITIAL_SEED_NOTES: QuickNoteItem[] = [
  {
    id: 'note-seed-1',
    title: 'Shift Handover: Morning to Evening Sourcing Desk',
    content:
      'All high-priority Saudi Arabia promotions loaded into back-office. 3 pending contracts from Toqa Mohamed awaiting MM checklist resolution.',
    category: 'shift_handover',
    priority: 'urgent',
    authorName: 'Youssef Ahmed',
    authorRole: 'Sourcing Assistant Manager',
    authorId: 'lead-1',
    assignedStaffId: 'lead-2',
    assignedStaffName: 'Karim Khamis',
    isPrivateToStaff: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    isCompleted: false,
    isPinned: true,
    acknowledgedBy: [],
  },
  {
    id: 'note-seed-2',
    title: 'Check Missing Child Age Bracket - Address Beach Resort',
    content:
      'Contract clause 4.2 has missing infant vs child age definitions (0-5.99 vs 6-11.99). QC flagged for MM Toqa Mohamed before live release.',
    category: 'qc_notice',
    priority: 'high',
    authorName: 'Karim Khamis',
    authorRole: 'Sourcing Supervisor',
    authorId: 'lead-2',
    assignedStaffId: 'mm-5',
    assignedStaffName: 'Toqa Mohamed',
    isPrivateToStaff: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    isCompleted: false,
    isPinned: true,
    hotelName: 'Address Beach Resort',
    acknowledgedBy: [],
  },
  {
    id: 'note-seed-3',
    title: 'Verify Eid Allotment Commitment - Rixos Bab Al Bahr',
    content:
      'Hotel agreed to provide 15 rooms guaranteed allotment during Eid peak window. Need back-office inventory pool confirmation.',
    category: 'contract_issue',
    priority: 'medium',
    authorName: 'Amir Essam',
    authorRole: 'Market Manager',
    authorId: 'mm-2',
    assignedStaffId: 'mm-2',
    assignedStaffName: 'Amir Essam',
    isPrivateToStaff: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    isCompleted: false,
    hotelName: 'Rixos Bab Al Bahr',
    acknowledgedBy: [],
  },
  {
    id: 'note-seed-4',
    title: 'Caucasus & Turkey Winter Portfolio Expansion',
    content:
      'Follow up with 4 resorts in Turkey and Uzbekistan for early bird winter packages. Check back-office code readiness.',
    category: 'reminder',
    priority: 'high',
    authorName: 'Khaled Farouk',
    authorRole: 'Market Manager',
    authorId: 'mm-1',
    assignedStaffId: 'mm-1',
    assignedStaffName: 'Khaled Farouk',
    isPrivateToStaff: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 500).toISOString(),
    isCompleted: false,
    acknowledgedBy: [],
  },
  {
    id: 'note-seed-5',
    title: 'Data Entry Batch Verification: Egypt & Gulf Hotels',
    content:
      'Ensure all tax inclusive rates (VAT 14% + municipality) are configured properly on level 1 loading before handing over to QC.',
    category: 'reminder',
    priority: 'medium',
    authorName: 'Omnia Ibrahim Saad',
    authorRole: 'Sourcing Data Entry Specialist',
    authorId: 'de-7',
    assignedStaffId: 'de-7',
    assignedStaffName: 'Omnia Ibrahim Saad',
    isPrivateToStaff: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 600).toISOString(),
    isCompleted: false,
    acknowledgedBy: [],
  },
  {
    id: 'note-seed-6',
    title: 'Executive Sourcing Weekly Shift Review',
    content:
      'Review the weekly roster shifts (08:30-17:30 and 13:00-22:00) with Youssef Ahmed and Karim Khamis for next week balance.',
    category: 'reminder',
    priority: 'low',
    authorName: 'Amer Alnajjar',
    authorRole: 'Head of Contracting',
    authorId: 'hoc-1',
    assignedStaffId: 'hoc-1',
    assignedStaffName: 'Amer Alnajjar',
    isPrivateToStaff: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 800).toISOString(),
    isCompleted: true,
    acknowledgedBy: [],
  },
];

const CATEGORY_CONFIG: Record<
  QuickNoteCategory,
  { label: string; badgeBg: string; badgeText: string; borderColor: string; icon: string }
> = {
  reminder: {
    label: 'Reminder',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/60',
    badgeText: 'text-blue-700 dark:text-blue-300',
    borderColor: 'border-blue-200 dark:border-blue-800',
    icon: '🔔',
  },
  contract_issue: {
    label: 'Contract Issue',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/60',
    badgeText: 'text-amber-800 dark:text-amber-300',
    borderColor: 'border-amber-200 dark:border-amber-800',
    icon: '📝',
  },
  shift_handover: {
    label: 'Shift Handover',
    badgeBg: 'bg-purple-50 dark:bg-purple-950/60',
    badgeText: 'text-purple-700 dark:text-purple-300',
    borderColor: 'border-purple-200 dark:border-purple-800',
    icon: '🔄',
  },
  booking_problem: {
    label: 'Booking Problem',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/60',
    badgeText: 'text-rose-700 dark:text-rose-300',
    borderColor: 'border-rose-200 dark:border-rose-800',
    icon: '⚠️',
  },
  qc_notice: {
    label: 'QC Notice',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    badgeText: 'text-indigo-700 dark:text-indigo-300',
    borderColor: 'border-indigo-200 dark:border-indigo-800',
    icon: '🔍',
  },
  general: {
    label: 'General',
    badgeBg: 'bg-neutral-100 dark:bg-neutral-800',
    badgeText: 'text-neutral-700 dark:text-neutral-300',
    borderColor: 'border-neutral-300 dark:border-neutral-700',
    icon: '📌',
  },
};

const PRIORITY_CONFIG: Record<QuickNotePriority, { label: string; badge: string }> = {
  low: {
    label: 'Low',
    badge: 'bg-neutral-100 text-neutral-700 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700',
  },
  medium: {
    label: 'Medium',
    badge: 'bg-[#c59b27]/15 text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/35 dark:border-[#c59b27]/30',
  },
  high: {
    label: 'High',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  urgent: {
    label: 'Urgent',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 font-bold',
  },
};

function formatRoleLabel(role: string): string {
  switch (role) {
    case 'head_of_contracting':
      return 'Head of Contracting';
    case 'sourcing_leadership':
      return 'Sourcing Supervision';
    case 'contracting':
      return 'Market Manager';
    case 'sourcing_data_entry':
      return 'Data Entry (L1)';
    case 'sourcing_qc':
      return 'Quality Control (L2)';
    default:
      return role.replace(/_/g, ' ');
  }
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatTimeAgo(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export const StaffChatDrawer: React.FC = () => {
  const { currentUser, teamMembers, contracts, setSelectedContractId } = useCRM();
  const {
    messages,
    onlineStaff,
    connectionStatus,
    error,
    clearError,
    isChatOpen,
    setIsChatOpen,
    drawerView,
    setDrawerView,
    setQuickNotesActiveCount,
    activeRoomId,
    setActiveRoomId,
    lastReadByRoom,
    markRoomRead,
    totalUnreadCount,
    sendMessage,
    acknowledgeMessage,
  } = useStaffChat();

  // --- CHAT & INSTRUCTIONS STATE ---
  const [directorySearch, setDirectorySearch] = useState('');
  const [kindFilter, setKindFilter] = useState<StaffChatMessageKind | 'all'>('all');
  const [composerKind, setComposerKind] = useState<StaffChatMessageKind>('chat');
  const [composerPriority, setComposerPriority] = useState<StaffChatPriority>('standard');
  const [composerContractId, setComposerContractId] = useState<string>('');
  const [concernedStaffId, setConcernedStaffId] = useState<string>('');
  const [draftText, setDraftText] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const hasHydratedQuickNotesRef = useRef<boolean>(false);
  const quickNotesSaveTimerRef = useRef<number | null>(null);

  // --- QUICK NOTES STATE (Unified inside drawer & persisted in localStorage) ---
  const [notes, setNotes] = useState<QuickNoteItem[]>(() => {
    try {
      const saved = localStorage.getItem(QUICK_NOTES_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (err) {
      console.warn('Failed to parse saved quick notes:', err);
    }
    return INITIAL_SEED_NOTES;
  });

  const [staffScope, setStaffScope] = useState<string>('my_notes');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<QuickNoteCategory>('reminder');
  const [newPriority, setNewPriority] = useState<QuickNotePriority>('medium');
  const [newHotelName, setNewHotelName] = useState('');
  const [newIsPinned, setNewIsPinned] = useState(false);
  const [newAssignedStaffId, setNewAssignedStaffId] = useState<string>(currentUser?.id || '');
  const [newIsPrivate, setNewIsPrivate] = useState<boolean>(true);
  const [noteFormError, setNoteFormError] = useState<string | null>(null);

  const [noteSearchQuery, setNoteSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<QuickNoteCategory | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'completed'>('active');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  const canSeeAllStaffNotes = canViewAllStaffNotes(currentUser?.role);
  const assignableTargets = useMemo(
    () => getAssignableQuickNoteTargets(currentUser, teamMembers),
    [currentUser, teamMembers]
  );

  // Sync quick notes defaults & scope on user switch
  useEffect(() => {
    if (currentUser) {
      setNewAssignedStaffId(currentUser.id);
      setNoteFormError(null);
      setConcernedStaffId('');
      if (!canViewAllStaffNotes(currentUser.role)) {
        setStaffScope((prev) =>
          prev === 'my_notes' || prev === 'team_broadcasts' ? prev : 'my_notes'
        );
      }
    }
  }, [currentUser]);

  // Listen for automated contract status alerts targeting Quick Notes
  useEffect(() => {
    const handleContractStatusAlert = (e: Event) => {
      const customEvent = e as CustomEvent<QuickNoteItem>;
      if (customEvent.detail) {
        setNotes((prev) => [
          customEvent.detail,
          ...prev.filter((n) => n.id !== customEvent.detail.id),
        ]);
      } else {
        try {
          const saved = localStorage.getItem(QUICK_NOTES_STORAGE_KEY);
          if (saved) {
            setNotes(JSON.parse(saved));
          }
        } catch (err) {
          console.warn('Failed to reload quick notes on alert:', err);
        }
      }
    };

    window.addEventListener('now_contract_status_alert', handleContractStatusAlert);
    return () => {
      window.removeEventListener('now_contract_status_alert', handleContractStatusAlert);
    };
  }, []);

  // Hydrate Quick Notes from Server Local Vault on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/local-vault/quick-notes')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exists?: boolean; notes?: QuickNoteItem[] } | null) => {
        if (cancelled) return;
        if (data?.exists && Array.isArray(data.notes) && data.notes.length > 0) {
          setNotes(data.notes);
          try {
            localStorage.setItem(QUICK_NOTES_STORAGE_KEY, JSON.stringify(data.notes));
          } catch {
            // ignore quota limits
          }
        }
      })
      .catch(() => {
        // fallback to localStorage cache
      })
      .finally(() => {
        if (!cancelled) {
          hasHydratedQuickNotesRef.current = true;
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist notes to localStorage & Server Local Vault automatically
  useEffect(() => {
    try {
      localStorage.setItem(QUICK_NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch (err) {
      console.warn('Failed to save quick notes to localStorage:', err);
    }

    if (!hasHydratedQuickNotesRef.current) return;

    if (quickNotesSaveTimerRef.current) {
      window.clearTimeout(quickNotesSaveTimerRef.current);
    }
    quickNotesSaveTimerRef.current = window.setTimeout(() => {
      void fetch('/api/local-vault/quick-notes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      }).catch(() => {
        // silent fallback if offline
      });
    }, 450);

    return () => {
      if (quickNotesSaveTimerRef.current) {
        window.clearTimeout(quickNotesSaveTimerRef.current);
      }
    };
  }, [notes]);

  const myActiveCount = useMemo(() => {
    return notes.filter((n) => !n.isCompleted && isOwnQuickNote(n, currentUser)).length;
  }, [notes, currentUser]);

  useEffect(() => {
    setQuickNotesActiveCount(myActiveCount);
  }, [myActiveCount, setQuickNotesActiveCount]);

  const filteredNotes = useMemo(() => {
    return filterVisibleQuickNotes(notes, currentUser, {
      staffScope,
      filterStatus,
      filterCategory,
      searchQuery: noteSearchQuery,
    });
  }, [notes, noteSearchQuery, filterCategory, filterStatus, staffScope, currentUser]);

  const activeNotesCount = useMemo(
    () => filteredNotes.filter((n) => !n.isCompleted).length,
    [filteredNotes]
  );

  // --- CHAT COMPUTED VALUES ---
  const onlineStaffIdSet = useMemo(
    () => new Set(onlineStaff.map((u) => u.staffId)),
    [onlineStaff]
  );

  const selectableContracts = useMemo(
    () => contracts.filter((c) => canSourcingStaffViewContract(c, currentUser)).slice(0, 60),
    [contracts, currentUser]
  );

  // ONLY the 3 private role-based groups accessible to currentUser
  const accessibleChannels = useMemo(
    () => getAccessibleChannelsForUser(currentUser),
    [currentUser]
  );

  const filteredChannels = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return accessibleChannels;
    return accessibleChannels.filter(
      (ch) => ch.name.toLowerCase().includes(q) || ch.description.toLowerCase().includes(q)
    );
  }, [accessibleChannels, directorySearch]);

  const sortedColleagues = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return teamMembers
      .filter((m) => m.id !== currentUser.id)
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.title.toLowerCase().includes(q) ||
          formatRoleLabel(m.role).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aOnline = onlineStaffIdSet.has(a.id) ? 1 : 0;
        const bOnline = onlineStaffIdSet.has(b.id) ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        return a.name.localeCompare(b.name);
      });
  }, [teamMembers, currentUser.id, directorySearch, onlineStaffIdSet]);

  const roomInfo = useMemo(
    () => getRoomDisplayInfo(activeRoomId, currentUser.id, teamMembers),
    [activeRoomId, currentUser.id, teamMembers]
  );

  const canAccessActiveRoom = canUserAccessRoom(activeRoomId, currentUser.id, currentUser.role);

  // Strictly only show authorized messages for the active room
  const roomMessages = useMemo(() => {
    if (!canAccessActiveRoom) return [];
    return filterMessagesForRoom(messages, activeRoomId, kindFilter);
  }, [messages, activeRoomId, kindFilter, canAccessActiveRoom]);

  // Candidate staff members inside active room for "Concerned Staff Member" acknowledgment targeting
  const ackTargetCandidates = useMemo(() => {
    if (!canAccessActiveRoom) return [];
    const dmParticipants = parseDirectRoomParticipants(activeRoomId);
    if (dmParticipants) {
      const peerId = dmParticipants[0] === currentUser.id ? dmParticipants[1] : dmParticipants[0];
      return teamMembers.filter((m) => m.id === peerId);
    }
    const ch = accessibleChannels.find((c) => c.id === activeRoomId);
    if (!ch) return [];
    return teamMembers.filter(
      (m) => m.id !== currentUser.id && ch.allowedRoles.includes(m.role)
    );
  }, [canAccessActiveRoom, activeRoomId, currentUser.id, teamMembers, accessibleChannels]);

  useEffect(() => {
    if (isChatOpen && drawerView === 'chat') {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isChatOpen, drawerView, activeRoomId, roomMessages.length]);

  const handleSelectRoom = (roomId: string) => {
    if (!canUserAccessRoom(roomId, currentUser.id, currentUser.role)) return;
    setActiveRoomId(roomId);
    markRoomRead(roomId);
    setSendError(null);
    setConcernedStaffId('');
    clearError();
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draftText.trim() || isSending) return;

    setIsSending(true);
    setSendError(null);
    const linkedContract = selectableContracts.find((c) => c.id === composerContractId);

    const canTargetStaff =
      composerKind !== 'chat' && isLeadershipOrMMNoteSender(currentUser.role);
    const dmPeer = roomInfo.isDirect ? roomInfo.peerMember : undefined;
    const resolvedConcernedMember = canTargetStaff
      ? (concernedStaffId
          ? teamMembers.find((m) => m.id === concernedStaffId)
          : dmPeer)
      : undefined;

    const res = await sendMessage({
      roomId: activeRoomId,
      kind: composerKind,
      priority: composerKind === 'chat' ? 'standard' : composerPriority,
      content: draftText,
      contractId: linkedContract?.id,
      hotelName: linkedContract?.hotelName,
      concernedStaffId: resolvedConcernedMember?.id,
      concernedStaffName: resolvedConcernedMember?.name,
    });

    setIsSending(false);
    if (!res.success) {
      setSendError(res.error || 'Could not deliver message.');
      return;
    }

    setDraftText('');
    setComposerContractId('');
    setConcernedStaffId('');
    setComposerPriority('standard');
  };

  // --- QUICK NOTES HANDLERS ---
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const targetId = newAssignedStaffId || currentUser.id;
    const assignedMember = teamMembers.find((m) => m.id === targetId);
    if (
      !canAssignQuickNoteToTarget(
        currentUser?.role,
        currentUser?.id,
        targetId,
        assignedMember?.role
      )
    ) {
      setNoteFormError(
        'Market Managers can assign handover notes only to another Market Manager, Sourcing Leadership, or Team Handover — not individual sourcing specialists.'
      );
      return;
    }
    setNoteFormError(null);

    const newNote: QuickNoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newTitle.trim(),
      content: newContent.trim(),
      category: newCategory,
      priority: newPriority,
      authorName: currentUser.name,
      authorRole: currentUser.title,
      authorId: currentUser.id,
      assignedStaffId: targetId,
      assignedStaffName: assignedMember
        ? assignedMember.name
        : targetId === 'all'
        ? 'All Team'
        : currentUser.name,
      isPrivateToStaff: targetId !== currentUser.id ? false : newIsPrivate,
      createdAt: new Date().toISOString(),
      isCompleted: false,
      isPinned: newIsPinned,
      hotelName: newHotelName.trim() || undefined,
      acknowledgedBy: [],
    };

    setNotes((prev) => [newNote, ...prev]);
    setNewTitle('');
    setNewContent('');
    setNewCategory('reminder');
    setNewPriority('medium');
    setNewHotelName('');
    setNewIsPinned(false);
    setShowAddForm(false);
  };

  const handleToggleComplete = (id: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, isCompleted: !n.isCompleted, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const handleTogglePin = (id: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, isPinned: !n.isPinned, updatedAt: new Date().toISOString() } : n
      )
    );
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleAcknowledgeQuickNote = (noteId: string) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) return n;
        const existing = n.acknowledgedBy || [];
        if (existing.some((a) => a.staffId === currentUser.id)) return n;
        return {
          ...n,
          acknowledgedBy: [
            ...existing,
            {
              staffId: currentUser.id,
              staffName: currentUser.name,
              acknowledgedAt: new Date().toISOString(),
            },
          ],
        };
      })
    );
  };

  const handleCopyNote = (note: QuickNoteItem) => {
    const text = `[${note.category.toUpperCase()} - ${note.priority.toUpperCase()}]\n${note.title}\n${note.content || ''}${
      note.hotelName ? `\nHotel: ${note.hotelName}` : ''
    }\nStaff: ${note.assignedStaffName || note.authorName}\nBy: ${note.authorName}`;
    navigator.clipboard?.writeText(text);
    setCopiedNoteId(note.id);
    setTimeout(() => setCopiedNoteId(null), 1500);
  };

  if (!isChatOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-neutral-900/50 dark:bg-black/75 animate-in fade-in duration-150"
      onClick={() => setIsChatOpen(false)}
    >
      <div
        role="dialog"
        aria-label="Chat, Instructions and Quick Notes"
        className="w-full sm:w-[900px] max-w-[96vw] h-full bg-white dark:bg-[#0c0c0e] text-neutral-900 dark:text-white border-l border-[#c59b27]/50 dark:border-[#c59b27]/40 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Unified Drawer Header */}
        <div className="px-4 py-3 bg-neutral-50 dark:bg-black border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#c59b27]/15 dark:bg-[#c59b27]/20 border border-[#c59b27]/50 text-[#8c6910] dark:text-[#dfb746] flex items-center justify-center shrink-0">
              {drawerView === 'notes' ? (
                <StickyNote className="w-5 h-5" />
              ) : (
                <MessageSquare className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-black text-neutral-900 dark:text-white tracking-tight">
                  Chat, Instructions &amp; Quick Notes
                </h2>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60'
                      : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/60'
                  }`}
                >
                  <Radio
                    className={`w-2.5 h-2.5 ${
                      connectionStatus === 'connected'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'animate-pulse text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <span>
                    {connectionStatus === 'connected'
                      ? 'Live Sync'
                      : connectionStatus === 'reconnecting'
                      ? 'Reconnecting...'
                      : 'Connecting...'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300">
                  <Users className="w-3 h-3 text-[#8c6910] dark:text-[#dfb746]" />
                  <span>{onlineStaff.length} Online</span>
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
                Signed in as <strong className="text-[#8c6910] dark:text-[#dfb746]">{currentUser.name}</strong> (
                {formatRoleLabel(currentUser.role)})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Dynamic Single-Tape Switcher: Chat & Private Groups vs Quick Notes & Handovers */}
            <div className="inline-flex items-center bg-neutral-200/70 dark:bg-[#141418] p-1 rounded-xl border border-neutral-300 dark:border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setDrawerView('chat')}
                className={`px-3 py-1.5 rounded-lg font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  drawerView === 'chat'
                    ? 'bg-[#c59b27] text-black shadow-xs'
                    : 'text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat &amp; Groups</span>
                {totalUnreadCount > 0 && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                      drawerView === 'chat'
                        ? 'bg-black text-[#dfb746]'
                        : 'bg-[#c59b27] text-black'
                    }`}
                  >
                    {totalUnreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDrawerView('notes')}
                className={`px-3 py-1.5 rounded-lg font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  drawerView === 'notes'
                    ? 'bg-[#c59b27] text-black shadow-xs'
                    : 'text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span>Quick Notes</span>
                {myActiveCount > 0 && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                      drawerView === 'notes'
                        ? 'bg-black text-[#dfb746]'
                        : 'bg-[#c59b27]/20 text-[#8c6910] dark:bg-[#c59b27]/25 dark:text-[#dfb746]'
                    }`}
                  >
                    {myActiveCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsChatOpen(false)}
              aria-label="Close communication drawer"
              className="p-1.5 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* VIEW 1: PRIVATE ROLE GROUPS + STRICTLY PRIVATE 1-TO-1 STAFF CHAT */}
        {drawerView === 'chat' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[275px_1fr]">
            {/* Left Rail: 3 Private Groups & 1-on-1 Direct Staff */}
            <aside className="border-b md:border-b-0 md:border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101013] flex flex-col min-h-0 max-h-[240px] md:max-h-none">
              <div className="p-2.5 border-b border-neutral-200 dark:border-neutral-800/80">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    placeholder="Search private groups or staff..."
                    aria-label="Search private groups or staff"
                    className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 focus:border-[#c59b27] rounded-xl pl-8 pr-7 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none"
                  />
                  {directorySearch && (
                    <button
                      type="button"
                      onClick={() => setDirectorySearch('')}
                      className="absolute right-2 top-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                      aria-label="Clear directory search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-3">
                {/* 3 Role-Scoped Private Groups */}
                <div>
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                    <span>Private Team Groups</span>
                    <Lock className="w-3 h-3 text-[#8c6910] dark:text-[#dfb746]" />
                  </div>
                  <div className="space-y-1">
                    {filteredChannels.map((ch) => {
                      const isActive = activeRoomId === ch.id;
                      const unread = countUnreadForRoom(
                        messages,
                        ch.id,
                        currentUser.id,
                        lastReadByRoom[ch.id]
                      );
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectRoom(ch.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                            isActive
                              ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/60 dark:border-[#c59b27]/50 font-bold shadow-xs'
                              : 'text-neutral-700 hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800/70 dark:hover:text-white border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Hash
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-[#8c6910] dark:text-[#dfb746]' : 'text-neutral-400 dark:text-neutral-500'
                              }`}
                            />
                            <span className="truncate">{ch.name}</span>
                          </div>
                          {unread > 0 && (
                            <span className="text-[10px] bg-[#c59b27] text-black font-black px-1.5 py-0.2 rounded-full shrink-0">
                              {unread}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Strictly Private 1-on-1 Direct Staff Chat */}
                <div>
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                    <span>Private 1-to-1 Staff Chat</span>
                    <span className="text-[9px] text-neutral-500">{sortedColleagues.length}</span>
                  </div>
                  <div className="space-y-1">
                    {sortedColleagues.map((member) => {
                      const dmRoomId = getDirectRoomId(currentUser.id, member.id);
                      const isActive = activeRoomId === dmRoomId;
                      const isOnline = onlineStaffIdSet.has(member.id);
                      const unread = countUnreadForRoom(
                        messages,
                        dmRoomId,
                        currentUser.id,
                        lastReadByRoom[dmRoomId]
                      );
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => handleSelectRoom(dmRoomId)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                            isActive
                              ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/60 dark:border-[#c59b27]/50'
                              : 'text-neutral-700 hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800/70 dark:hover:text-white border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <StaffAvatar
                              name={member.name}
                              role={member.role}
                              staffColorHex={member.staffColorHex}
                              size="sm"
                              showOnlineDot={isOnline}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{member.name}</div>
                              <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                                {formatRoleLabel(member.role)}
                              </div>
                            </div>
                          </div>
                          {unread > 0 && (
                            <span className="text-[10px] bg-[#c59b27] text-black font-black px-1.5 py-0.2 rounded-full shrink-0">
                              {unread}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Pane: Conversation Feed & Composer */}
            <section className="flex flex-col min-h-0 bg-neutral-100/70 dark:bg-[#0b0b0d]">
              {/* Room Header + Filter Pills */}
              <div className="px-4 py-2.5 bg-white dark:bg-[#121216] border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {roomInfo.isDirect && roomInfo.peerMember ? (
                    <StaffAvatar
                      name={roomInfo.peerMember.name}
                      role={roomInfo.peerMember.role}
                      staffColorHex={roomInfo.peerMember.staffColorHex}
                      size="sm"
                      showOnlineDot={onlineStaffIdSet.has(roomInfo.peerMember.id)}
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-[#c59b27]/15 border border-[#c59b27]/40 text-[#8c6910] dark:text-[#dfb746] flex items-center justify-center shrink-0">
                      <Hash className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white truncate">
                        {roomInfo.title}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{roomInfo.isDirect ? 'Private 1-to-1' : 'Private Group'}</span>
                      </span>
                      {roomInfo.isDirect && roomInfo.peerMember && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                            onlineStaffIdSet.has(roomInfo.peerMember.id)
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700/60'
                              : 'bg-neutral-100 text-neutral-600 border border-neutral-300 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-700'
                          }`}
                        >
                          {onlineStaffIdSet.has(roomInfo.peerMember.id) ? 'Online' : 'Offline'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">{roomInfo.subtitle}</p>
                  </div>
                </div>

                {/* Filter messages by kind */}
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-black p-1 rounded-xl border border-neutral-200 dark:border-neutral-800 text-[11px]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'instruction', label: 'Instructions' },
                      { id: 'note', label: 'Notes' },
                      { id: 'chat', label: 'Chat' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKindFilter(opt.id)}
                      className={`px-2 py-0.5 rounded-lg font-bold transition cursor-pointer ${
                        kindFilter === opt.id
                          ? 'bg-[#c59b27] text-black'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {roomMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-[#8c6910] dark:text-[#dfb746]">
                      <Lock className="w-6 h-6" />
                    </div>
                    <h4 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      No {kindFilter === 'all' ? 'messages' : `${kindFilter}s`} in {roomInfo.title}{' '}
                      yet
                    </h4>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 max-w-sm">
                      {roomInfo.isDirect
                        ? `Messages between you and ${roomInfo.title} are strictly private and never visible to other colleagues.`
                        : 'Messages in this group are private to authorized group members only.'}
                    </p>
                  </div>
                ) : (
                  roomMessages.map((msg) => {
                    const isOwn = msg.senderId === currentUser.id;
                    const isInstruction = msg.kind === 'instruction';
                    const isNote = msg.kind === 'note';
                    const hasCurrentUserAcked = msg.acknowledgedBy.some(
                      (a) => a.staffId === currentUser.id
                    );
                    const userCanAck = canUserAcknowledgeMessage(msg, currentUser);

                    return (
                      <div
                        key={msg.id}
                        data-testid={`chat-message-${msg.id}`}
                        className={`flex flex-col ${
                          isInstruction || isNote
                            ? 'items-stretch'
                            : isOwn
                            ? 'items-end'
                            : 'items-start'
                        }`}
                      >
                        <div
                          className={`rounded-2xl p-3 border transition ${
                            isInstruction
                              ? msg.priority === 'urgent'
                                ? 'bg-amber-50 border-[#c59b27] shadow-md dark:bg-[#191309]'
                                : 'bg-amber-50/70 border-[#c59b27]/60 dark:bg-[#15130d]'
                              : isNote
                              ? 'bg-cyan-50/80 border-cyan-400/60 dark:bg-[#0e151a] dark:border-cyan-600/50'
                              : isOwn
                              ? 'max-w-[85%] bg-amber-50 border-[#c59b27]/50 text-neutral-900 dark:bg-[#1a160c] dark:border-[#c59b27]/45 dark:text-white'
                              : 'max-w-[85%] bg-white border-neutral-200 text-neutral-900 dark:bg-[#141418] dark:border-neutral-800 dark:text-neutral-100'
                          }`}
                        >
                          {/* Card Top Meta Row */}
                          <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0 flex-wrap">
                              <StaffAvatar name={msg.senderName} role={msg.senderRole} size="xs" />
                              <span className="text-xs font-extrabold text-neutral-900 dark:text-white truncate">
                                {msg.senderName}
                              </span>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                {formatRoleLabel(msg.senderRole)}
                              </span>

                              {isInstruction && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-[#c59b27] text-black">
                                  <ClipboardList className="w-3 h-3" />
                                  <span>Instruction</span>
                                </span>
                              )}

                              {isNote && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-cyan-100 text-cyan-800 border border-cyan-300 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-700/60">
                                  <StickyNote className="w-3 h-3" />
                                  <span>Staff Note</span>
                                </span>
                              )}

                              {msg.concernedStaffName && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700/60">
                                  <User className="w-2.5 h-2.5" />
                                  <span>For: {msg.concernedStaffName}</span>
                                </span>
                              )}

                              {msg.priority === 'urgent' && (
                                <span className="text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-rose-600 text-white">
                                  Urgent
                                </span>
                              )}
                            </div>

                            <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                              {formatMessageTime(msg.createdAt)}
                            </span>
                          </div>

                          {/* Message Body */}
                          <p className="text-xs text-neutral-800 dark:text-neutral-100 whitespace-pre-wrap leading-relaxed">
                            {msg.content}
                          </p>

                          {/* Linked Hotel / Contract Badge */}
                          {(msg.hotelName || msg.contractId) && (
                            <div className="mt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (msg.contractId) {
                                    setSelectedContractId(msg.contractId);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-black/70 dark:hover:bg-black border border-[#c59b27]/40 text-[#8c6910] dark:text-[#dfb746] transition cursor-pointer"
                              >
                                <Building2 className="w-3 h-3" />
                                <span>{msg.hotelName || msg.contractId}</span>
                                {msg.contractId && (
                                  <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                                    ({msg.contractId})
                                  </span>
                                )}
                              </button>
                            </div>
                          )}

                          {/* Instruction / Note Acknowledgment Bar */}
                          {(isInstruction || isNote) && (
                            <div className="mt-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
                                <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                {msg.acknowledgedBy.length === 0 ? (
                                  <span>
                                    {msg.concernedStaffName
                                      ? `Awaiting acknowledgment from ${msg.concernedStaffName}`
                                      : 'Awaiting concerned staff acknowledgment'}
                                  </span>
                                ) : (
                                  <span>
                                    Acknowledged by{' '}
                                    <strong className="text-emerald-700 dark:text-emerald-300">
                                      {msg.acknowledgedBy.map((a) => a.staffName).join(', ')}
                                    </strong>
                                  </span>
                                )}
                              </div>

                              {hasCurrentUserAcked ? (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Acknowledged</span>
                                </span>
                              ) : userCanAck ? (
                                <button
                                  type="button"
                                  onClick={() => acknowledgeMessage(msg.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#c59b27] hover:brightness-110 text-black font-black text-[11px] transition cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Acknowledge</span>
                                </button>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={feedEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 bg-white dark:bg-[#121216] border-t border-neutral-200 dark:border-neutral-800 space-y-2.5"
              >
                {(sendError || error) && (
                  <div className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{sendError || error}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSendError(null);
                        clearError();
                      }}
                      aria-label="Dismiss error"
                      className="text-rose-600 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Message Kind + Priority + Concerned Staff Target + Contract Reference */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 bg-neutral-100 dark:bg-black p-1 rounded-xl border border-neutral-200 dark:border-neutral-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setComposerKind('chat')}
                      className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
                        composerKind === 'chat'
                          ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerKind('note')}
                      className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
                        composerKind === 'note'
                          ? 'bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-700/60'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <StickyNote className="w-3 h-3" />
                      <span>Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerKind('instruction')}
                      className={`px-2.5 py-1 rounded-lg font-black flex items-center gap-1 transition cursor-pointer ${
                        composerKind === 'instruction'
                          ? 'bg-[#c59b27] text-black'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <ClipboardList className="w-3 h-3" />
                      <span>Instruction</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {composerKind !== 'chat' && (
                      <select
                        aria-label="Message priority"
                        value={composerPriority}
                        onChange={(e) => setComposerPriority(e.target.value as StaffChatPriority)}
                        className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#c59b27]"
                      >
                        <option value="standard">Standard Priority</option>
                        <option value="urgent">Urgent Priority</option>
                      </select>
                    )}

                    {composerKind !== 'chat' &&
                      isLeadershipOrMMNoteSender(currentUser.role) &&
                      ackTargetCandidates.length > 0 && (
                        <select
                          aria-label="Concerned staff member"
                          value={concernedStaffId}
                          onChange={(e) => setConcernedStaffId(e.target.value)}
                          className="bg-amber-50 dark:bg-black border border-[#c59b27]/50 rounded-lg px-2 py-1 text-[11px] font-bold text-[#8c6910] dark:text-[#dfb746] max-w-[190px] focus:outline-none focus:border-[#c59b27]"
                        >
                          <option value="">
                            {roomInfo.isDirect && roomInfo.peerMember
                              ? `For: ${roomInfo.peerMember.name}`
                              : 'Concerned Staff: All in Group'}
                          </option>
                          {ackTargetCandidates.map((m) => (
                            <option key={m.id} value={m.id}>
                              Ack by: {m.name}
                            </option>
                          ))}
                        </select>
                      )}

                    <select
                      aria-label="Link contract or hotel"
                      value={composerContractId}
                      onChange={(e) => setComposerContractId(e.target.value)}
                      className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-300 max-w-[180px] focus:outline-none focus:border-[#c59b27]"
                    >
                      <option value="">No hotel / contract tag</option>
                      {selectableContracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.hotelName} ({c.id})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Text Input & Submit */}
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    aria-label="Staff message input"
                    placeholder={
                      composerKind === 'instruction'
                        ? `Write a direct instruction in ${roomInfo.title}...`
                        : composerKind === 'note'
                        ? `Share a handover or contract note in ${roomInfo.title}...`
                        : `Message ${roomInfo.title}...`
                    }
                    className="flex-1 bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 focus:border-[#c59b27] rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none resize-none"
                  />
                  <button
                    type="submit"
                    disabled={!draftText.trim() || isSending}
                    aria-label="Send message"
                    className="h-[54px] px-4 rounded-xl bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-black font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* VIEW 2: INTEGRATED QUICK NOTES & TEAM HANDOVERS */}
        {drawerView === 'notes' && (
          <div className="flex-1 min-h-0 flex flex-col bg-neutral-100/70 dark:bg-[#0b0b0d]">
            {/* Staff Customization Toolbar */}
            <div className="p-2.5 bg-neutral-50 dark:bg-[#141416] border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-neutral-400 shrink-0 flex items-center gap-1">
                  <Users2 className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                  Scope:
                </span>

                <button
                  type="button"
                  onClick={() => setStaffScope('my_notes')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    staffScope === 'my_notes'
                      ? 'bg-[#c59b27] text-black font-black shadow-xs'
                      : 'bg-white dark:bg-black text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white border border-neutral-300 dark:border-neutral-800'
                  }`}
                >
                  <span>My Notes ({currentUser?.name?.split(' ')[0]})</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${staffScope === 'my_notes' ? 'bg-black/15' : 'bg-neutral-200 dark:bg-white/10'}`}>
                    {myActiveCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStaffScope('team_broadcasts')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                    staffScope === 'team_broadcasts'
                      ? 'bg-[#c59b27] text-black font-black shadow-xs'
                      : 'bg-white dark:bg-black text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white border border-neutral-300 dark:border-neutral-800'
                  }`}
                >
                  <Globe2 className="w-3 h-3" />
                  <span>Team Handovers</span>
                </button>

                {canSeeAllStaffNotes && (
                  <select
                    aria-label="Filter notes by staff scope"
                    value={staffScope}
                    onChange={(e) => setStaffScope(e.target.value)}
                    className="bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-lg px-2 py-1 text-xs font-semibold shrink-0 cursor-pointer focus:ring-1 focus:ring-[#c59b27]"
                  >
                    <option value="all">All Staff Notes ({notes.length})</option>
                    <optgroup label="Market Managers">
                      {teamMembers
                        .filter((m) => m.role === 'contracting')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Market Manager)
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Sourcing Leadership">
                      {teamMembers
                        .filter(
                          (m) =>
                            m.role === 'sourcing_leadership' || m.role === 'head_of_contracting'
                        )
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.title})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Sourcing Level 1: Data Entry">
                      {teamMembers
                        .filter((m) => m.role === 'sourcing_data_entry')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Data Entry)
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Sourcing Level 2: Quality Control">
                      {teamMembers
                        .filter((m) => m.role === 'sourcing_qc')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (QC Audit)
                          </option>
                        ))}
                    </optgroup>
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowAddForm(!showAddForm)}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black shadow-xs hover:brightness-110 transition flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddForm ? 'Close Form' : 'New Quick Note'}</span>
              </button>
            </div>

            {/* Collapsible Add Note Form */}
            {showAddForm && (
              <form
                onSubmit={handleAddNote}
                className="p-4 bg-white dark:bg-[#111113] border-b border-[#c59b27]/40 dark:border-[#c59b27]/30 space-y-3 animate-in fade-in duration-150"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-[#8c6910] dark:text-[#c59b27] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Customize Note for Staff Member
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {noteFormError && (
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-[11px] font-medium">
                    {noteFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="quick-note-target-staff"
                      className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 block mb-1"
                    >
                      Dedicated To Staff Member:
                      {currentUser?.role === 'contracting' && (
                        <span className="ml-1 text-[10px] font-normal text-amber-700 dark:text-amber-400">
                          (MMs &amp; Leadership only)
                        </span>
                      )}
                    </label>
                    <select
                      id="quick-note-target-staff"
                      value={newAssignedStaffId}
                      onChange={(e) => setNewAssignedStaffId(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-neutral-900 dark:text-white focus:ring-1 focus:ring-[#c59b27]"
                    >
                      <option value={currentUser.id}>
                        {currentUser.name} (My Personal Notebook)
                      </option>
                      <option value="all">All Team (Public Handover Notice)</option>
                      <optgroup label="Assign to Market Manager">
                        {assignableTargets.marketManagers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Market Manager)
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Assign to Sourcing Leadership">
                        {assignableTargets.sourcingLeadership.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Sourcing Supervisor)
                          </option>
                        ))}
                      </optgroup>
                      {assignableTargets.sourcingSpecialists.length > 0 && (
                        <optgroup label="Assign to Sourcing Specialist">
                          {assignableTargets.sourcingSpecialists.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.role === 'sourcing_data_entry' ? 'Data Entry' : 'QC'})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 block mb-1">
                      Optional: Related Hotel Name
                    </label>
                    <input
                      type="text"
                      value={newHotelName}
                      onChange={(e) => setNewHotelName(e.target.value)}
                      placeholder="e.g. DoubleTree by Hilton Yerevan..."
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-400 dark:placeholder-neutral-500"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Note title or quick task description..."
                  className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 font-bold focus:ring-1 focus:ring-[#c59b27]"
                />

                <textarea
                  rows={2}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Details, contract reference, action items, or phone notes..."
                  className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-xl p-2.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:ring-1 focus:ring-[#c59b27]"
                />

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 block mb-1">
                      Category:
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value as QuickNoteCategory)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-200"
                    >
                      <option value="reminder">🔔 Reminder</option>
                      <option value="contract_issue">📝 Contract Issue</option>
                      <option value="shift_handover">🔄 Shift Handover</option>
                      <option value="booking_problem">⚠️ Booking Problem</option>
                      <option value="qc_notice">🔍 QC Notice</option>
                      <option value="general">📌 General</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 block mb-1">
                      Priority:
                    </label>
                    <select
                      value={newPriority}
                      onChange={(e) => setNewPriority(e.target.value as QuickNotePriority)}
                      className="w-full bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-200"
                    >
                      <option value="low">Low Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="high">High Priority</option>
                      <option value="urgent">🔥 Urgent Priority</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 col-span-2 sm:col-span-1">
                    <div className="flex items-center gap-2.5">
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-neutral-700 dark:text-neutral-300 font-medium">
                        <input
                          type="checkbox"
                          checked={newIsPinned}
                          onChange={(e) => setNewIsPinned(e.target.checked)}
                          className="rounded text-[#c59b27]"
                        />
                        <Pin className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer text-xs text-neutral-700 dark:text-neutral-300 font-medium">
                        <input
                          type="checkbox"
                          checked={newIsPrivate}
                          onChange={(e) => setNewIsPrivate(e.target.checked)}
                          className="rounded text-[#c59b27]"
                        />
                        <Lock className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black px-3.5 py-1.5 rounded-xl text-xs shadow-xs transition flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Quick Notes Search & Filter Bar */}
            <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={noteSearchQuery}
                  onChange={(e) => setNoteSearchQuery(e.target.value)}
                  placeholder="Search quick notes, hotels, staff..."
                  aria-label="Search quick notes, hotels, staff"
                  className="w-full bg-neutral-50 dark:bg-[#141416] border border-neutral-300 dark:border-neutral-700 rounded-xl pl-8 pr-7 py-1.5 text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-400 dark:placeholder-neutral-500 focus:ring-1 focus:ring-[#c59b27]"
                />
                {noteSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setNoteSearchQuery('')}
                    aria-label="Clear quick notes search"
                    className="absolute right-2.5 top-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <div className="flex items-center bg-neutral-100 dark:bg-[#141416] p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setFilterStatus('active')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                      filterStatus === 'active'
                        ? 'bg-white dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40 shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    Active ({activeNotesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterStatus('completed')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                      filterStatus === 'completed'
                        ? 'bg-white dark:bg-black text-emerald-700 dark:text-emerald-400 border border-emerald-500/40 shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterStatus('all')}
                    className={`px-2 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                      filterStatus === 'all'
                        ? 'bg-white dark:bg-black text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    All
                  </button>
                </div>

                <select
                  aria-label="Filter notes by category"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as QuickNoteCategory | 'all')}
                  className="bg-neutral-50 dark:bg-[#141416] border border-neutral-300 dark:border-neutral-800 rounded-lg px-2 py-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-300"
                >
                  <option value="all">All Categories</option>
                  <option value="reminder">Reminders</option>
                  <option value="contract_issue">Contract Issues</option>
                  <option value="shift_handover">Shift Handovers</option>
                  <option value="booking_problem">Booking Problems</option>
                  <option value="qc_notice">QC Notices</option>
                  <option value="general">General</option>
                </select>
              </div>
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {filteredNotes.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-transparent text-neutral-500 dark:text-neutral-400 mx-auto flex items-center justify-center">
                    <StickyNote className="w-6 h-6 text-[#8c6910] dark:text-[#c59b27]" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      No notes found in this staff view
                    </h4>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 max-w-xs mx-auto">
                      {staffScope === 'my_notes'
                        ? `No personal notes yet for ${currentUser.name}. Click "New Quick Note" to customize your notebook.`
                        : 'No notes match the current filters.'}
                    </p>
                  </div>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const catCfg = CATEGORY_CONFIG[note.category] || CATEGORY_CONFIG.general;
                  const prioCfg = PRIORITY_CONFIG[note.priority] || PRIORITY_CONFIG.medium;
                  const isMine =
                    note.authorName === currentUser.name ||
                    note.assignedStaffName === currentUser.name;
                  const acks = note.acknowledgedBy || [];
                  const hasAcked = acks.some((a) => a.staffId === currentUser.id);
                  const canAck = canAcknowledgeQuickNote(note, currentUser);

                  return (
                    <div
                      key={note.id}
                      className={`p-3 rounded-2xl border transition-all duration-150 ${
                        note.isCompleted
                          ? 'bg-neutral-50/70 dark:bg-black/40 border-neutral-200 dark:border-neutral-800/80 opacity-75'
                          : note.isPinned
                          ? 'bg-amber-50/70 dark:bg-[#14120e] border-[#c59b27]/60 dark:border-[#c59b27]/50 shadow-sm'
                          : 'bg-white dark:bg-[#111113] border-neutral-200 dark:border-neutral-800 hover:border-[#c59b27]/50 dark:hover:border-[#c59b27]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md flex items-center gap-1 ${catCfg.badgeBg} ${catCfg.badgeText} border ${catCfg.borderColor}`}
                          >
                            <span>{catCfg.icon}</span>
                            <span>{catCfg.label}</span>
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${prioCfg.badge}`}
                          >
                            {prioCfg.label}
                          </span>
                          {note.isPinned && (
                            <span className="text-[9px] font-extrabold text-[#8c6910] dark:text-[#dfb746] bg-amber-100 dark:bg-black px-1.5 py-0.2 rounded border border-[#c59b27]/40 flex items-center gap-0.5">
                              <Pin className="w-2.5 h-2.5 fill-current" />
                              <span>Pinned</span>
                            </span>
                          )}
                          {note.assignedStaffName && (
                            <span className="text-[9px] font-bold text-neutral-700 dark:text-neutral-300 bg-neutral-100 dark:bg-black px-1.5 py-0.2 rounded border border-neutral-300 dark:border-neutral-800 flex items-center gap-1">
                              <User className="w-2.5 h-2.5 text-[#8c6910] dark:text-[#c59b27]" />
                              <span className="truncate max-w-[120px]">{note.assignedStaffName}</span>
                              {note.isPrivateToStaff && <Lock className="w-2 h-2 text-neutral-500 dark:text-neutral-400" />}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePin(note.id)}
                            aria-label={note.isPinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                            className={`p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 transition cursor-pointer ${
                              note.isPinned ? 'text-[#8c6910] dark:text-[#dfb746]' : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                            }`}
                            title={note.isPinned ? 'Unpin note' : 'Pin note to top'}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyNote(note)}
                            aria-label={`Copy ${note.title}`}
                            className="p-1 rounded text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-neutral-800 transition cursor-pointer"
                            title="Copy note"
                          >
                            {copiedNoteId === note.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(note.id)}
                            aria-label={`Delete ${note.title}`}
                            className="p-1 rounded text-neutral-500 hover:text-rose-600 hover:bg-rose-100 dark:text-neutral-400 dark:hover:text-rose-500 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete note"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(note.id)}
                          aria-label={note.isCompleted ? `Mark ${note.title} active` : `Mark ${note.title} completed`}
                          className="mt-0.5 text-neutral-500 hover:text-[#8c6910] dark:text-neutral-400 dark:hover:text-[#c59b27] shrink-0 transition cursor-pointer"
                          title={note.isCompleted ? 'Mark as active' : 'Mark as completed'}
                        >
                          {note.isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-500 fill-emerald-500/20" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <h4
                            className={`text-xs font-bold leading-snug ${
                              note.isCompleted
                                ? 'line-through text-neutral-400 dark:text-neutral-500'
                                : 'text-neutral-900 dark:text-neutral-100'
                            }`}
                          >
                            {note.title}
                          </h4>
                          {note.content && (
                            <p
                              className={`text-[11px] mt-1 whitespace-pre-wrap leading-relaxed ${
                                note.isCompleted
                                  ? 'line-through text-neutral-400 dark:text-neutral-600'
                                  : 'text-neutral-700 dark:text-neutral-300'
                              }`}
                            >
                              {note.content}
                            </p>
                          )}
                          {note.hotelName && (
                            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#8c6910] dark:text-[#c59b27] mt-1.5">
                              <Building className="w-3 h-3" />
                              <span>{note.hotelName}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-600 dark:text-neutral-400">
                        <div className="flex items-center gap-1.5">
                          <StaffAvatar name={note.authorName} role={note.authorRole} size="xs" />
                          <span className="font-semibold text-neutral-800 dark:text-neutral-300">{note.authorName}</span>
                          {isMine && (
                            <span className="text-[9px] bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] px-1 rounded font-bold">
                              You
                            </span>
                          )}
                          <span className="flex items-center gap-1 font-mono ml-1.5">
                            <Clock className="w-3 h-3" />
                            <span>{formatTimeAgo(note.createdAt)}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {acks.length > 0 && (
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                              Acknowledged by {acks.map((a) => a.staffName).join(', ')}
                            </span>
                          )}
                          {canAck && !hasAcked && (
                            <button
                              type="button"
                              onClick={() => handleAcknowledgeQuickNote(note.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#c59b27] hover:brightness-110 text-black font-black text-[10px] cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Acknowledge</span>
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
      </div>
    </div>
  );
};
