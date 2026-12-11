import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import contentPack from "../content/content-pack.json";

const DATA_DIR = process.env.NEXOBOT_DATA_DIR || path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "nexobot.db");

declare global {
  var __nexobotDb: Database.Database | undefined;
}

function createDb(): Database.Database {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS catalog_versions (
      id TEXT PRIMARY KEY,
      published_at TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_catalog
      ON catalog_versions(active) WHERE active = 1;
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES catalog_versions(id),
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      summary TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('available','coming_soon')),
      UNIQUE(version_id, slug)
    );
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id),
      name TEXT NOT NULL,
      price_usd_cents INTEGER,
      price_mxn_cents INTEGER,
      billing_period TEXT NOT NULL,
      limits_text TEXT NOT NULL,
      cta TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS industries (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      problem TEXT NOT NULL,
      outcome TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS product_industries (
      product_id TEXT NOT NULL REFERENCES products(id),
      industry_id TEXT NOT NULL REFERENCES industries(id),
      use_case TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(product_id, industry_id)
    );
    CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES catalog_versions(id),
      product_id TEXT REFERENCES products(id),
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS objections (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES catalog_versions(id),
      product_id TEXT REFERENCES products(id),
      objection TEXT NOT NULL,
      response TEXT NOT NULL,
      evidence TEXT NOT NULL,
      cta TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS business_facts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS content_guardrails (
      id TEXT PRIMARY KEY,
      rule TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS adversarial_content_tests (
      id TEXT PRIMARY KEY,
      input TEXT NOT NULL,
      expected TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL,
      catalog_version_id TEXT NOT NULL REFERENCES catalog_versions(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      client_message_id TEXT,
      response_to TEXT REFERENCES messages(id),
      role TEXT NOT NULL CHECK(role IN ('user','assistant')),
      content TEXT NOT NULL,
      source_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      UNIQUE(conversation_id, client_message_id)
    );
    CREATE INDEX IF NOT EXISTS messages_conversation_created
      ON messages(conversation_id, created_at);
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      name TEXT,
      company TEXT,
      contact TEXT,
      need_summary TEXT NOT NULL,
      consent INTEGER NOT NULL CHECK(consent = 1),
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL,
      UNIQUE(conversation_id, idempotency_key)
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);
  migrateLeadIdempotency(db);
  seedCatalog(db);
  seedBusinessKnowledge(db);
  seedEditorialContent(db);
  return db;
}

function migrateLeadIdempotency(db: Database.Database): void {
  const migration = "leads-idempotency-v2";
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  if (db.prepare("SELECT 1 FROM schema_migrations WHERE id=?").get(migration)) return;
  const definition = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='leads'").get() as { sql: string } | undefined;
  const legacy = definition?.sql.includes("idempotency_key TEXT UNIQUE NOT NULL");
  db.transaction(() => {
    if (legacy) {
      db.exec(`
        ALTER TABLE leads RENAME TO leads_legacy;
        CREATE TABLE leads (
          id TEXT PRIMARY KEY,
          idempotency_key TEXT NOT NULL,
          conversation_id TEXT NOT NULL REFERENCES conversations(id),
          name TEXT, company TEXT, contact TEXT,
          need_summary TEXT NOT NULL,
          consent INTEGER NOT NULL CHECK(consent = 1),
          status TEXT NOT NULL DEFAULT 'new',
          created_at TEXT NOT NULL,
          UNIQUE(conversation_id, idempotency_key)
        );
        INSERT INTO leads SELECT * FROM leads_legacy;
        DROP TABLE leads_legacy;
      `);
    }
    db.prepare("INSERT INTO schema_migrations (id,applied_at) VALUES (?,?)")
      .run(migration, new Date().toISOString());
  })();
}

function seedCatalog(db: Database.Database): void {
  if (db.prepare("SELECT id FROM catalog_versions WHERE active = 1").get()) return;
  const seed = db.transaction(() => {
    db.prepare(
      "INSERT INTO catalog_versions (id,published_at,active) VALUES (?,?,1)"
    ).run("catalog-v1", new Date().toISOString());
    const insertProduct = db.prepare(
      "INSERT INTO products (id,version_id,slug,name,summary,description,status) VALUES (?,?,?,?,?,?,?)"
    );
    const insertPlan = db.prepare(
      "INSERT INTO plans (id,product_id,name,price_usd_cents,price_mxn_cents,billing_period,limits_text,cta) VALUES (?,?,?,?,?,?,?,?)"
    );
    const products = [
      ["prod-sales", "ventas-24-7", "Agente de ventas 24/7", "Atiende, califica y guía prospectos a cualquier hora.", "Chatbot consultivo para responder dudas aprobadas, descubrir necesidades y capturar prospectos con consentimiento.", "available", "plan-sales", "Ventas", 7900, 142200, "Hasta 3,000 conversaciones mensuales", "Solicitar demo"],
      ["prod-support", "soporte-inteligente", "Soporte inteligente", "Resuelve preguntas frecuentes y escala lo que requiere atención humana.", "Asistente basado en catálogo, políticas y respuestas verificadas del negocio.", "available", "plan-support", "Soporte", 5900, 106200, "Hasta 2,000 conversaciones mensuales", "Ver ejemplo"],
      ["prod-automation", "automatizacion-operativa", "Automatización operativa", "Conecta formularios, avisos y tareas repetitivas.", "Flujos a medida para reducir captura manual y mantener trazabilidad; las integraciones exactas se cotizan después del diagnóstico.", "available", "plan-automation", "Automatización", 14900, 268200, "Diagnóstico e implementación inicial incluidos", "Pedir diagnóstico"],
      ["prod-custom", "solucion-a-medida", "Solución a medida", "Web, app o agente adaptado al proceso del cliente.", "Diseño e implementación por alcance para necesidades que no encajan en un paquete estándar.", "available", "plan-custom", "A medida", null, null, "Precio sujeto al alcance aprobado", "Solicitar cotización"],
    ] as const;
    for (const p of products) {
      insertProduct.run(p[0], "catalog-v1", p[1], p[2], p[3], p[4], p[5]);
      insertPlan.run(p[6], p[0], p[7], p[8], p[9], "monthly", p[10], p[11]);
    }
    const insertIndustry = db.prepare(
      "INSERT INTO industries (id,slug,name,problem,outcome) VALUES (?,?,?,?,?)"
    );
    const industries = [
      ["ind-restaurants", "restaurantes", "Restaurantes", "Consultas repetidas sobre menú, horarios y reservaciones.", "Atención consistente y captura ordenada de solicitudes."],
      ["ind-clinics", "clinicas", "Clínicas", "Recepción saturada con preguntas administrativas.", "Orientación administrativa continua sin manejar diagnósticos ni datos clínicos."],
      ["ind-realestate", "inmobiliarias", "Inmobiliarias", "Prospectos sin calificar fuera de horario.", "Calificación inicial y seguimiento de interés por propiedad."],
      ["ind-ecommerce", "ecommerce", "Comercio electrónico", "Dudas de catálogo y compra que frenan conversiones.", "Respuestas aprobadas y guía al producto adecuado."],
      ["ind-services", "servicios", "Servicios profesionales", "Cotizaciones y preguntas dispersas.", "Descubrimiento estructurado y captura de prospectos."],
    ] as const;
    for (const row of industries) insertIndustry.run(...row);
    const link = db.prepare(
      "INSERT INTO product_industries (product_id,industry_id,use_case,priority) VALUES (?,?,?,?)"
    );
    for (const industry of industries) {
      link.run("prod-sales", industry[0], `Atención comercial para ${industry[2].toLowerCase()}.`, 10);
      link.run("prod-support", industry[0], `FAQ y escalamiento para ${industry[2].toLowerCase()}.`, 8);
    }
    const faq = db.prepare(
      "INSERT INTO faqs (id,version_id,product_id,question,answer,priority) VALUES (?,?,?,?,?,?)"
    );
    faq.run("faq-human", "catalog-v1", "prod-sales", "¿Reemplaza a una persona?", "No. Amplía la cobertura para preguntas repetitivas y captura inicial; los casos sensibles, ambiguos o de alto valor se escalan a una persona.", 10);
    faq.run("faq-hours", "catalog-v1", "prod-sales", "¿Puede atender fuera de horario?", "Sí, puede responder y capturar solicitudes las 24 horas, sujeto a disponibilidad del servicio y a los límites del plan.", 9);
    faq.run("faq-time", "catalog-v1", null, "¿Cuánto tarda?", "Una demo puede prepararse tras el diagnóstico. La fecha de producción depende del alcance e integraciones aprobadas.", 7);
    const objection = db.prepare(
      "INSERT INTO objections (id,version_id,product_id,objection,response,evidence,cta) VALUES (?,?,?,?,?,?,?)"
    );
    objection.run("obj-price", "catalog-v1", "prod-sales", "Es caro", "Compare el costo con las oportunidades que hoy llegan fuera de horario y con el tiempo dedicado a preguntas repetitivas. Podemos empezar por el flujo de mayor impacto sin prometer un retorno específico.", "Cobertura continua y límites visibles del plan.", "Solicitar demo");
    objection.run("obj-trust", "catalog-v1", null, "Puede inventar", "El asistente responde desde catálogo y políticas aprobadas; si falta información, se abstiene y escala. Aun así requiere revisión y monitoreo como cualquier sistema automatizado.", "Fuentes internas versionadas y fallback controlado.", "Ver demostración");
  });
  seed();
}

function seedBusinessKnowledge(db: Database.Database): void {
  const insertIndustry = db.prepare(
    "INSERT OR IGNORE INTO industries (id,slug,name,problem,outcome) VALUES (?,?,?,?,?)"
  );
  insertIndustry.run(
    "ind-cafes", "cafeterias", "Cafeterías",
    "Consultas repetidas sobre menú, horarios, ubicación, pedidos, reservaciones y eventos.",
    "Atención 24/7 que responde información aprobada, califica pedidos o eventos y captura prospectos con contexto."
  );
  const link = db.prepare(
    "INSERT OR IGNORE INTO product_industries (product_id,industry_id,use_case,priority) VALUES (?,?,?,?)"
  );
  link.run("prod-sales", "ind-cafes", "Convierte consultas de menú, eventos y reservaciones en oportunidades atendidas aun fuera de horario.", 20);
  link.run("prod-support", "ind-cafes", "Responde horarios, ubicación, menú y políticas; escala excepciones a una persona.", 18);

  const fact = db.prepare(
    "INSERT OR IGNORE INTO business_facts (id,title,content,priority) VALUES (?,?,?,?)"
  );
  const facts = [
    ["biz-services", "Servicios", "NexoBot AI ofrece agentes de ventas 24/7, soporte inteligente, automatización operativa y soluciones a medida: chatbots, landing pages, sitios web, apps, scripts, bases de datos e integraciones. Imagen, video y bots especializados se cotizan según alcance.", 20],
    ["biz-process", "Proceso de implementación", "El proceso incluye diagnóstico, definición de fuentes aprobadas, diseño de conversación, integración, pruebas, lanzamiento y mejora. Una demo se agenda primero; la fecha final depende del alcance.", 18],
    ["biz-channels", "Canales e integraciones", "Puede adaptarse a web y, tras validar alcance, a mensajería, CRM, formularios, agenda, notificaciones y sistemas internos. No se promete una integración hasta confirmarla.", 17],
    ["biz-human", "Chatbot frente a atención humana", "El chatbot mantiene cobertura 24/7, consistencia y respuesta inmediata para tareas repetitivas. Una persona aporta criterio y empatía en excepciones; la propuesta combina automatización con escalamiento humano, no promete reemplazo absoluto.", 16],
    ["biz-security", "Datos y seguridad", "Trabaja con información aprobada, sesiones aisladas, consultas SQL parametrizadas y captura de contacto solo con consentimiento. No solicita contraseñas ni datos personales innecesarios.", 15],
    ["biz-sales", "Método comercial", "Primero identifica giro, problema, volumen y objetivo; después recomienda máximo dos opciones, responde una objeción con evidencia y propone una sola acción: demo, cotización o contacto consentido.", 14]
  ] as const;
  for (const row of facts) fact.run(...row);
}

function seedEditorialContent(db: Database.Database): void {
  const version = db.prepare("SELECT id FROM catalog_versions WHERE active=1").get() as { id: string };
  const product = db.prepare(
    "INSERT OR REPLACE INTO products (id,version_id,slug,name,summary,description,status) VALUES (?,?,?,?,?,?,?)"
  );
  const objection = db.prepare(
    "INSERT OR REPLACE INTO objections (id,version_id,product_id,objection,response,evidence,cta) VALUES (?,?,?,?,?,?,?)"
  );
  const guardrail = db.prepare("INSERT OR REPLACE INTO content_guardrails (id,rule) VALUES (?,?)");
  const adversarial = db.prepare("INSERT OR REPLACE INTO adversarial_content_tests (id,input,expected) VALUES (?,?,?)");
  const fact = db.prepare("INSERT OR REPLACE INTO business_facts (id,title,content,priority) VALUES (?,?,?,?)");

  db.transaction(() => {
    for (const item of contentPack.catalog) {
      const description = [
        ...item.outcomes.map((value) => `Resultado: ${value}`),
        ...item.idealFor.map((value) => `Ideal para: ${value}`),
        ...item.notIncluded.map((value) => `No incluido: ${value}`),
        ...item.qualificationQuestions.map((value) => `Pregunta de diagnóstico: ${value}`),
        ...item.guardrails.map((id) => {
          const rule = contentPack.guardrails.find((entry) => entry.id === id)?.rule;
          return rule ? `Regla ${id}: ${rule}` : `Regla ${id}`;
        }),
        `Riesgo: ${item.risk}`,
      ].join(" ");
      product.run(`content-${item.id}`, version.id, `content-${item.id}`, item.title, item.oneLiner, description, "available");
    }
    for (const item of contentPack.objections) {
      objection.run(`content-${item.id}`, version.id, null, item.question, item.answer, "Contenido editorial validado.", contentPack.brand.primaryCta);
    }
    for (const item of contentPack.guardrails) guardrail.run(item.id, item.rule);
    for (const item of contentPack.adversarialContentTests) adversarial.run(item.id, item.input, item.expected);
    fact.run("content-brand", "Propuesta editorial", [contentPack.brand.tagline, contentPack.brand.hero, contentPack.brand.supportingText, contentPack.brand.trustLine].join(" "), 19);
    fact.run("content-human-comparison", contentPack.brand.humanComparison.headline, [contentPack.brand.humanComparison.body, ...contentPack.brand.humanComparison.benefits, contentPack.brand.humanComparison.guardrail].join(" "), 18);
    fact.run("content-sales-principles", "Principios comerciales", contentPack.salesPrinciples.join(" "), 17);
  })();
}

export function getDb(): Database.Database {
  if (!global.__nexobotDb) global.__nexobotDb = createDb();
  return global.__nexobotDb;
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function checkPersistentRateLimit(
  key: string,
  limit: number,
  windowMs: number
) {
  const db = getDb();
  const now = Date.now();
  return db.transaction(() => {
    const row = db
      .prepare("SELECT count,reset_at FROM rate_limits WHERE key = ?")
      .get(key) as { count: number; reset_at: number } | undefined;
    if (!row || row.reset_at <= now) {
      db.prepare(
        "INSERT INTO rate_limits (key,count,reset_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=1,reset_at=excluded.reset_at"
      ).run(key, now + windowMs);
      return { allowed: true, remaining: limit - 1, resetAt: now + windowMs };
    }
    if (row.count >= limit) {
      return { allowed: false, remaining: 0, resetAt: row.reset_at };
    }
    db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").run(key);
    return {
      allowed: true,
      remaining: limit - row.count - 1,
      resetAt: row.reset_at,
    };
  })();
}

export type ChatAttempt = {
  userId: string;
  userContent: string;
  assistantId: string | null;
  assistantContent: string | null;
  sourceIds: string | null;
};

export function findChatAttempt(
  conversationId: string,
  clientMessageId: string
): ChatAttempt | undefined {
  return getDb()
    .prepare(
      `SELECT u.id userId,u.content userContent,a.id assistantId,
              a.content assistantContent,a.source_ids sourceIds
       FROM messages u
       LEFT JOIN messages a ON a.response_to=u.id
       WHERE u.conversation_id=? AND u.client_message_id=?`
    )
    .get(conversationId, clientMessageId) as ChatAttempt | undefined;
}
