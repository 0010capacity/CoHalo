import { useEffect, useCallback } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauri } from "@/lib/utils";

// Re-export for backward compatibility
export { isTauri };

export interface TauriLiveEvent {
  type: string;
  payload: Record<string, unknown>;
}

/**
 * Hook to subscribe to Tauri events for a company
 */
export function useTauriLiveEvents(
  companyId: string | null,
  onEvent: (event: TauriLiveEvent) => void,
) {
  useEffect(() => {
    if (!isTauri() || !companyId) return;

    let unlisten: UnlistenFn | null = null;
    const eventName = `company:${companyId}`;

    const setupListener = async () => {
      try {
        unlisten = await listen<TauriLiveEvent>(eventName, (event) => {
          onEvent(event.payload);
        });
      } catch (error) {
        console.error("Failed to setup Tauri event listener:", error);
      }
    };

    setupListener();

    return () => {
      if (unlisten) {
        unlisten();
      }
    };
  }, [companyId, onEvent]);
}

/**
 * Hook to emit Tauri events (for testing/debugging)
 */
export function useTauriEventEmitter() {
  const emit = useCallback(async (eventName: string, payload: unknown) => {
    if (!isTauri()) {
      console.warn("emitEvent called outside Tauri environment");
      return;
    }

    try {
      const { emit: tauriEmit } = await import("@tauri-apps/api/event");
      await tauriEmit(eventName, payload);
    } catch (error) {
      console.error("Failed to emit Tauri event:", error);
    }
  }, []);

  return { emit };
}
