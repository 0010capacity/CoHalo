import type { AgentRole } from "../shared/constants.js";
import { generateCeoPersona } from "./ceo.js";
import { generateSecretaryPersona } from "./secretary.js";
import { generateEngineerPersona } from "./engineer.js";

export interface PersonaContext {
  companyName: string;
  workspacePath: string;
  priorities: string[];
}

type PersonaGenerator = (ctx: PersonaContext) => string;

const PERSONA_GENERATORS: Partial<Record<AgentRole, PersonaGenerator>> = {
  ceo: generateCeoPersona,
  secretary: generateSecretaryPersona,
  engineer: generateEngineerPersona,
};

/**
 * Generate persona content for a given role with company context.
 * Returns null if no persona generator exists for the role.
 */
export function generatePersonaContent(
  role: AgentRole,
  context: PersonaContext
): string | null {
  const generator = PERSONA_GENERATORS[role];
  return generator ? generator(context) : null;
}

/**
 * Check if a persona generator exists for the given role.
 */
export function hasPersonaForRole(role: AgentRole): boolean {
  return role in PERSONA_GENERATORS;
}

export { generateCeoPersona, generateSecretaryPersona, generateEngineerPersona };
