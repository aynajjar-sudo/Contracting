import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useCRM } from './CRMContext.tsx';
import type {
  OnlineStaffPresence,
  StaffChatClientEvent,
  StaffChatMessage,
  StaffChatMessageKind,
  StaffChatPriority,
  StaffChatServerEvent,
} from '../types/chat.ts';
import {
  canUserAccessRoom,
  countTotalUnreadForUser,
  getAccessibleChannelsForUser,
  getDirectRoomId,
  upsertChatMessageIdempotent,
  validateChatMessageInput,
} from '../utils/staffChat.ts';

export type ChatConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type UnifiedDrawerView = 'chat' | 'notes';

interface SendStaffChatInput {
  roomId: string;
  kind: StaffChatMessageKind;
  priority: StaffChatPriority;
  content: string;
  contractId?: string;
  hotelName?: string;
  concernedStaffId?: string;
  concernedStaffName?: string;
}

interface StaffChatContextType {
  messages: StaffChatMessage[];
  onlineStaff: OnlineStaffPresence[];
  connectionStatus: ChatConnectionStatus;
  error: string | null;
  clearError: () => void;
  isChatOpen: boolean;
  setIsChatOpen: (open: boolean) => void;
  drawerView: UnifiedDrawerView;
  setDrawerView: (view: UnifiedDrawerView) => void;
  quickNotesActiveCount: number;
  setQuickNotesActiveCount: (count: number) => void;
  activeRoomId: string;
  setActiveRoomId: (roomId: string) => void;
  openDirectChatWith: (staffId: string) => void;
  lastReadByRoom: Record<string, string>;
  markRoomRead: (roomId: string) => void;
  totalUnreadCount: number;
  sendMessage: (input: SendStaffChatInput) => Promise<{ success: boolean; error?: string }>;
  acknowledgeMessage: (messageId: string) => void;
}

const StaffChatContext = createContext<StaffChatContextType | undefined>(undefined);

const LAST_READ_STORAGE_PREFIX = 'now_crm_staff_chat_last_read_v1_';

