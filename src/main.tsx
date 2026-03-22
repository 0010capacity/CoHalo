import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "@/lib/router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { CompanyProvider } from "./context/CompanyContext";
import { LiveUpdatesProvider } from "./context/LiveUpdatesProvider";
import { BreadcrumbProvider } from "./context/BreadcrumbContext";
import { PanelProvider } from "./context/PanelContext";
import { SidebarProvider } from "./context/SidebarContext";
import { DialogProvider } from "./context/DialogContext";
import { ToastProvider } from "./context/ToastContext";
import { ThemeProvider } from "./context/ThemeContext";
import { MeetingTypingProvider } from "./context/MeetingTypingContext";
import { SettingsProvider } from "./context/SettingsContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@mdxeditor/editor/style.css";
import "./index.css";
import "./lib/i18n";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<div className="flex items-center justify-center h-screen text-sm text-muted-foreground">Loading...</div>}>
        <ThemeProvider>
        <CompanyProvider>
          <SettingsProvider>
            <ToastProvider>
              <MeetingTypingProvider>
                <LiveUpdatesProvider>
                  <BrowserRouter>
                    <TooltipProvider>
                      <BreadcrumbProvider>
                        <SidebarProvider>
                          <PanelProvider>
                            <DialogProvider>
                              <App />
                            </DialogProvider>
                          </PanelProvider>
                        </SidebarProvider>
                      </BreadcrumbProvider>
                    </TooltipProvider>
                  </BrowserRouter>
                </LiveUpdatesProvider>
              </MeetingTypingProvider>
            </ToastProvider>
          </SettingsProvider>
        </CompanyProvider>
        </ThemeProvider>
      </Suspense>
    </QueryClientProvider>
  </StrictMode>
);
