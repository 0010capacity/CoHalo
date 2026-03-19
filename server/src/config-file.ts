import fs from "node:fs";
import { cohaloConfigSchema, type CoHaloConfig } from "@cohalo/shared";
import { resolveCohaloConfigPath } from "./paths.js";

export function readConfigFile(): CoHaloConfig | null {
  const configPath = resolveCohaloConfigPath();

  if (!fs.existsSync(configPath)) return null;

  try {
    const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    return cohaloConfigSchema.parse(raw);
  } catch {
    return null;
  }
}
