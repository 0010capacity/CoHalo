import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type TypingState = Map<string, Set<string>>;

const TYPING_TIMEOUT_MS = 15_000;

interface MeetingTypingContextValue {
  getTypingAgents: (meetingId: string) => string[];
  setTyping: (meetingId: string, agentId: string, isTyping: boolean) => void;
}

const MeetingTypingContext = createContext<MeetingTypingContextValue | null>(null);

export function MeetingTypingProvider({ children }: { children: ReactNode }) {
  const [typingState, setTypingState] = useState<TypingState>(new Map());
  const timeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const setTyping = useCallback((meetingId: string, agentId: string, isTyping: boolean) => {
    const key = `${meetingId}:${agentId}`;

    const existing = timeoutsRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      timeoutsRef.current.delete(key);
    }

    if (isTyping) {
      const handle = setTimeout(() => {
        timeoutsRef.current.delete(key);
        setTypingState((prev) => {
          const next = new Map(prev);
          const agents = next.get(meetingId);
          if (agents) {
            agents.delete(agentId);
            if (agents.size === 0) next.delete(meetingId);
            else next.set(meetingId, new Set(agents));
          }
          return next;
        });
      }, TYPING_TIMEOUT_MS);
      timeoutsRef.current.set(key, handle);
    }

    setTypingState((prev) => {
      const next = new Map(prev);
      if (isTyping) {
        const agents = new Set(next.get(meetingId) ?? []);
        agents.add(agentId);
        next.set(meetingId, agents);
      } else {
        const agents = next.get(meetingId);
        if (agents) {
          agents.delete(agentId);
          if (agents.size === 0) next.delete(meetingId);
          else next.set(meetingId, new Set(agents));
        }
      }
      return next;
    });
  }, []);

  const getTypingAgents = useCallback(
    (meetingId: string): string[] => {
      return Array.from(typingState.get(meetingId) ?? []);
    },
    [typingState],
  );

  return (
    <MeetingTypingContext.Provider value={{ getTypingAgents, setTyping }}>
      {children}
    </MeetingTypingContext.Provider>
  );
}

export function useMeetingTyping() {
  const ctx = useContext(MeetingTypingContext);
  if (!ctx) throw new Error("useMeetingTyping must be used within MeetingTypingProvider");
  return ctx;
}
