import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nexobot-quality-test-"));
process.env.NEXOBOT_DATA_DIR = temp;
delete process.env.OPENROUTER_API_KEY;

test("SQL knowledge includes cafeteria and complete business facts", async () => {
  const { getDb } = await import("../lib/db");
  const { retrieveCatalog } = await import("../lib/catalog");
  const db = getDb();
  assert.ok(db.prepare("SELECT 1 FROM industries WHERE id=?").get("ind-cafes"));
  assert.equal(
    (db.prepare("SELECT count(*) count FROM business_facts").get() as { count: number }).count,
    9
  );
  const sources = retrieveCatalog("cafetería servicios implementación seguridad", 20);
  assert.ok(sources.some((source) => source.id === "ind-cafes"));
  assert.ok(sources.some((source) => source.kind === "business"));
});

test("fallback remembers cafeteria and gives a grounded recommendation", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine("ya te puse", [
    {
      role: "user",
      content: "Hola, quiero un chatbot para una cafetería en México, ¿qué recomiendas?",
    },
    {
      role: "assistant",
      content: "¿En qué tipo de negocio quieres usar el chatbot?",
    },
  ]);
  let response = "";
  for await (const delta of engine.deltas) response += delta.text;
  assert.equal(engine.model, "catalog-fallback");
  assert.equal(engine.provider, "local");
  assert.equal(engine.fallbackUsed, true);
  assert.match(response, /ya me dijiste que es una cafetería/i);
  assert.match(response, /Agente de ventas 24\/7/);
  assert.match(response, /\$79 USD \/ \$1,422 MXN/);
  assert.match(response, /menú, horarios, ubicación/);
  assert.doesNotMatch(response, /qué tipo de negocio/i);
});

test("fallback answers services and implementation from SQL", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine(
    "¿Qué servicios ofrecen y cómo es la implementación?",
    []
  );
  let response = "";
  for await (const delta of engine.deltas) response += delta.text;
  assert.match(response, /chatbots, landing pages, sitios web, apps, scripts, bases de datos/i);
  assert.match(response, /diagnóstico.*diseño de conversación.*pruebas.*lanzamiento/i);
  assert.doesNotMatch(response, /qué tipo de negocio/i);
});

test("fallback answers security and integrations from SQL", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine(
    "¿Cómo manejan seguridad e integraciones?",
    []
  );
  let response = "";
  for await (const delta of engine.deltas) response += delta.text;
  assert.match(response, /sesiones aisladas.*SQL parametrizadas.*consentimiento/i);
  assert.match(response, /mensajería, CRM, formularios, agenda/i);
  assert.doesNotMatch(response, /qué tipo de negocio/i);
});

test("fallback handles a commercial objection from approved SQL", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine("Me parece caro, ¿por qué confiar?", []);
  let response = "";
  for await (const delta of engine.deltas) response += delta.text;
  assert.match(response, /oportunidades.*fuera de horario/i);
  assert.match(response, /sin prometer un retorno específico/i);
});


test("prompt never equates orders with plan conversations", async () => {
  const { buildGroundedPrompt } = await import("../lib/chat-engine");
  const { retrieveCatalog } = await import("../lib/catalog");
  const prompt = buildGroundedPrompt(retrieveCatalog("800 pedidos plan ventas", 14));
  assert.match(prompt, /Nunca equipares pedidos.*con conversaciones/i);
  assert.match(prompt, /unidades distintas/i);
  assert.match(prompt, /conversaciones o contactos mensuales/i);
});

test("current security question keeps its exact source after sales history", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine(
    "¿Cómo manejan seguridad e integraciones?",
    [
      { role: "user", content: "Quiero un chatbot para una cafetería en México" },
      { role: "assistant", content: "¿Cuántos pedidos reciben?" },
      { role: "user", content: "Recibimos 800 pedidos al mes" },
      { role: "assistant", content: "El plan cuesta $1,422 MXN al mes" },
      { role: "user", content: "¿Qué incluye el plan de ventas?" },
      { role: "assistant", content: "Atención y captura de oportunidades 24/7" },
    ]
  );
  assert.ok(engine.sourceIds.includes("biz-security"));
  assert.ok(engine.sourceIds.includes("biz-channels"));
});


test("transactional volume is handled by a deterministic unit guard", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine(
    "Recibimos como 800 pedidos al mes, ¿cuánto cuesta?",
    []
  );
  let response = "";
  for await (const delta of engine.deltas) response += delta.text;
  assert.equal(engine.model, "deterministic-unit-guard");
  assert.equal(engine.provider, "local");
  assert.equal(engine.fallbackUsed, false);
  assert.match(response, /pedidos.*no son lo mismo que conversaciones/i);
  assert.match(response, /conversaciones o contactos mensuales/i);
  assert.doesNotMatch(response, /800 pedidos.*(caben|suficiente)/i);
});

test("security and integrations wording pins both exact sources", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const engine = await createChatEngine(
    "¿Cómo manejan la seguridad de datos y las integraciones?",
    [
      { role: "user", content: "Quiero un chatbot para cafetería" },
      { role: "assistant", content: "El plan de ventas atiende 24/7" },
      { role: "user", content: "¿Cuánto cuesta?" },
      { role: "assistant", content: "Cuesta $1,422 MXN al mes" },
      { role: "user", content: "Recibimos 1000 conversaciones" },
      { role: "assistant", content: "Ese volumen está dentro del límite aprobado" },
    ]
  );
  assert.ok(engine.sourceIds.includes("biz-security"));
  assert.ok(engine.sourceIds.includes("biz-channels"));
});


test("unit guard does not intercept non-quantitative or already comparable input", async () => {
  const { createChatEngine } = await import("../lib/chat-engine");
  const general = await createChatEngine("¿Cómo ayuda el chatbot con pedidos?", []);
  const price = await createChatEngine("¿Cuánto cuesta automatizar pedidos?", []);
  const comparable = await createChatEngine("Recibimos 800 conversaciones al mes", []);
  assert.notEqual(general.model, "deterministic-unit-guard");
  assert.notEqual(price.model, "deterministic-unit-guard");
  assert.notEqual(comparable.model, "deterministic-unit-guard");
});
