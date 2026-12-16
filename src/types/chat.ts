import type { TeamRole } from './crm.ts';

export type StaffChatMessageKind = 'chat' | 'note' | 'instruction';

export type StaffChatPriority = 'standard' | 'urgent';

export interface StaffChatAcknowledgment {
  staffId: string;
  staffName: string;
  acknowledgedAt: string;
}

export interface StaffChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: TeamRole | string;
  senderTitle?: string;
  kind: StaffChatMessageKind;
  priority: StaffChatPriority;
  content: string;
  contractId?: string;
  hotelName?: string;
  concernedStaffId?: string;
  concernedStaffName?: string;
  createdAt: string;
  acknowledgedBy: StaffChatAcknowledgment[];
}

export interface StaffChatChannel {
  id: string;
  name: string;
  description: string;
  category: 'general' | 'sourcing' | 'contracting' | 'supervision';
  allowedRoles: TeamRole[];
}

export interface OnlineStaffPresence {
  staffId: string;
  staffName: string;
  role: TeamRole | string;
  connectedAt: string;
}

export type StaffChatClientEvent =
  | {
      type: 'user:identify';
      payload: {
        staffId: string;
        staffName: string;
        role: TeamRole | string;
      };
    }
  | {
      type: 'message:send';
      payload: {
        id: string;
        roomId: string;
        senderId: string;
        senderName: string;
        senderRole: TeamRole | string;
        senderTitle?: string;
        kind: StaffChatMessageKind;
        priority: StaffChatPriority;
        content: string;
        contractId?: string;
        hotelName?: string;
        concernedStaffId?: string;
        concernedStaffName?: string;
      };
    }
  | {
      type: 'message:acknowledge';
      payload: {
        messageId: string;
        staffId: string;
        staffName: string;
      };
    };

export type StaffChatServerEvent =
  | {
      type: 'init';
      payload: {
        messages: StaffChatMessage[];
        onlineStaff: OnlineStaffPresence[];
      };
    }
  | {
      type: 'message:created';
      payload: StaffChatMessage;
    }
  | {
      type: 'message:updated';
      payload: StaffChatMessage;
    }
  | {
      type: 'presence:update';
      payload: {
        onlineStaff: OnlineStaffPresence[];
      };
    }
  | {
      type: 'error';
      payload: {
        message: string;
      };
    };
