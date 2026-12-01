import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogPageView } from "@/features/home/blog-page";
import { blogPage, blogSlug, indexableBlogPost } from "@/lib/cms/blog-page";
import { CmsPage } from "@/lib/cms/cms-page";
import { bindCms } from "@/lib/cms/load";
import { clip, publicOrigin, publicUrl } from "@/lib/seo";
import { JsonLd } from "@/shared/seo";

type BlogArticleProps = { params: Promise<{ slug: string }> };

async function loadArticle(slug: string) {
  const cms = await bindCms();
  const post = blogPage(cms).items.find((item) => blogSlug(item) === slug && indexableBlogPost(item));
  if (!post) notFound();

  const url = publicUrl(`/blog/${slug}`);
  const description = clip(post.text, 160);
  const image = post.kind === "image" && post.media.startsWith("/") && !post.media.startsWith("//")
    ? new URL(post.media, publicOrigin()).href
    : undefined;
  return { cms, post, url, description, image };
}

export async function generateMetadata({ params }: BlogArticleProps): Promise<Metadata> {
  const { cms, post, url, description, image } = await loadArticle((await params).slug);
  const title = `${post.title} | ${cms.site.shortName}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      locale: "en_US",
      siteName: cms.site.legalName,
      title,
      description,
      url,
      images: image ? [{ url: image, alt: post.alt }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

export default async function BlogArticle({ params }: BlogArticleProps) {
  const { slug } = await params;
  const { cms, post, url, description, image } = await loadArticle(slug);
  return (
    <CmsPage path={`/blog/${slug}`}>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description,
        image,
        mainEntityOfPage: url,
        author: { "@type": "Organization", name: cms.site.legalName, url: publicOrigin() },
      }} />
      <BlogPageView slug={slug} />
    </CmsPage>
  );
}
