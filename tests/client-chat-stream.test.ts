import assert from "node:assert/strict";
import test from "node:test";
import { ClientChatStream } from "../lib/client-chat-stream";

const event = (type: string, seq: number, messageId = "msg-1", text?: string) =>
  `event: ${type}\ndata: ${JSON.stringify({ type, seq, messageId, text })}\n`;

test("accepts a complete monotonic stream", () => {
  const stream = new ClientChatStream();
  stream.consume(event("message_start", 0));
  assert.deepEqual(stream.consume(event("text_delta", 1, "msg-1", "Hola")), { delta: "Hola" });
  assert.deepEqual(stream.consume(event("message_end", 2, "msg-1", "Hola")), { completedText: "Hola" });
  assert.doesNotThrow(() => stream.finish());
});

test("rejects a sequence gap", () => {
  const stream = new ClientChatStream();
  stream.consume(event("message_start", 0));
  assert.throws(() => stream.consume(event("text_delta", 2, "msg-1", "perdido")), /perdió una parte/);
});

test("rejects a changed message identity", () => {
  const stream = new ClientChatStream();
  stream.consume(event("message_start", 0));
  assert.throws(() => stream.consume(event("text_delta", 1, "msg-2", "otro")), /cambió de identidad/);
});

test("rejects premature EOF", () => {
  const stream = new ClientChatStream();
  stream.consume(event("message_start", 0));
  stream.consume(event("text_delta", 1, "msg-1", "incompleto"));
  assert.throws(() => stream.finish(), /antes de completarse/);
});
