import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircle, X, Bot } from "lucide-react";
import { useLocation } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ChatPanel } from "./chat/ChatPanel";
import { useCompany } from "../context/CompanyContext";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function FloatingChat() {
  const { t } = useTranslation("components");
  const { selectedCompanyId } = useCompany();
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  // 채팅 페이지와 회의 페이지에서는 FloatingChat 숨기기
  const isChatPage = location.pathname.includes("/chat");
  const isMeetingPage = location.pathname.includes("/meetings");
  if (!selectedCompanyId || isChatPage || isMeetingPage) return null;

  return (
    <div className="fixed bottom-20 right-4 z-40">
      {isOpen && (
        <div className="absolute bottom-12 right-0 h-[480px] w-[360px] overflow-hidden rounded-xl border border-border bg-background shadow-xl animate-in slide-in-from-bottom-3 fade-in duration-150">
          <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-3.5 w-3.5 text-primary" />
              </div>
              <span className="text-sm font-medium">{t("chat.assistant")}</span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsOpen(false)}
              aria-label={t("chat.close_chat")}
              className="h-6 w-6"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="h-[calc(100%-44px)]">
            <ChatPanel companyId={selectedCompanyId} showHeader={false} />
          </div>
        </div>
      )}

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              onClick={() => setIsOpen(!isOpen)}
              size="icon"
              className={cn(
                "h-10 w-10 rounded-full shadow-md transition-all duration-200",
                isOpen && "rotate-0"
              )}
              aria-label={isOpen ? t("chat.close_chat") : t("chat.open_chat")}
            >
              {isOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <MessageCircle className="h-4 w-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">
            {isOpen ? t("chat.close_chat") : t("chat.open_chat")}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
