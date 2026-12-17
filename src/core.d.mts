import type { Task, Link, Result } from './contracts';
export function analyze(nodes: Task[], edges: Link[], protectedIds?: string[]): Result;
