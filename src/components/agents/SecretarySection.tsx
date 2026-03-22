import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { agentsApi } from "@/api/agents";
import { queryKeys } from "@/lib/queryKeys";
import { InlineEditor } from "../InlineEditor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface SecretarySectionProps {
  agentId: string;
  companyId?: string;
  metadata?: {
    secretary?: {
      tone?: string;
      language?: string;
    };
  };
  currentName: string;
}

const TONE_OPTIONS = [
  { value: "friendly", label: "Friendly" },
  { value: "neutral", label: "Neutral" },
  { value: "formal", label: "Formal" },
];

const LANGUAGE_OPTIONS = [
  { value: "ko", label: "Korean (한국어)" },
  { value: "en", label: "English" },
  { value: "ja", label: "Japanese (日本語)" },
  { value: "zh", label: "Chinese (中文)" },
  { value: "es", label: "Spanish (Español)" },
  { value: "fr", label: "French (Français)" },
  { value: "de", label: "German (Deutsch)" },
];

export function SecretarySection({
  agentId,
  companyId,
  metadata,
  currentName,
}: SecretarySectionProps) {
  const { t } = useTranslation("components");
  const queryClient = useQueryClient();

  const secretarySettings = metadata?.secretary;
  const currentTone = secretarySettings?.tone ?? "friendly";
  const currentLanguage = secretarySettings?.language ?? "ko";

  const updateSecretaryMutation = useMutation({
    mutationFn: (data: { name?: string; tone?: string; language?: string }) =>
      agentsApi.updateSecretarySettings(agentId, data, companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agentId) });
      if (companyId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
      }
    },
  });

  const handleSaveName = (name: string) => {
    updateSecretaryMutation.mutate({ name });
  };

  const handleToneChange = (tone: string) => {
    updateSecretaryMutation.mutate({ tone });
  };

  const handleLanguageChange = (language: string) => {
    updateSecretaryMutation.mutate({ language });
  };

  const isPending = updateSecretaryMutation.isPending;

  return (
    <section className="rounded-lg border border-border p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-medium text-muted-foreground">Secretary Settings</h3>
        {isPending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      <div className="space-y-4">
        {/* Name */}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Name</label>
          <InlineEditor
            value={currentName}
            onSave={handleSaveName}
            className="text-lg font-semibold"
            placeholder="Secretary name"
          />
        </div>

        {/* Tone Selector */}
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">Tone</label>
          <div className="flex rounded-md border border-border overflow-hidden">
            {TONE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleToneChange(option.value)}
                disabled={isPending}
                className={cn(
                  "flex-1 px-3 py-2 text-sm transition-colors",
                  "hover:bg-accent/50 disabled:opacity-50 disabled:cursor-not-allowed",
                  currentTone === option.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-background"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Language Selector */}
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">Language</label>
          <Select value={currentLanguage} onValueChange={handleLanguageChange} disabled={isPending}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANGUAGE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  );
}
