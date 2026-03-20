import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Building2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  COMPANY_GENRES,
  type CompanyGenreKey,
  type CompanyGenre,
} from "@/lib/company-genres";

interface CompanyGenreSelectorProps {
  value: CompanyGenreKey | null;
  onChange: (genreKey: CompanyGenreKey | null) => void;
  className?: string;
}

export function CompanyGenreSelector({
  value,
  onChange,
  className,
}: CompanyGenreSelectorProps) {
  const { i18n } = useTranslation();
  const isKorean = i18n.language === "ko";

  const selectedGenre = value ? COMPANY_GENRES.find((g) => g.key === value) : null;

  const getLabel = (genre: CompanyGenre) =>
    isKorean ? genre.labelKo : genre.labelEn;

  const getDescription = (genre: CompanyGenre) =>
    isKorean ? genre.descriptionKo : genre.descriptionEn;

  return (
    <Select
      value={value ?? "none"}
      onValueChange={(newValue) => {
        onChange(newValue === "none" ? null : (newValue as CompanyGenreKey));
      }}
    >
      <SelectTrigger className={cn("w-full", className)}>
        <SelectValue placeholder="회사 도메인 선택">
          {selectedGenre && (
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <span>{getLabel(selectedGenre)}</span>
            </div>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-[300px]">
        <SelectItem value="none">
          <span className="text-muted-foreground">선택 안 함</span>
        </SelectItem>
        {COMPANY_GENRES.map((genre) => (
          <SelectItem key={genre.key} value={genre.key}>
            <div className="flex flex-col gap-0.5 py-1">
              <span className="font-medium">{getLabel(genre)}</span>
              <span className="text-xs text-muted-foreground">
                {getDescription(genre)}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
