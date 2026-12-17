export type Task = { id: string; label: string };
export type Link = { id: string; from: string; to: string };
export type Snapshot = {
  source: 'practice' | 'jira';
  rootKey: string | null;
  revision: number;
  nodes: Task[];
  edges: Link[];
  gaps: string[];
};
export type PanelProps = { snapshot: Snapshot };
export type Result = {
  status: 'acyclic' | 'solved' | 'impossible' | 'limit';
  cycle: string[];
  solutions: { removed: string[]; order: string[] }[];
};
