import { useEffect } from "react";
import { useDialog } from "@/context/DialogContext";

/**
 * Hook to handle global shortcuts from the Tauri backend
 * Listens for shortcut events emitted by the backend and triggers appropriate actions
 */
export function useGlobalShortcuts() {
  const { openNewIssue, openNewAgent, openAppSettings } = useDialog();

  useEffect(() => {
    // Command Palette shortcut
    const handleCommandPalette = () => {
      // Dispatch keyboard event to open command palette
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
    };

    // New Issue shortcut
    const handleNewIssue = () => {
      openNewIssue();
    };

    // Settings shortcut
    const handleSettings = () => {
      openAppSettings();
    };

    // New Agent shortcut
    const handleNewAgent = () => {
      openNewAgent();
    };

    // Tray new issue event
    const handleTrayNewIssue = () => {
      openNewIssue();
    };

    // Add event listeners
    window.addEventListener("shortcut:command-palette", handleCommandPalette);
    window.addEventListener("shortcut:new-issue", handleNewIssue);
    window.addEventListener("shortcut:settings", handleSettings);
    window.addEventListener("shortcut:new-agent", handleNewAgent);
    window.addEventListener("tray:new-issue", handleTrayNewIssue);

    // Cleanup
    return () => {
      window.removeEventListener("shortcut:command-palette", handleCommandPalette);
      window.removeEventListener("shortcut:new-issue", handleNewIssue);
      window.removeEventListener("shortcut:settings", handleSettings);
      window.removeEventListener("shortcut:new-agent", handleNewAgent);
      window.removeEventListener("tray:new-issue", handleTrayNewIssue);
    };
  }, [openNewIssue, openNewAgent, openAppSettings]);
}
