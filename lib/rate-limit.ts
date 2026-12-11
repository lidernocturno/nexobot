import { checkPersistentRateLimit } from "./db";

const MINUTE = 60_000;

export function limitSessionCreation() {
  // A global demo bucket is safer than trusting client-controlled forwarding headers.
  return checkPersistentRateLimit("session:create:global", 30, MINUTE);
}

export function limitChat(sessionId: string) {
  return checkPersistentRateLimit(`chat:${sessionId}`, 12, MINUTE);
}

export function limitLead(sessionId: string) {
  return checkPersistentRateLimit(`lead:${sessionId}`, 5, 60 * MINUTE);
}
