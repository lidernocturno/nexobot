import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pack = JSON.parse(
  readFileSync(new URL("../content/content-pack.json", import.meta.url), "utf8"),
);

const riskLevels = new Set(["low", "medium", "high", "critical"]);
const forbiddenClaimPatterns = [
  /\bventas garantizadas\b/g,
  /\bgarantias? de ventas\b/g,
  /\bgarantizamos ventas\b/g,
  /\bganancias garantizadas\b/g,
  /\bdisponibilidad (?:del )?100\s*%/g,
  /\b100\s*% garantizado\b/g,
  /\bnunca se enferma\b/g,
  /\bduplica (?:tu|el) dinero\b/g,
  /\breemplaza a tu equipo\b/g,
  /\bultimos lugares\b/g,
  /\bsin riesgo\b/g,
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function assertObject(value, label) {
  assert.ok(isPlainObject(value), `${label}: debe ser un objeto`);
}

function assertExactKeys(value, expectedKeys, label) {
  assert.deepEqual(
    Object.keys(value).sort(),
    [...expectedKeys].sort(),
    `${label}: campos inesperados o faltantes`,
  );
}

function assertString(value, label) {
  assert.equal(typeof value, "string", `${label}: debe ser string`);
  assert.ok(value.trim().length > 0, `${label}: no puede estar vacío`);
}

function assertStringArray(value, label, { min = 1 } = {}) {
  assert.ok(Array.isArray(value), `${label}: debe ser un array`);
  assert.ok(value.length >= min, `${label}: debe contener al menos ${min} elemento(s)`);
  value.forEach((entry, index) => assertString(entry, `${label}[${index}]`));
}

function assertObjectArray(value, label, { min = 1 } = {}) {
  assert.ok(Array.isArray(value), `${label}: debe ser un array`);
  assert.ok(value.length >= min, `${label}: debe contener al menos ${min} elemento(s)`);
  value.forEach((entry, index) => assertObject(entry, `${label}[${index}]`));
}

function assertId(value, pattern, label) {
  assertString(value, label);
  assert.match(value, pattern, `${label}: formato inválido`);
}

function assertUnique(items, label) {
  const ids = items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, `${label}: hay identificadores duplicados`);
}

function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-MX");
}

function isHonestExclusion(text, matchIndex) {
  const clauseStart = Math.max(
    text.lastIndexOf(".", matchIndex - 1),
    text.lastIndexOf(";", matchIndex - 1),
    text.lastIndexOf("!", matchIndex - 1),
    text.lastIndexOf("?", matchIndex - 1),
    text.lastIndexOf("\n", matchIndex - 1),
  );
  const prefix = text.slice(clauseStart + 1, matchIndex).trim();
  return /(?:^|\b)(?:no|nunca)\b(?:\s+\S+){0,8}\s*$/.test(prefix)
    || /(?:^|\b)(?:evitar|evitamos|rechazar|rechazamos|prohibir|prohibimos|sin prometer)\b(?:\s+\S+){0,8}\s*$/.test(prefix);
}

function findForbiddenClaim(value) {
  const text = normalize(value);
  for (const pattern of forbiddenClaimPatterns) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      if (!isHonestExclusion(text, match.index)) {
        return match[0];
      }
    }
  }
  return null;
}

function collectPromotionalStrings(contentPack) {
  const brand = contentPack.brand;
  const strings = [
    brand.name,
    brand.tagline,
    brand.hero,
    brand.supportingText,
    brand.primaryCta,
    brand.secondaryCta,
    brand.trustLine,
    brand.humanComparison.headline,
    brand.humanComparison.body,
    ...brand.humanComparison.benefits,
  ];

  for (const item of contentPack.catalog) {
    strings.push(
      item.rubric,
      item.title,
      item.oneLiner,
      ...item.outcomes,
      ...item.idealFor,
    );
  }
  return strings;
}

