import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./client";

export interface WritePersonaFileInput {
  workspacePath: string;
  role: string;
  content: string;
}

export interface WritePersonaFileOutput {
  filePath: string;
}

/**
 * Write a persona AGENTS.md file to the workspace.
 * Uses Tauri invoke in desktop mode; returns the file path on success.
 */
export async function writePersonaFile(
  input: WritePersonaFileInput
): Promise<WritePersonaFileOutput> {
  if (!isTauri()) {
    // In server/web mode, persona files are not written client-side.
    // The server may handle persona generation differently.
    return { filePath: "" };
  }

  return invoke<WritePersonaFileOutput>("write_persona_file", {
    input: {
      workspace_path: input.workspacePath,
      role: input.role,
      content: input.content,
    },
  });
}
