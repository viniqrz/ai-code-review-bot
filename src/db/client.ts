import { drizzle } from 'drizzle-orm/d1';
import type { D1Database } from '@cloudflare/workers-types';
import * as schema from './schema';

export type Database = ReturnType<typeof createDb>;

/**
 * Create a Drizzle ORM instance for D1
 */
export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

/**
 * Generate a UUID v4
 */
export function generateId(): string {
  return crypto.randomUUID();
}
