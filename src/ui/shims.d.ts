declare module '*/core.mjs' {
  export function analyze(
    nodes: { id: string; label: string }[],
    edges: { id: string; from: string; to: string }[],
    protectedIds?: string[],
  ): {
    status: 'acyclic' | 'solved' | 'impossible' | 'limit';
    cycle: string[];
    solutions: { removed: string[]; order: string[] }[];
  };
}

declare module '*/sample.mjs' {
  export const sampleNodes: { id: string; label: string }[];
  export const sampleEdges: { id: string; from: string; to: string }[];
}
