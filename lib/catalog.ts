import { getDb } from "./db";

export type CatalogSource = {
  id: string;
  kind: "product" | "industry" | "faq" | "objection" | "business";
  title: string;
  content: string;
};

function terms(text: string): string[] {
  return [
    ...new Set(
      text
        .toLocaleLowerCase("es-MX")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((part) => part.length > 2)
    ),
  ];
}

function money(cents: string | number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(
    Number(cents) / 100
  );
}

export function retrieveCatalog(query: string, limit = 6): CatalogSource[] {
  const db = getDb();
  const version = db
    .prepare("SELECT id FROM catalog_versions WHERE active = 1")
    .get() as { id: string };
  const products = db
    .prepare(`
      SELECT p.id,p.name,p.summary,p.description,p.status,pl.name plan_name,
             pl.price_usd_cents,pl.price_mxn_cents,pl.limits_text,pl.cta
      FROM products p LEFT JOIN plans pl ON pl.product_id=p.id
      WHERE p.version_id=?
    `)
    .all(version.id) as Array<Record<string, string | number | null>>;
  const faqs = db
    .prepare("SELECT id,question,answer FROM faqs WHERE version_id=?")
    .all(version.id) as Array<{ id: string; question: string; answer: string }>;
  const objections = db
    .prepare(
      "SELECT id,objection,response,evidence,cta FROM objections WHERE version_id=?"
    )
    .all(version.id) as Array<{
    id: string;
    objection: string;
    response: string;
    evidence: string;
    cta: string;
  }>;
  const industries = db
    .prepare("SELECT id,name,problem,outcome FROM industries")
    .all() as Array<{ id: string; name: string; problem: string; outcome: string }>;
  const facts = db
    .prepare("SELECT id,title,content FROM business_facts ORDER BY priority DESC")
    .all() as Array<{ id: string; title: string; content: string }>;
  const sources: CatalogSource[] = [
    ...products.map((product) => ({
      id: String(product.id),
      kind: "product" as const,
      title: String(product.name),
      content: `${product.summary} ${product.description} Estado: ${product.status}. Plan: ${product.plan_name}. Precio: ${
        product.price_usd_cents == null
          ? "cotización"
          : "$" + money(product.price_usd_cents) + " USD / $" + money(product.price_mxn_cents as number) + " MXN al mes"
      }. Límites: ${product.limits_text}. CTA: ${product.cta}.`,
    })),
    ...industries.map((industry) => ({
      id: industry.id,
      kind: "industry" as const,
      title: industry.name,
      content: industry.problem + " Resultado: " + industry.outcome,
    })),
    ...faqs.map((faq) => ({
      id: faq.id,
      kind: "faq" as const,
      title: faq.question,
      content: faq.answer,
    })),
    ...objections.map((objection) => ({
      id: objection.id,
      kind: "objection" as const,
      title: objection.objection,
      content: `${objection.response} Evidencia: ${objection.evidence} CTA: ${objection.cta}`,
    })),
    ...facts.map((fact) => ({
      id: fact.id,
      kind: "business" as const,
      title: fact.title,
      content: fact.content,
    })),
  ];
  const queryTerms = terms(query);
  return sources
    .map((source, index) => {
      const haystack = terms(`${source.title} ${source.content}`);
      const score =
        queryTerms.reduce(
          (total, term) =>
            total +
            (haystack.some(
              (candidate) => candidate.includes(term) || term.includes(candidate)
            )
              ? 2
              : 0),
          0
        ) +
        (source.kind === "product" ? 1 : source.kind === "industry" ? 0.75 : 0) -
        index / 1000;
      return { source, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ source }) => source);
}

export function listCatalog() {
  return getDb()
    .prepare(`
      SELECT p.id,p.slug,p.name,p.summary,p.description,p.status,
             pl.id plan_id,pl.name plan_name,pl.price_usd_cents,
             pl.price_mxn_cents,pl.billing_period,pl.limits_text,pl.cta
      FROM products p
      JOIN catalog_versions cv ON cv.id=p.version_id AND cv.active=1
      LEFT JOIN plans pl ON pl.product_id=p.id ORDER BY p.name
    `)
    .all();
}
