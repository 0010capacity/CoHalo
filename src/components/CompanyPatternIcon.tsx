import { useMemo } from "react";
import { cn } from "../lib/utils";

interface CompanyPatternIconProps {
  companyName: string;
  brandColor?: string | null;
  className?: string;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }

  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHue(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}

function getCompanyGradient(seed: string, brandColor?: string | null): { from: string; to: string } {
  const hash = hashString(seed);
  const hue = brandColor ? hexToHue(brandColor) : (hash % 360);

  // Subtle gradient: slightly darker to slightly lighter
  const from = hslToHex(hue, 65, 45);
  const to = hslToHex(hue, 55, 55);

  return { from, to };
}

function getAcronym(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "??";
  if (trimmed.length === 1) return trimmed.toUpperCase();
  return trimmed.slice(0, 2).toUpperCase();
}

export function CompanyPatternIcon({ companyName, brandColor, className }: CompanyPatternIconProps) {
  const acronym = getAcronym(companyName);
  const gradient = useMemo(
    () => getCompanyGradient(companyName.trim().toLowerCase(), brandColor),
    [companyName, brandColor],
  );

  return (
    <div
      className={cn(
        "relative flex items-center justify-center w-11 h-11 text-sm font-semibold text-white overflow-hidden select-none",
        className,
      )}
      style={{
        background: `linear-gradient(135deg, ${gradient.from} 0%, ${gradient.to} 100%)`,
      }}
    >
      <span className="relative z-10 tracking-tight">
        {acronym}
      </span>
    </div>
  );
}
