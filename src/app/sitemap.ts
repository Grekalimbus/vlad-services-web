import { dealsEnabled } from "@/lib/deals-availability";
import type { MetadataRoute } from "next";
import { blogPage, blogSlug, indexableBlogPost } from "@/lib/cms/blog-page";
import { bindCms } from "@/lib/cms/load";
import { publicUrl } from "@/lib/seo";
import { serviceRouteSlugs } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cms = await bindCms();
  const posts = blogPage(cms).items.filter(indexableBlogPost);
  const entries: { path: string; changeFrequency: "weekly" | "monthly"; priority: number }[] = [
    { path: "/", changeFrequency: "weekly", priority: 1 },
    { path: "/areas", changeFrequency: "monthly", priority: 0.8 },
    ...(dealsEnabled ? [{ path: "/deals", changeFrequency: "weekly" as const, priority: 0.7 }] : []),
    ...(posts.length ? [{ path: "/blog", changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    ...posts.map((post) => ({
      path: `/blog/${blogSlug(post)}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...serviceRouteSlugs.map((slug) => ({
      path: `/services/${slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
  ];

  return entries.map((entry) => ({
    url: publicUrl(entry.path),
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
