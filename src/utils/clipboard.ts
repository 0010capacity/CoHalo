/**
 * Clipboard utilities for enhanced copy functionality
 */

/**
 * Copy text to clipboard
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      // Fallback for non-secure contexts
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand("copy");
      document.body.removeChild(textarea);
      return success;
    }
  } catch (error) {
    console.error("Failed to copy to clipboard:", error);
    return false;
  }
}

/**
 * Copy issue ID in short format (e.g., #123)
 */
export async function copyIssueId(issueId: string, issueNumber: number): Promise<boolean> {
  return copyToClipboard(`#${issueNumber}`);
}

/**
 * Copy issue ID with prefix (e.g., PROJ-123)
 */
export async function copyIssueIdWithPrefix(issueId: string, issueNumber: number, companyPrefix: string): Promise<boolean> {
  return copyToClipboard(`${companyPrefix.toUpperCase()}-${issueNumber}`);
}

/**
 * Copy issue link in Cohalo URL format
 */
export async function copyIssueLink(issueId: string, companyPrefix: string): Promise<boolean> {
  return copyToClipboard(`cohalo://${companyPrefix}/issue/${issueId}`);
}

/**
 * Copy issue as markdown format
 */
export async function copyIssueMarkdown(
  issueId: string,
  issueNumber: number,
  title: string,
  companyPrefix: string
): Promise<boolean> {
  const markdown = `[#${issueNumber}] ${title} (${companyPrefix.toUpperCase()}-${issueNumber})`;
  return copyToClipboard(markdown);
}

/**
 * Copy agent ID
 */
export async function copyAgentId(agentId: string): Promise<boolean> {
  return copyToClipboard(agentId);
}

/**
 * Copy text with a label (e.g., "Email: user@example.com")
 */
export async function copyWithLabel(label: string, value: string): Promise<boolean> {
  return copyToClipboard(`${label}: ${value}`);
}

/**
 * Copy project ID
 */
export async function copyProjectId(projectId: string): Promise<boolean> {
  return copyToClipboard(projectId);
}
