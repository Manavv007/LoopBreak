import type { Task, Link, Result } from './contracts';
export function analyze(nodes: Task[], edges: Link[], protectedIds?: string[]): Result;
export function cyclicEdgeIds(nodes: Task[], edges: Link[], removedIds?: string[]): string[];
