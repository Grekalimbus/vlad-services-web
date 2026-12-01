import type { CmsDocument } from "./types";

export type BlogItem = {
  id: string;
  title: string;
  text: string;
  media: string;
  kind: "image" | "video";
  alt: string;
  serviceHref?: string;
  serviceLabel?: string;
  bookingLabel?: string;
};

export type BlogPageCopy = {
  title: string;
  items: BlogItem[];
};

function pageOf(document: CmsDocument) {
  return (document.copy as { blogPage?: BlogPageCopy }).blogPage;
}

export function ensureBlogPage(document: CmsDocument): CmsDocument {
  return document;
}

export function blogPage(document: CmsDocument): BlogPageCopy {
  const page = pageOf(document);
  return {
    title: page?.title ?? "",
    items: (page?.items ?? []).map((item) => ({
      id: item?.id ?? "",
      title: item?.title ?? "",
      text: item?.text ?? "",
      media: item?.media ?? "",
      kind: item?.kind === "video" ? "video" : "image",
      alt: item?.alt ?? "",
      serviceHref: item?.serviceHref,
      serviceLabel: item?.serviceLabel,
      bookingLabel: item?.bookingLabel,
    })),
  };
}

// Preserve the published article IDs and supply routes for records created before these fields existed.
const publishedRoutes = {
  "blog-post-1": { slug: "tv-mounting-san-diego", service: "tv-mounting", label: "Explore TV Mounting" },
  "blog-post-2": { slug: "yard-cleanup-san-diego", service: "landscaper", label: "Explore Landscaping" },
} as const;

function publishedRoute(id: string) {
  return Object.hasOwn(publishedRoutes, id) ? publishedRoutes[id as keyof typeof publishedRoutes] : undefined;
}

export function blogSlug(post: BlogItem) {
  return publishedRoute(post.id)?.slug ?? post.id;
}

export function indexableBlogPost(post: BlogItem) {
  const title = post.title.trim();
  const text = post.text.trim();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(blogSlug(post)) && Boolean(title && title !== "—" && text && text !== "—");
}

export function blogServiceDefault(id: string) {
  const service = publishedRoute(id)?.service;
  return service ? `/services/${service}/` : "";
}

export function blogServiceLabelDefault(id: string) {
  return publishedRoute(id)?.label ?? "Learn More";
}

export function blogServiceHref(post: BlogItem) {
  const href = (post.serviceHref ?? blogServiceDefault(post.id)).trim();
  if (!href || /[\\\s]/.test(href)) return "";
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
