import type { TeamMember } from '../types/crm.ts';
import type {
  StaffChatAcknowledgment,
  StaffChatChannel,
  StaffChatMessage,
  StaffChatMessageKind,
  StaffChatPriority,
} from '../types/chat.ts';

/**
 * Strictly private role-scoped groups:
 * 1. Head & Market Managers
 * 2. Head, Supervision & Sourcing Team
 * 3. All Team Members
 */
export const DEFAULT_STAFF_CHAT_CHANNELS: StaffChatChannel[] = [
  {
    id: 'channel:head-mm',
    name: 'Head & Market Managers',
    description: 'Private group for Head of Contracting & Market Managers',
    category: 'contracting',
    allowedRoles: ['head_of_contracting', 'contracting'],
  },
  {
    id: 'channel:head-sourcing',
    name: 'Head, Supervision & Sourcing Team',
    description: 'Private group for Head of Contracting, Sourcing Supervision & Sourcing Team',
    category: 'sourcing',
    allowedRoles: [
      'head_of_contracting',
      'sourcing_leadership',
      'sourcing_data_entry',
      'sourcing_qc',
      'stop_sell_duty',
    ],
  },
  {
    id: 'channel:all-team',
    name: 'All Team Members',
    description: 'Private group for Head, Market Managers, Supervision & Sourcing Team',
    category: 'general',
    allowedRoles: [
      'head_of_contracting',
      'contracting',
      'sourcing_leadership',
      'sourcing_data_entry',
      'sourcing_qc',
      'stop_sell_duty',
    ],
  },
];

export function getAccessibleChannelsForUser(
  user?: { role?: string } | null
): StaffChatChannel[] {
  if (!user?.role) return [];
  return DEFAULT_STAFF_CHAT_CHANNELS.filter((ch) =>
    ch.allowedRoles.includes(user.role as TeamMember['role'])
  );
}

export function getDirectRoomId(staffIdA: string, staffIdB: string): string {
  const [first, second] = [staffIdA.trim(), staffIdB.trim()].sort();
  return `dm:${first}__${second}`;
}

export function isDirectRoomId(roomId: string): boolean {
  return roomId.startsWith('dm:');
}

export function parseDirectRoomParticipants(roomId: string): [string, string] | null {
  if (!isDirectRoomId(roomId)) return null;
  const raw = roomId.slice(3);
  const parts = raw.split('__');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return [parts[0], parts[1]];
}

/**
 * Enforces strict privacy for both group channels and 1-to-1 private DMs:
 * - Group channels: ONLY members whose role belongs to channel.allowedRoles.
 * - Direct messages: ONLY the two participants (no third party, including Head/Supervision).
 */
export function canUserAccessRoom(
  roomId: string,
  currentUserId?: string,
  currentUserRole?: string
): boolean {
  if (!currentUserId) return false;
  if (!isDirectRoomId(roomId)) {
    const channel = DEFAULT_STAFF_CHAT_CHANNELS.find((c) => c.id === roomId);
    if (!channel) return false;
    if (!currentUserRole) return false;
    return channel.allowedRoles.includes(currentUserRole as TeamMember['role']);
  }
  const participants = parseDirectRoomParticipants(roomId);
  if (!participants) return false;
  return participants[0] === currentUserId || participants[1] === currentUserId;
}

export function isLeadershipOrMMNoteSender(role?: string): boolean {
  return (
    role === 'head_of_contracting' ||
    role === 'sourcing_leadership' ||
    role === 'contracting'
  );
}

/**
 * Staff notes & instructions from Head, Supervision, or Market Manager
 * require acknowledgment from the concerned staff member (or any non-sender
 * recipient in the room if no single colleague was targeted).
 */
export function canUserAcknowledgeMessage(
  msg: Pick<
    StaffChatMessage,
    'kind' | 'senderId' | 'senderRole' | 'concernedStaffId' | 'concernedStaffName' | 'acknowledgedBy'
  >,
  currentUser?: { id?: string; name?: string } | null
): boolean {
  if (!currentUser?.id) return false;
  if (msg.senderId === currentUser.id) return false;
  if (msg.kind !== 'note' && msg.kind !== 'instruction') return false;

  if (msg.concernedStaffId || msg.concernedStaffName) {
    return Boolean(
      (msg.concernedStaffId && msg.concernedStaffId === currentUser.id) ||
        (msg.concernedStaffName && msg.concernedStaffName === currentUser.name)
    );
  }
  return true;
}

