export const CHAT_EVENT_SCHEMA_VERSION = 1 as const;

export type ChatEventType =
  | "message_start"
  | "text_delta"
  | "message_end"
  | "error";

export type ChatEvent = {
  schemaVersion: typeof CHAT_EVENT_SCHEMA_VERSION;
  messageId: string;
  seq: number;
  type: ChatEventType;
  text?: string;
  sourceIds?: string[];
  model?: string;
  provider?: "openrouter" | "local" | "replay";
  fallbackUsed?: boolean;
  latencyMs?: number;
  code?: string;
  recoverable?: boolean;
};

export function encodeChatEvent(event: ChatEvent): Uint8Array {
  return new TextEncoder().encode(
    `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
  );
}

export function createEventFactory(messageId: string) {
  let seq = 0;
  return (
    event: Omit<ChatEvent, "schemaVersion" | "messageId" | "seq">
  ): ChatEvent => ({
    schemaVersion: CHAT_EVENT_SCHEMA_VERSION,
    messageId,
    seq: seq++,
    ...event,
  });
}
