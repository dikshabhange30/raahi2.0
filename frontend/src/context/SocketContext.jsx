import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import apiClient from '../api/client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

function buildWsUrl(token) {
  const apiBase =
    import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';
  const wsBase = apiBase.replace(/^http/, 'ws');
  return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
}

export function SocketProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [lastEvent, setLastEvent] = useState(null);
  const socketRef = useRef(null);
  const reconnectTimerRef = useRef(null);

  const refreshUnreadNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await apiClient.get('/notifications');
      setUnreadNotifications(res.data.unread_count || 0);
    } catch {
      // Ignore silent fetch errors
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnreadNotifications();
  }, [refreshUnreadNotifications]);

  useEffect(() => {
    if (!isAuthenticated) {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      return;
    }

    let isMounted = true;

    const connect = () => {
      const token = localStorage.getItem('raahi_access_token');
      if (!token || !isMounted) return;

      const ws = new WebSocket(buildWsUrl(token));
      socketRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          setLastEvent({ ...payload, _receivedAt: Date.now() });

          if (payload.type === 'new_notification') {
            setUnreadNotifications((prev) => prev + 1);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      };

      ws.onclose = () => {
        if (isMounted) {
          reconnectTimerRef.current = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [isAuthenticated]);

  return (
    <SocketContext.Provider
      value={{
        unreadNotifications,
        refreshUnreadNotifications,
        lastEvent,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside SocketProvider');
  }
  return ctx;
}