export function filterMessagesForRoom(
  messages: StaffChatMessage[],
  roomId: string,
  kindFilter: StaffChatMessageKind | 'all' = 'all'
): StaffChatMessage[] {
  return messages
    .filter((m) => m.roomId === roomId)
    .filter((m) => (kindFilter === 'all' ? true : m.kind === kindFilter))
    .slice()
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function upsertChatMessageIdempotent(
  messages: StaffChatMessage[],
  incoming: StaffChatMessage
): StaffChatMessage[] {
  const idx = messages.findIndex((m) => m.id === incoming.id);
  const next = idx >= 0
    ? messages.map((m, i) => (i === idx ? incoming : m))
    : [...messages, incoming];

  return next.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function acknowledgeChatMessage(
  messages: StaffChatMessage[],
  messageId: string,
  ack: StaffChatAcknowledgment
): StaffChatMessage[] {
  return messages.map((msg) => {
    if (msg.id !== messageId) return msg;
    const alreadyAcked = msg.acknowledgedBy.some((a) => a.staffId === ack.staffId);
    if (alreadyAcked) return msg;
    return {
      ...msg,
      acknowledgedBy: [...msg.acknowledgedBy, ack],
    };
  });
}

export function validateChatMessageInput(input: {
  content?: string;
  kind?: StaffChatMessageKind;
  priority?: StaffChatPriority;
  senderId?: string;
  roomId?: string;
}): { valid: boolean; error?: string; sanitizedContent?: string } {
  const sanitizedContent = (input.content ?? '').trim();
  if (!sanitizedContent) {
    return { valid: false, error: 'Message content cannot be empty.' };
  }
  if (sanitizedContent.length > 2000) {
    return { valid: false, error: 'Message content exceeds 2000 character limit.' };
  }
  if (!input.senderId || !input.senderId.trim()) {
    return { valid: false, error: 'Authenticated staff sender is required.' };
  }
  if (!input.roomId || !input.roomId.trim()) {
    return { valid: false, error: 'Target chat channel or recipient is required.' };
  }
  if (input.kind && !['chat', 'note', 'instruction'].includes(input.kind)) {
    return { valid: false, error: 'Invalid message kind.' };
  }
  if (input.priority && !['standard', 'urgent'].includes(input.priority)) {
    return { valid: false, error: 'Invalid message priority.' };
  }
  return { valid: true, sanitizedContent };
}

export function countUnreadForRoom(
  messages: StaffChatMessage[],
  roomId: string,
  currentUserId: string,
  lastReadAtIso?: string
): number {
  const lastReadMs = lastReadAtIso ? new Date(lastReadAtIso).getTime() : 0;
  return messages.filter((m) => {
    if (m.roomId !== roomId) return false;
    if (m.senderId === currentUserId) return false;
    return new Date(m.createdAt).getTime() > lastReadMs;
  }).length;
}

export function countTotalUnreadForUser(
  messages: StaffChatMessage[],
  currentUserId: string,
  lastReadByRoom: Record<string, string>,
  currentUserRole?: string
): number {
  let total = 0;
  for (const msg of messages) {
    if (msg.senderId === currentUserId) continue;
    if (!canUserAccessRoom(msg.roomId, currentUserId, currentUserRole)) continue;
    const lastReadIso = lastReadByRoom[msg.roomId];
    const lastReadMs = lastReadIso ? new Date(lastReadIso).getTime() : 0;
    if (new Date(msg.createdAt).getTime() > lastReadMs) {
      total += 1;
    }
  }
  return total;
}

export function getRoomDisplayInfo(
  roomId: string,
  currentUserId: string,
  teamMembers: TeamMember[]
): { title: string; subtitle: string; isDirect: boolean; peerMember?: TeamMember } {
  const channel = DEFAULT_STAFF_CHAT_CHANNELS.find((c) => c.id === roomId);
  if (channel) {
    return {
      title: channel.name,
      subtitle: channel.description,
      isDirect: false,
    };
  }

  const participants = parseDirectRoomParticipants(roomId);
  if (participants) {
    const peerId = participants[0] === currentUserId ? participants[1] : participants[0];
    const peerMember = teamMembers.find((m) => m.id === peerId);
    if (peerMember) {
      return {
        title: peerMember.name,
        subtitle: peerMember.title,
        isDirect: true,
        peerMember,
      };
    }
  }

  return {
    title: 'Direct Message',
    subtitle: 'Staff Conversation',
    isDirect: true,
  };
}
