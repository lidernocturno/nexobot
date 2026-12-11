import assert from "node:assert/strict";
import test from "node:test";
import { parseOpenRouter } from "../lib/chat-engine";

test("provider parser preserves split lines, JSON and UTF-8", async () => {
  const source = [
    'data: {"choices":[{"delta":{"content":"Mé"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"xico"}}]}\n\n',
    "data: [DONE]\n\n",
  ].join("");
  const bytes = new TextEncoder().encode(source);
  const splitAt = bytes.indexOf(0xc3) + 1;
  const chunks = [
    bytes.slice(0, 13),
    bytes.slice(13, splitAt),
    bytes.slice(splitAt, splitAt + 7),
    bytes.slice(splitAt + 7),
  ];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  let result = "";
  for await (const delta of parseOpenRouter(stream)) result += delta.text;
  assert.equal(result, "México");
});
