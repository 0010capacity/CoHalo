function normalizeName(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function resolveMentionedAgentIds(input: {
  content: string;
  participants: Array<{ agentId: string | null }>;
  agents: Array<{ id: string; name: string }>;
}): string[] {
  const normalizedContent = normalizeName(input.content);
  if (!normalizedContent.includes("@")) return [];

  const participantSet = new Set(
    input.participants
      .map((p) => p.agentId)
      .filter((id): id is string => Boolean(id)),
  );

  const mentioned = new Set<string>();
  for (const agent of input.agents) {
    if (!participantSet.has(agent.id)) continue;
    const normalizedAgentName = normalizeName(agent.name);
    if (!normalizedAgentName) continue;
    if (normalizedContent.includes(`@${normalizedAgentName}`)) {
      mentioned.add(agent.id);
    }
  }

  return [...mentioned];
}