export const StaffChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useCRM();

  const [messages, setMessages] = useState<StaffChatMessage[]>([]);
  const [onlineStaff, setOnlineStaff] = useState<OnlineStaffPresence[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ChatConnectionStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [drawerView, setDrawerView] = useState<UnifiedDrawerView>('chat');
  const [quickNotesActiveCount, setQuickNotesActiveCount] = useState<number>(0);

  const accessibleChannels = useMemo(
    () => getAccessibleChannelsForUser(currentUser),
    [currentUser]
  );

  const [activeRoomId, setActiveRoomIdState] = useState<string>(
    () => getAccessibleChannelsForUser(currentUser)[0]?.id || 'channel:all-team'
  );

  const setActiveRoomId = useCallback(
    (roomId: string) => {
      if (canUserAccessRoom(roomId, currentUser.id, currentUser.role)) {
        setActiveRoomIdState(roomId);
      } else {
        setActiveRoomIdState(
          getAccessibleChannelsForUser(currentUser)[0]?.id || 'channel:all-team'
        );
      }
    },
    [currentUser]
  );

  const [lastReadByRoom, setLastReadByRoom] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(`${LAST_READ_STORAGE_PREFIX}${currentUser.id}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Listen to legacy Quick Notes open/toggle events so notifications & ContractDrawer open unified drawer in Notes view
  useEffect(() => {
    const handleToggle = () => {
      setDrawerView('notes');
      setIsChatOpen((prev) => !prev);
    };
    const handleOpen = () => {
      setDrawerView('notes');
      setIsChatOpen(true);
    };
    window.addEventListener('now_toggle_quick_notes', handleToggle);
    window.addEventListener('now_open_quick_notes', handleOpen);
    return () => {
      window.removeEventListener('now_toggle_quick_notes', handleToggle);
      window.removeEventListener('now_open_quick_notes', handleOpen);
    };
  }, []);

  // Reload per-staff last-read markers and purge private messages belonging to other colleagues on user switch
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${LAST_READ_STORAGE_PREFIX}${currentUser.id}`);
      setLastReadByRoom(saved ? JSON.parse(saved) : {});
    } catch {
      setLastReadByRoom({});
    }

    setMessages((prev) =>
      prev.filter((m) => canUserAccessRoom(m.roomId, currentUser.id, currentUser.role))
    );

    if (!canUserAccessRoom(activeRoomId, currentUser.id, currentUser.role)) {
      setActiveRoomIdState(accessibleChannels[0]?.id || 'channel:all-team');
    }
  }, [currentUser.id, currentUser.role, activeRoomId, accessibleChannels]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${LAST_READ_STORAGE_PREFIX}${currentUser.id}`,
        JSON.stringify(lastReadByRoom)
      );
    } catch {
      // ignore storage quota failures
    }
  }, [currentUser.id, lastReadByRoom]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const sendSocketEvent = useCallback((event: StaffChatClientEvent): boolean => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
      return true;
    }
    return false;
  }, []);

  // Re-identify on the open WebSocket whenever active staff account changes
  useEffect(() => {
    sendSocketEvent({
      type: 'user:identify',
      payload: {
        staffId: currentUser.id,
        staffName: currentUser.name,
        role: currentUser.role,
      },
    });
  }, [currentUser.id, currentUser.name, currentUser.role, sendSocketEvent]);

  // Persistent WebSocket lifecycle with exponential backoff reconnect
  useEffect(() => {
    let disposed = false;

    const connect = () => {
      if (disposed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/staff-chat`;
      setConnectionStatus(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        reconnectAttemptRef.current = 0;
        setConnectionStatus('connected');
        setError(null);

        const user = currentUserRef.current;
        ws.send(
          JSON.stringify({
            type: 'user:identify',
            payload: {
              staffId: user.id,
              staffName: user.name,
              role: user.role,
            },
          } satisfies StaffChatClientEvent)
        );
      };

      ws.onmessage = (evt) => {
        if (disposed) return;
        try {
          const event = JSON.parse(evt.data) as StaffChatServerEvent;
          const activeUser = currentUserRef.current;

          if (event.type === 'init') {
            // Replace messages strictly scoped to active user (never retain stale DMs from another account)
            const authorizedMessages = event.payload.messages.filter((m) =>
              canUserAccessRoom(m.roomId, activeUser.id, activeUser.role)
            );
            setMessages(() => {
              let next: StaffChatMessage[] = [];
              for (const m of authorizedMessages) {
                next = upsertChatMessageIdempotent(next, m);
              }
              return next;
            });
            setOnlineStaff(event.payload.onlineStaff);
            return;
          }

          if (event.type === 'message:created' || event.type === 'message:updated') {
            if (canUserAccessRoom(event.payload.roomId, activeUser.id, activeUser.role)) {
              setMessages((prev) => upsertChatMessageIdempotent(prev, event.payload));
            }
            return;
          }

          if (event.type === 'presence:update') {
            setOnlineStaff(event.payload.onlineStaff);
            return;
          }

          if (event.type === 'error') {
            setError(event.payload.message);
          }
        } catch {
          // Ignore unparseable frames
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        wsRef.current = null;
        setConnectionStatus('reconnecting');
        const delayMs = Math.min(1000 * 2 ** reconnectAttemptRef.current, 10000);
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        // Error handler delegates retry to onclose
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const markRoomRead = useCallback((roomId: string) => {
    setLastReadByRoom((prev) => ({
      ...prev,
      [roomId]: new Date().toISOString(),
    }));
  }, []);

  // Automatically mark active room read whenever chat drawer is open on chat view
  useEffect(() => {
    if (isChatOpen && drawerView === 'chat' && activeRoomId) {
      markRoomRead(activeRoomId);
    }
  }, [isChatOpen, drawerView, activeRoomId, messages.length, markRoomRead]);

  const openDirectChatWith = useCallback(
    (staffId: string) => {
      if (!staffId || staffId === currentUser.id) {
        setActiveRoomIdState(accessibleChannels[0]?.id || 'channel:all-team');
      } else {
        setActiveRoomIdState(getDirectRoomId(currentUser.id, staffId));
      }
      setDrawerView('chat');
      setIsChatOpen(true);
    },
    [currentUser.id, accessibleChannels]
  );

  const sendMessage = useCallback(
    async (input: SendStaffChatInput): Promise<{ success: boolean; error?: string }> => {
      if (!canUserAccessRoom(input.roomId, currentUser.id, currentUser.role)) {
        return {
          success: false,
          error: 'Access denied: You are not authorized to send messages to this group or chat.',
        };
      }

      const validation = validateChatMessageInput({
        content: input.content,
        kind: input.kind,
        priority: input.priority,
        senderId: currentUser.id,
        roomId: input.roomId,
      });

      if (!validation.valid || !validation.sanitizedContent) {
        return { success: false, error: validation.error };
      }

      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const payload = {
        id,
        roomId: input.roomId,
        senderId: currentUser.id,
        senderName: currentUser.name,
        senderRole: currentUser.role,
        senderTitle: currentUser.title,
        kind: input.kind,
        priority: input.priority,
        content: validation.sanitizedContent,
        contractId: input.contractId || undefined,
        hotelName: input.hotelName || undefined,
        concernedStaffId: input.concernedStaffId || undefined,
        concernedStaffName: input.concernedStaffName || undefined,
      };

      const sentOverSocket = sendSocketEvent({
        type: 'message:send',
        payload,
      });

      if (sentOverSocket) {
        markRoomRead(input.roomId);
        return { success: true };
      }

      try {
        const res = await fetch('/api/staff-chat/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          return { success: false, error: errBody.error || 'Failed to send message.' };
        }
        const data = await res.json();
        if (data.message && canUserAccessRoom(data.message.roomId, currentUser.id, currentUser.role)) {
          setMessages((prev) => upsertChatMessageIdempotent(prev, data.message));
        }
        markRoomRead(input.roomId);
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Network error sending message.',
        };
      }
    },
    [currentUser, markRoomRead, sendSocketEvent]
  );

  const acknowledgeMessage = useCallback(
    (messageId: string) => {
      sendSocketEvent({
        type: 'message:acknowledge',
        payload: {
          messageId,
          staffId: currentUser.id,
          staffName: currentUser.name,
        },
      });
    },
    [currentUser.id, currentUser.name, sendSocketEvent]
  );

  const totalUnreadCount = useMemo(
    () => countTotalUnreadForUser(messages, currentUser.id, lastReadByRoom, currentUser.role),
    [messages, currentUser.id, lastReadByRoom, currentUser.role]
  );

  return (
    <StaffChatContext.Provider
      value={{
        messages,
        onlineStaff,
        connectionStatus,
        error,
        clearError: () => setError(null),
        isChatOpen,
        setIsChatOpen,
        drawerView,
        setDrawerView,
        quickNotesActiveCount,
        setQuickNotesActiveCount,
        activeRoomId,
        setActiveRoomId,
        openDirectChatWith,
        lastReadByRoom,
        markRoomRead,
        totalUnreadCount,
        sendMessage,
        acknowledgeMessage,
      }}
    >
      {children}
    </StaffChatContext.Provider>
  );
};

export function useStaffChat() {
  const ctx = useContext(StaffChatContext);
  if (!ctx) {
    throw new Error('useStaffChat must be used within a StaffChatProvider');
  }
  return ctx;
}
