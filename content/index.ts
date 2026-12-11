import contentPack from "./content-pack.json";

export type NexoBotContentPack = typeof contentPack;
export type CatalogItem = NexoBotContentPack["catalog"][number];
export type Objection = NexoBotContentPack["objections"][number];
export type Guardrail = NexoBotContentPack["guardrails"][number];
export type AdversarialContentTest =
  NexoBotContentPack["adversarialContentTests"][number];

export const brand = contentPack.brand;
export const salesPrinciples = contentPack.salesPrinciples;
export const catalog = contentPack.catalog;
export const objections = contentPack.objections;
export const guardrails = contentPack.guardrails;
export const adversarialContentTests = contentPack.adversarialContentTests;

export function findCatalogItem(id: string): CatalogItem | undefined {
  return catalog.find((item) => item.id === id);
}

export function findObjection(id: string): Objection | undefined {
  return objections.find((item) => item.id === id);
}

export function findGuardrail(id: string): Guardrail | undefined {
  return guardrails.find((item) => item.id === id);
}

export default contentPack;
