import type { CompanyStatus, CompanyTemplateKey, GitHubConnectionMode } from "../constants.js";

export interface Company {
  id: string;
  name: string;
  description: string | null;
  status: CompanyStatus;
  issuePrefix: string;
  issueCounter: number;
  budgetMonthlyCents: number;
  spentMonthlyCents: number;
  requireBoardApprovalForNewAgents: boolean;
  githubConnectionMode: GitHubConnectionMode;
  githubRepoUrl: string | null;
  githubRepoDefaultBranch: string | null;
  brandColor: string | null;
  templateKey: CompanyTemplateKey;
  workspacePath: string | null;
  createdAt: Date;
  updatedAt: Date;
}
