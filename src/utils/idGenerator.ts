import { v4 as uuidv4 } from 'uuid';

/** Generate a RFC-4122 UUID. */
export function generateId(): string {
  return uuidv4();
}

/**
 * Generate a human-readable ticket ID.
 * Format: TKT-<base36-timestamp>-<4-char random>
 * Example: TKT-LR4B2X1A-K3M9
 */
export function generateTicketId(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TKT-${timestamp}-${random}`;
}
