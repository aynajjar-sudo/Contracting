import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDirectRoomId,
  isDirectRoomId,
  parseDirectRoomParticipants,
  canUserAccessRoom,
  getAccessibleChannelsForUser,
  canUserAcknowledgeMessage,
  filterMessagesForRoom,
  upsertChatMessageIdempotent,
  acknowledgeChatMessage,
  validateChatMessageInput,
  countUnreadForRoom,
  countTotalUnreadForUser,
  getRoomDisplayInfo,
  DEFAULT_STAFF_CHAT_CHANNELS,
} from './staffChat.ts';
import type { StaffChatMessage } from '../types/chat.ts';
import type { TeamMember } from '../types/crm.ts';

function makeMsg(overrides: Partial<StaffChatMessage> = {}): StaffChatMessage {
  return {
    id: 'msg-1',
    roomId: 'channel:all-team',
    senderId: 'lead-1',
    senderName: 'Yousef Ahmed',
    senderRole: 'sourcing_leadership',
    kind: 'chat',
    priority: 'standard',
    content: 'Please prioritize Emirates Palace contract loading.',
    createdAt: '2026-11-17T09:00:00.000Z',
    acknowledgedBy: [],
    ...overrides,
  };
}

describe('staffChat pure helpers & privacy', () => {
  it('generates deterministic symmetric direct room IDs regardless of parameter order', () => {
    const roomAB = getDirectRoomId('de-1', 'lead-1');
    const roomBA = getDirectRoomId('lead-1', 'de-1');
    assert.equal(roomAB, 'dm:de-1__lead-1');
    assert.equal(roomAB, roomBA);
    assert.equal(isDirectRoomId(roomAB), true);
    assert.deepEqual(parseDirectRoomParticipants(roomAB), ['de-1', 'lead-1']);
  });

  it('enforces the 3 private group memberships by role', () => {
    assert.equal(DEFAULT_STAFF_CHAT_CHANNELS.length, 3);

    // Head sees all 3 private groups
    assert.deepEqual(
      getAccessibleChannelsForUser({ role: 'head_of_contracting' }).map((c) => c.id),
      ['channel:head-mm', 'channel:head-sourcing', 'channel:all-team']
    );

    // Market Manager sees ONLY Head & MM + All Team
    assert.deepEqual(
      getAccessibleChannelsForUser({ role: 'contracting' }).map((c) => c.id),
      ['channel:head-mm', 'channel:all-team']
    );
    assert.equal(canUserAccessRoom('channel:head-sourcing', 'mm-1', 'contracting'), false);

    // Sourcing Supervision & Sourcing Team see ONLY Head, Supervision & Sourcing + All Team
    assert.deepEqual(
      getAccessibleChannelsForUser({ role: 'sourcing_leadership' }).map((c) => c.id),
      ['channel:head-sourcing', 'channel:all-team']
    );
    assert.deepEqual(
      getAccessibleChannelsForUser({ role: 'sourcing_data_entry' }).map((c) => c.id),
      ['channel:head-sourcing', 'channel:all-team']
    );
    assert.deepEqual(
      getAccessibleChannelsForUser({ role: 'sourcing_qc' }).map((c) => c.id),
      ['channel:head-sourcing', 'channel:all-team']
    );
    assert.equal(canUserAccessRoom('channel:head-mm', 'de-1', 'sourcing_data_entry'), false);
    assert.equal(canUserAccessRoom('channel:head-mm', 'lead-1', 'sourcing_leadership'), false);
  });

  it('enforces strict 1-to-1 DM privacy so even Head or Supervision cannot read another pair DM', () => {
    const dmRoom = getDirectRoomId('de-1', 'qc-1');
    assert.equal(canUserAccessRoom(dmRoom, 'de-1', 'sourcing_data_entry'), true);
    assert.equal(canUserAccessRoom(dmRoom, 'qc-1', 'sourcing_qc'), true);
    assert.equal(canUserAccessRoom(dmRoom, 'mm-1', 'contracting'), false);
    assert.equal(canUserAccessRoom(dmRoom, 'lead-1', 'sourcing_leadership'), false);
    assert.equal(canUserAccessRoom(dmRoom, 'hoc-1', 'head_of_contracting'), false);
  });

  it('restricts concerned-staff note acknowledgment to the concerned colleague and excludes sender', () => {
    const targetedNote = makeMsg({
      id: 'note-targeted',
      senderId: 'hoc-1',
      senderRole: 'head_of_contracting',
      kind: 'note',
      concernedStaffId: 'de-1',
      concernedStaffName: 'Ezz Ayman',
    });
    assert.equal(canUserAcknowledgeMessage(targetedNote, { id: 'hoc-1', name: 'Amer Alnajjar' }), false);
    assert.equal(canUserAcknowledgeMessage(targetedNote, { id: 'de-1', name: 'Ezz Ayman' }), true);
    assert.equal(canUserAcknowledgeMessage(targetedNote, { id: 'de-2', name: 'Hussien Ali' }), false);

    const untargetedNote = makeMsg({
      id: 'note-general',
      senderId: 'mm-1',
      senderRole: 'contracting',
      kind: 'note',
    });
    assert.equal(canUserAcknowledgeMessage(untargetedNote, { id: 'mm-1', name: 'Khaled Farouk' }), false);
    assert.equal(canUserAcknowledgeMessage(untargetedNote, { id: 'hoc-1', name: 'Amer Alnajjar' }), true);
  });

  it('upserts messages idempotently without duplicating by id and maintains chronological order', () => {
    const m1 = makeMsg({ id: 'm1', createdAt: '2026-11-17T09:05:00.000Z', content: 'Later' });
    const m2 = makeMsg({ id: 'm2', createdAt: '2026-11-17T09:01:00.000Z', content: 'Earlier' });

    let list: StaffChatMessage[] = [];
    list = upsertChatMessageIdempotent(list, m1);
    list = upsertChatMessageIdempotent(list, m2);
    list = upsertChatMessageIdempotent(list, { ...m1, content: 'Later updated' });

    assert.equal(list.length, 2);
    assert.equal(list[0].id, 'm2');
    assert.equal(list[1].id, 'm1');
    assert.equal(list[1].content, 'Later updated');
  });

  it('filters messages by room and kind (chat, note, instruction)', () => {
    const msgs = [
      makeMsg({ id: 'm1', roomId: 'channel:head-sourcing', kind: 'instruction', createdAt: '2026-11-17T09:01:00.000Z' }),
      makeMsg({ id: 'm2', roomId: 'channel:head-sourcing', kind: 'note', createdAt: '2026-11-17T09:02:00.000Z' }),
      makeMsg({ id: 'm3', roomId: 'channel:all-team', kind: 'chat', createdAt: '2026-11-17T09:03:00.000Z' }),
    ];

    assert.equal(filterMessagesForRoom(msgs, 'channel:head-sourcing').length, 2);
    assert.equal(filterMessagesForRoom(msgs, 'channel:head-sourcing', 'instruction').length, 1);
    assert.equal(filterMessagesForRoom(msgs, 'channel:head-sourcing', 'note').length, 1);
    assert.equal(filterMessagesForRoom(msgs, 'channel:all-team').length, 1);
  });

  it('records acknowledgments idempotently per staff member', () => {
    const msgs = [makeMsg({ id: 'inst-1', kind: 'instruction' })];
    const once = acknowledgeChatMessage(msgs, 'inst-1', {
      staffId: 'de-1',
      staffName: 'Ezz Ayman',
      acknowledgedAt: '2026-11-17T09:10:00.000Z',
    });
    const twice = acknowledgeChatMessage(once, 'inst-1', {
      staffId: 'de-1',
      staffName: 'Ezz Ayman',
      acknowledgedAt: '2026-11-17T09:11:00.000Z',
    });
    assert.equal(twice[0].acknowledgedBy.length, 1);
    assert.equal(twice[0].acknowledgedBy[0].staffName, 'Ezz Ayman');
  });

  it('validates chat message payload cleanly', () => {
    assert.equal(
      validateChatMessageInput({ content: '   ', kind: 'note', senderId: 'lead-1', roomId: 'channel:all-team' }).valid,
      false
    );
    const ok = validateChatMessageInput({
      content: '  Check child policy clause before go-live.  ',
      kind: 'instruction',
      priority: 'urgent',
      senderId: 'lead-1',
      roomId: 'dm:de-1__lead-1',
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.sanitizedContent, 'Check child policy clause before go-live.');
  });

  it('computes unread counts excluding own messages, inaccessible groups, and inaccessible DMs', () => {
    const msgs = [
      makeMsg({ id: '1', roomId: 'channel:all-team', senderId: 'lead-1', createdAt: '2026-11-17T09:00:00.000Z' }),
      makeMsg({ id: '2', roomId: 'channel:all-team', senderId: 'de-1', createdAt: '2026-11-17T09:05:00.000Z' }),
      makeMsg({ id: '3', roomId: 'dm:de-1__lead-1', senderId: 'lead-1', createdAt: '2026-11-17T09:06:00.000Z' }),
      makeMsg({ id: '4', roomId: 'dm:lead-1__mm-1', senderId: 'mm-1', createdAt: '2026-11-17T09:07:00.000Z' }),
      makeMsg({ id: '5', roomId: 'channel:head-mm', senderId: 'mm-1', createdAt: '2026-11-17T09:08:00.000Z' }),
    ];

    assert.equal(countUnreadForRoom(msgs, 'channel:all-team', 'de-1'), 1);
    assert.equal(countTotalUnreadForUser(msgs, 'de-1', {}, 'sourcing_data_entry'), 2);
    assert.equal(
      countTotalUnreadForUser(msgs, 'de-1', { 'channel:all-team': '2026-11-17T09:02:00.000Z' }, 'sourcing_data_entry'),
      1
    );
  });

  it('resolves room display metadata for channels and direct peer staff', () => {
    const sampleMembers = [
      { id: 'de-1', name: 'Ezz Ayman', title: 'Sourcing Data Entry Specialist' },
      { id: 'lead-1', name: 'Yousef Ahmed', title: 'Assistant Manager - Sourcing Operations' },
    ] as TeamMember[];

    const dmInfo = getRoomDisplayInfo('dm:de-1__lead-1', 'de-1', sampleMembers);
    assert.equal(dmInfo.isDirect, true);
    assert.equal(dmInfo.title, 'Yousef Ahmed');

    const chInfo = getRoomDisplayInfo('channel:head-sourcing', 'de-1', sampleMembers);
    assert.equal(chInfo.isDirect, false);
    assert.equal(chInfo.title, 'Head, Supervision & Sourcing Team');
  });
});
