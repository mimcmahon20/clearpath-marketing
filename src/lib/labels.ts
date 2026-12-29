import type { Ad, Placement, Product, PublisherKind } from "./types";

/** There is no sign-in, so whoever reviews here is this sample person. */
export const REVIEWER = "Maya Chen";
/** Their colleague, who decided some of the older sample ads. */
export const COLLEAGUE = "Daniel Ortiz";

export const PRODUCTS: [Product, string][] = [
  ["loan", "Personal loan"],
  ["card", "Credit card"],
  ["mortgage", "Mortgage"],
  ["other", "Other"],
];

export const PLACEMENTS: [Placement, string][] = [
  ["website", "Website"],
  ["email", "Email"],
  ["social", "Social"],
  ["paid", "Paid ad"],
  ["other", "Other"],
];

export const PUBLISHERS: [PublisherKind, string][] = [
  ["clearpath", "ClearPath"],
  ["partner", "Affiliate partner"],
  ["other", "Other"],
];

/** What an ad's words are when its image doesn't show them. */
export const wordsLabel = (placement: Placement | null) =>
  placement === "social" ? "The post’s own text" : placement === "email" ? "The email’s own text" : "The text next to the image";

const find = <T extends string>(list: [T, string][], key: T | null) =>
  list.find(([k]) => k === key)?.[1] ?? "";

export function productLabel(ad: Pick<Ad, "product" | "productOther">): string {
  if (ad.product === "other") return ad.productOther.trim() || "Other product";
  return find(PRODUCTS, ad.product) || "No product yet";
}

export function publisherLabel(ad: Pick<Ad, "publisherKind" | "publisherName">): string {
  if (ad.publisherKind === "clearpath") return "ClearPath";
  return ad.publisherName.trim() || "No publisher yet";
}

const possessive = (name: string) => name + (/s$/i.test(name) ? "’" : "’s");

/** Where an approval lets the ad run, such as "BestLoanList’s website only". */
export function allowedOn(ad: Ad): string {
  const who = possessive(publisherLabel(ad));
  switch (ad.placement) {
    case "website":
      return `${who} website only`;
    case "email":
      return `${who} email only`;
    case "social":
      return `${who} social posts only`;
    case "paid":
      return `${who} paid ads only`;
    default:
      return `${who} ${ad.placementOther.trim() || "chosen place"} only`;
  }
}
