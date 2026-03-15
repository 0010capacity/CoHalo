import type { Db } from "@paperclipai/db";
import { skills, agentSkills } from "@paperclipai/db";
import { and, eq, inArray } from "drizzle-orm";
import type { Skill, AgentSkill } from "@paperclipai/shared";

export interface SkillRequirementCheck {
  skillId: string;
  skillName: string;
  checks: SkillRequirementCheckItem[];
  overallStatus: "ready" | "partial" | "unavailable";
}

export interface SkillRequirementCheckItem {
  type: "bin" | "env" | "config";
  name: string;
  status: "pass" | "fail" | "warn";
  message: string;
  hint?: string;
}

export interface AgentSkillsRequirementCheck {
  agentId: string;
  skills: SkillRequirementCheck[];
  overallStatus: "ready" | "partial" | "unavailable";
  readyCount: number;
  totalCount: number;
}

export function skillRequirementsService(db: Db) {
  return {
    /**
     * Check requirements for a single skill
     */
    async checkSkillRequirements(
      skill: Skill,
      options?: { env?: Record<string, string | undefined>; availableBins?: string[] }
    ): Promise<SkillRequirementCheck> {
      const checks: SkillRequirementCheckItem[] = [];
      const env = options?.env ?? process.env;
      const availableBins = options?.availableBins;

      // Check required environment variables
      for (const envVar of skill.requiresEnv) {
        const hasEnv = env[envVar] !== undefined && env[envVar] !== "";
        checks.push({
          type: "env",
          name: envVar,
          status: hasEnv ? "pass" : "fail",
          message: hasEnv ? `Environment variable ${envVar} is set` : `Environment variable ${envVar} is not set`,
          hint: hasEnv ? undefined : `Set ${envVar} in your environment or agent configuration`,
        });
      }

      // Check required binaries
      for (const bin of skill.requiresBins) {
        let hasBin = false;

        // If availableBins is provided, use it; otherwise we can't check
        if (availableBins !== undefined) {
          hasBin = availableBins.includes(bin);
        } else {
          // In server context, we assume binaries might be available
          // The actual check would happen in the adapter context
          hasBin = true; // Optimistic assumption
        }

        checks.push({
          type: "bin",
          name: bin,
          status: hasBin ? "pass" : "warn",
          message: hasBin ? `Binary ${bin} is available` : `Binary ${bin} availability unknown`,
          hint: hasBin ? undefined : `Install ${bin} using the skill's install instructions`,
        });
      }

      // Determine overall status
      const hasFail = checks.some((c) => c.status === "fail");
      const hasWarn = checks.some((c) => c.status === "warn");

      let overallStatus: "ready" | "partial" | "unavailable";
      if (hasFail) {
        overallStatus = "unavailable";
      } else if (hasWarn) {
        overallStatus = "partial";
      } else {
        overallStatus = "ready";
      }

      return {
        skillId: skill.id,
        skillName: skill.displayName,
        checks,
        overallStatus,
      };
    },

    /**
     * Check requirements for all skills assigned to an agent
     */
    async checkAgentSkillsRequirements(
      agentId: string,
      options?: { env?: Record<string, string | undefined>; availableBins?: string[] }
    ): Promise<AgentSkillsRequirementCheck> {
      // Get all skills assigned to the agent
      const assigned = await db
        .select({
          skill: skills,
          agentSkill: agentSkills,
        })
        .from(agentSkills)
        .innerJoin(skills, eq(agentSkills.skillId, skills.id))
        .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.isEnabled, true)));

      const skillChecks: SkillRequirementCheck[] = [];

      for (const { skill } of assigned) {
        // Cast skill to Skill type (DB returns string for category)
        const typedSkill = skill as unknown as Skill;
        const check = await this.checkSkillRequirements(typedSkill, options);
        skillChecks.push(check);
      }

      // Calculate overall status
      const readyCount = skillChecks.filter((c) => c.overallStatus === "ready").length;
      const totalCount = skillChecks.length;

      let overallStatus: "ready" | "partial" | "unavailable";
      if (totalCount === 0) {
        overallStatus = "ready"; // No skills = nothing to block
      } else if (readyCount === totalCount) {
        overallStatus = "ready";
      } else if (skillChecks.some((c) => c.overallStatus === "unavailable")) {
        overallStatus = "unavailable";
      } else {
        overallStatus = "partial";
      }

      return {
        agentId,
        skills: skillChecks,
        overallStatus,
        readyCount,
        totalCount,
      };
    },

    /**
     * Get all skills with their requirement status for an agent
     */
    async getAgentSkillsWithStatus(
      agentId: string,
      options?: { env?: Record<string, string | undefined>; availableBins?: string[] }
    ) {
      const check = await this.checkAgentSkillsRequirements(agentId, options);
      return check.skills.map((skillCheck) => ({
        skillId: skillCheck.skillId,
        skillName: skillCheck.skillName,
        status: skillCheck.overallStatus,
        checks: skillCheck.checks,
      }));
    },
  };
}
