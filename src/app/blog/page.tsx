import { CmsPage } from "@/lib/cms/cms-page";
import { metadataFor } from "@/lib/seo-metadata";
import { BlogPageView } from "@/features/home/blog-page";

export function generateMetadata() {
  return metadataFor("/blog");
}

export default function BlogPage() {
  return (
    <CmsPage path="/blog">
      <BlogPageView />
    </CmsPage>
  );
}
