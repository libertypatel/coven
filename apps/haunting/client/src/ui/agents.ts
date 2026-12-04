/** Display metadata per agent: label, avatar icon and CSS color class. */
export interface AgentMeta {
  label: string;
  icon: string;
  cls: string;
}

const AGENTS: Record<string, AgentMeta> = {
  Game_Master: { label: 'Game Master', icon: '🔮', cls: 'agent-gm' },
  Ghost: { label: 'Ghost', icon: '👻', cls: 'agent-ghost' },
  Puzzle_Checker: { label: 'Puzzle Checker', icon: '⚖️', cls: 'agent-checker' },
};

export function agentMeta(id: string): AgentMeta {
  return AGENTS[id] ?? { label: id.replace(/_/g, ' ') || 'Unknown', icon: '🕯️', cls: 'agent-other' };
}
