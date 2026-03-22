import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Theme = "light" | "dark" | "system";
type Language = "en" | "ko";

interface NotificationSettings {
  enabled: boolean;
  newIssue: boolean;
  issueAssigned: boolean;
  agentStatus: boolean;
  approvalRequired: boolean;
  chatMention: boolean;
}

interface AppSettings {
  theme: Theme;
  language: Language;
  runInBackground: boolean;
  notifications: NotificationSettings;
}

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (settings: Partial<AppSettings>) => void;
  updateNotificationSettings: (notifications: Partial<NotificationSettings>) => void;
  isLoading: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  language: "en",
  runInBackground: true,
  notifications: {
    enabled: true,
    newIssue: true,
    issueAssigned: true,
    agentStatus: true,
    approvalRequired: true,
    chatMention: true,
  },
};

const SETTINGS_STORAGE_KEY = "cohalo.app-settings";

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

async function loadSettings(): Promise<AppSettings> {
  try {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const stored = await store.get<AppSettings>(SETTINGS_STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...stored };
    }
  } catch {
    // Fallback to localStorage for web
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
      }
    } catch {
      // Ignore
    }
  }
  return DEFAULT_SETTINGS;
}

async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set(SETTINGS_STORAGE_KEY, settings);
    await store.save();
  } catch {
    // Fallback to localStorage for web
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  // Load settings on mount
  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded);
      setIsLoading(false);
    });
  }, []);

  // Apply theme to document
  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      settings.theme === "dark" ||
      (settings.theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
  }, [settings.theme]);

  const updateSettings = useCallback((updates: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...updates };
      saveSettings(next);
      return next;
    });
  }, []);

  const updateNotificationSettings = useCallback(
    (notifications: Partial<NotificationSettings>) => {
      setSettings((prev) => {
        const next = {
          ...prev,
          notifications: { ...prev.notifications, ...notifications },
        };
        saveSettings(next);
        return next;
      });
    },
    []
  );

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      updateNotificationSettings,
      isLoading,
    }),
    [settings, updateSettings, updateNotificationSettings, isLoading]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used within SettingsProvider");
  }
  return ctx;
}
