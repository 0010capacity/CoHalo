import { useState, useEffect, useCallback, useRef } from "react";

export interface StreamChunk {
  runId: string;
  chunk: string;
  stream: "stdout" | "stderr";
  ts: string;
}

export interface RunStatusEvent {
  runId: string;
  status: string | null;
  finishedAt: string | null;
  error: string | null;
  ts: string;
}

export interface RunLifecycleEvent {
  runId: string;
  seq: number | null;
  eventType: string | null;
  message: string | null;
  ts: string;
}

export type RunStreamEvent = StreamChunk | RunStatusEvent | RunLifecycleEvent;

/**
 * Hook to subscribe to all stream events (no runId filtering).
 * Events are sourced from Tauri events via LiveUpdatesProvider.
 */
export function useAllRunStreamEvents() {
  const [chunks, setChunks] = useState<StreamChunk[]>([]);
  const [statusEvents, setStatusEvents] = useState<RunStatusEvent[]>([]);
  const [lifecycleEvents, setLifecycleEvents] = useState<RunLifecycleEvent[]>([]);

  useEffect(() => {
    const chunkHandler = (event: CustomEvent<StreamChunk>) => {
      setChunks((prev) => [...prev, event.detail]);
    };

    const statusHandler = (event: CustomEvent<RunStatusEvent>) => {
      setStatusEvents((prev) => [...prev, event.detail]);
    };

    const lifecycleHandler = (event: CustomEvent<RunLifecycleEvent>) => {
      setLifecycleEvents((prev) => [...prev, event.detail]);
    };

    window.addEventListener("run-stream-chunk", chunkHandler as EventListener);
    window.addEventListener("run-status-event", statusHandler as EventListener);
    window.addEventListener("run-event-event", lifecycleHandler as EventListener);

    return () => {
      window.removeEventListener("run-stream-chunk", chunkHandler as EventListener);
      window.removeEventListener("run-status-event", statusHandler as EventListener);
      window.removeEventListener("run-event-event", lifecycleHandler as EventListener);
    };
  }, []);

  return { chunks, statusEvents, lifecycleEvents };
}

/**
 * Hook to subscribe to stream events for a specific run.
 * Events are sourced from Tauri events via LiveUpdatesProvider.
 */
export function useRunStreamEvents(runId: string | null): {
  chunks: StreamChunk[];
  statusEvents: RunStatusEvent[];
  lifecycleEvents: RunLifecycleEvent[];
} {
  const { chunks: allChunks, statusEvents: allStatus, lifecycleEvents: allLifecycle } = useAllRunStreamEvents();

  const filteredChunks = runId ? allChunks.filter((c) => c.runId === runId) : [];
  const filteredStatus = runId ? allStatus.filter((s) => s.runId === runId) : [];
  const filteredLifecycle = runId ? allLifecycle.filter((l) => l.runId === runId) : [];

  return { chunks: filteredChunks, statusEvents: filteredStatus, lifecycleEvents: filteredLifecycle };
}

/**
 * Hook to subscribe to stream chunks for a specific run.
 * Chunks are sourced from Tauri events via LiveUpdatesProvider.
 */
export function useRunStreamChunks(runId: string | null): StreamChunk[] {
  const { chunks } = useRunStreamEvents(runId);
  return chunks;
}