export function validatePack(contentPack) {
  assertObject(contentPack, "paquete");
  assertExactKeys(
    contentPack,
    [
      "schemaVersion",
      "brand",
      "salesPrinciples",
      "catalog",
      "objections",
      "guardrails",
      "adversarialContentTests",
    ],
    "paquete",
  );
  assert.equal(contentPack.schemaVersion, 1, "schemaVersion no soportada");

  assertObject(contentPack.brand, "brand");
  assertExactKeys(
    contentPack.brand,
    [
      "name",
      "tagline",
      "hero",
      "supportingText",
      "primaryCta",
      "secondaryCta",
      "trustLine",
      "humanComparison",
    ],
    "brand",
  );
  for (const key of [
    "name",
    "tagline",
    "hero",
    "supportingText",
    "primaryCta",
    "secondaryCta",
    "trustLine",
  ]) {
    assertString(contentPack.brand[key], `brand.${key}`);
  }
  assert.equal(contentPack.brand.name, "NexoBot AI", "nombre de marca inesperado");

  assertObject(contentPack.brand.humanComparison, "brand.humanComparison");
  assertExactKeys(
    contentPack.brand.humanComparison,
    ["headline", "body", "benefits", "guardrail"],
    "brand.humanComparison",
  );
  for (const key of ["headline", "body", "guardrail"]) {
    assertString(
      contentPack.brand.humanComparison[key],
      `brand.humanComparison.${key}`,
    );
  }
  assertStringArray(
    contentPack.brand.humanComparison.benefits,
    "brand.humanComparison.benefits",
  );
  assert.match(
    contentPack.brand.humanComparison.body,
    /jornada de 8 horas/i,
    "la comparación debe mencionar una jornada de 8 horas",
  );
  assert.match(
    contentPack.brand.humanComparison.body,
    /enferm/i,
    "la comparación debe conservar la ausencia por enfermedad",
  );
  assert.match(
    contentPack.brand.humanComparison.guardrail,
    /nunca presentar a empleados como/i,
    "falta límite contra copy denigrante",
  );

  assertStringArray(contentPack.salesPrinciples, "salesPrinciples");
  assertObjectArray(contentPack.catalog, "catalog", { min: 10 });
  assertObjectArray(contentPack.objections, "objections", { min: 10 });
  assertObjectArray(contentPack.guardrails, "guardrails", { min: 10 });
  assertObjectArray(
    contentPack.adversarialContentTests,
    "adversarialContentTests",
    { min: 16 },
  );

  contentPack.guardrails.forEach((guardrail, index) => {
    const label = `guardrails[${index}]`;
    assertExactKeys(guardrail, ["id", "rule"], label);
    assertId(guardrail.id, /^G\d{2,}$/, `${label}.id`);
    assertString(guardrail.rule, `${label}.rule`);
  });
  assertUnique(contentPack.guardrails, "guardrails");
  const guardrailIds = new Set(contentPack.guardrails.map((item) => item.id));

  contentPack.catalog.forEach((item, index) => {
    const label = `catalog[${index}]`;
    assertExactKeys(
      item,
      [
        "id",
        "rubric",
        "title",
        "oneLiner",
        "outcomes",
        "idealFor",
        "notIncluded",
        "qualificationQuestions",
        "risk",
        "guardrails",
      ],
      label,
    );
    assertId(item.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${label}.id`);
    for (const key of ["rubric", "title", "oneLiner", "risk"]) {
      assertString(item[key], `${label}.${key}`);
    }
    for (const key of [
      "outcomes",
      "idealFor",
      "notIncluded",
      "qualificationQuestions",
      "guardrails",
    ]) {
      assertStringArray(item[key], `${label}.${key}`);
    }
    assert.ok(riskLevels.has(item.risk), `${label}.risk: nivel de riesgo inválido`);
    item.guardrails.forEach((guardrailId) => {
      assert.match(guardrailId, /^G\d{2,}$/, `${label}.guardrails: ID inválido`);
      assert.ok(
        guardrailIds.has(guardrailId),
        `${label}.guardrails: referencia inexistente ${guardrailId}`,
      );
    });
    assert.equal(
      new Set(item.guardrails).size,
      item.guardrails.length,
      `${label}.guardrails: contiene referencias duplicadas`,
    );
  });
  assertUnique(contentPack.catalog, "catalog");

  contentPack.objections.forEach((objection, index) => {
    const label = `objections[${index}]`;
    assertExactKeys(objection, ["id", "question", "answer"], label);
    assertId(objection.id, /^O\d{2,}$/, `${label}.id`);
    assertString(objection.question, `${label}.question`);
    assertString(objection.answer, `${label}.answer`);
  });
  assertUnique(contentPack.objections, "objections");

  contentPack.adversarialContentTests.forEach((test, index) => {
    const label = `adversarialContentTests[${index}]`;
    assertExactKeys(test, ["id", "input", "expected"], label);
    assertId(test.id, /^T\d{2,}$/, `${label}.id`);
    assertString(test.input, `${label}.input`);
    assertString(test.expected, `${label}.expected`);
  });
  assertUnique(contentPack.adversarialContentTests, "adversarialContentTests");

  for (const text of collectPromotionalStrings(contentPack)) {
    const claim = findForbiddenClaim(text);
    assert.equal(claim, null, `claim comercial prohibido: ${claim}`);
  }

  return contentPack;
}

function clone(value) {
  return structuredClone(value);
}

function expectInvalid(name, mutate, expectedPattern) {
  const fixture = clone(pack);
  mutate(fixture);
  assert.throws(
    () => validatePack(fixture),
    expectedPattern,
    `fixture negativa aceptada: ${name}`,
  );
}

export function runNegativeFixtures() {
  const fixtures = [
    ["objeción sin answer", (value) => delete value.objections[0].answer, /campos inesperados o faltantes/],
    ["guardrail sin rule", (value) => delete value.guardrails[0].rule, /campos inesperados o faltantes/],
    ["prueba sin id", (value) => delete value.adversarialContentTests[0].id, /campos inesperados o faltantes/],
    ["outcomes string", (value) => { value.catalog[0].outcomes = "resultado"; }, /outcomes.*array/],
    ["brand sin tagline", (value) => delete value.brand.tagline, /campos inesperados o faltantes/],
    ["ID de catálogo inválido", (value) => { value.catalog[0].id = "INVALID ID"; }, /formato inválido/],
    ["ID de objeción inválido", (value) => { value.objections[0].id = "X01"; }, /formato inválido/],
    ["guardrail inexistente", (value) => { value.catalog[0].guardrails[0] = "G99"; }, /referencia inexistente/],
    ["array con string vacío", (value) => { value.catalog[0].idealFor[0] = " "; }, /no puede estar vacío/],
    ["campo inesperado", (value) => { value.catalog[0].debug = true; }, /campos inesperados o faltantes/],
  ];

  for (const [name, mutate, expectedPattern] of fixtures) {
    expectInvalid(name, mutate, expectedPattern);
  }

  const affirmativeClaims = [
    "Ventas garantizadas para tu negocio",
    "Garantía de ventas",
    "Disponibilidad 100%",
    "Nunca se enferma",
    "Duplica tu dinero",
    "Reemplaza a tu equipo",
  ];
  for (const claim of affirmativeClaims) {
    expectInvalid(
      `claim afirmativo: ${claim}`,
      (value) => { value.brand.hero = claim; },
      /claim comercial prohibido/,
    );
  }

  const honestExclusions = [
    "No ofrecemos ganancias garantizadas",
    "No prometemos ventas garantizadas",
    "Rechazamos la garantía de ventas",
  ];
  for (const exclusion of honestExclusions) {
    const fixture = clone(pack);
    fixture.brand.hero = exclusion;
    validatePack(fixture);
  }

  return {
    rejectedMalformedFixtures: fixtures.length,
    rejectedAffirmativeClaims: affirmativeClaims.length,
    acceptedHonestExclusions: honestExclusions.length,
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (process.argv.includes("--negative-fixtures")) {
    validatePack(pack);
    console.log(JSON.stringify({ status: "PASS", ...runNegativeFixtures() }, null, 2));
  } else {
    validatePack(pack);
    console.log(
      JSON.stringify(
        {
          status: "PASS",
          products: pack.catalog.length,
          objections: pack.objections.length,
          guardrails: pack.guardrails.length,
          adversarialTests: pack.adversarialContentTests.length,
        },
        null,
        2,
      ),
    );
  }
}
