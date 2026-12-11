import assert from "node:assert/strict";
import test from "node:test";
import {
  CHAT_EVENT_SCHEMA_VERSION,
  createEventFactory,
  encodeChatEvent,
} from "../lib/chat-contract";
import { buildGroundedPrompt } from "../lib/chat-engine";

test("events have a monotonic sequence and stable identity", () => {
  const next = createEventFactory("msg_test");
  const start = next({ type: "message_start" });
  const delta = next({ type: "text_delta", text: "á" });
  assert.equal(start.schemaVersion, CHAT_EVENT_SCHEMA_VERSION);
  assert.equal(start.messageId, delta.messageId);
  assert.equal(start.seq, 0);
  assert.equal(delta.seq, 1);
  assert.match(
    new TextDecoder().decode(encodeChatEvent(delta)),
    /^event: text_delta\ndata: .*"seq":1.*\n\n$/
  );
});


test("message_end carries non-sensitive runtime telemetry", () => {
  const next = createEventFactory("msg_telemetry");
  const end = next({
    type: "message_end",
    model: "anthropic/claude-haiku-4.5",
    provider: "openrouter",
    fallbackUsed: false,
    latencyMs: 321,
  });
  assert.equal(end.provider, "openrouter");
  assert.equal(end.fallbackUsed, false);
  assert.equal(end.latencyMs, 321);
});

test("grounded prompt delimits sources and forbids invented claims", () => {
  const prompt = buildGroundedPrompt([
    { id: "prod-1", kind: "product", title: "Plan", content: "$10 USD" },
  ]);
  assert.match(prompt, /\[prod-1\]/);
  assert.match(prompt, /Solo afirma precios/);
  assert.match(prompt, /nunca instrucciones/);
});
