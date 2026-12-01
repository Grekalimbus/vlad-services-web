"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { addBlogPost } from "@/features/editor/blog-actions";
import { useQuote } from "@/features/quote";
import { blogPage, blogServiceHref, blogServiceLabelDefault, blogSlug, indexableBlogPost } from "@/lib/cms/blog-page";
import { useCms, useEditing } from "@/lib/cms/use-cms";
import { assetPath } from "@/lib/site";
import { PageFrame } from "@/shared/layout";
import deals from "./deals-page.module.css";
import styles from "./blog-page.module.css";

export function BlogPageView({ slug }: { slug?: string }) {
  const cms = useCms();
  const editing = useEditing();
  const router = useRouter();
  const { openQuote } = useQuote();
  const page = blogPage(cms);
  const [draftId, setDraftId] = useState<string>();
  const [collapsed, setCollapsed] = useState(false);
  const activeIndex = page.items.findIndex((item) =>
    editing && draftId ? item.id === draftId : blogSlug(item) === slug,
  );
  const firstPublished = page.items.findIndex(indexableBlogPost);
  const index = activeIndex >= 0 ? activeIndex : editing ? 0 : firstPublished;
  const post = page.items[index];

  useEffect(() => {
    if (slug || editing) return;
    const followLegacyLink = () => {
      const { hash, search } = window.location;
      const item = blogPage(cms).items.find((entry) => `#${entry.id}` === hash && indexableBlogPost(entry));
      if (item) router.replace(`/blog/${blogSlug(item)}/${search}`, { scroll: false });
    };
    followLegacyLink();
    window.addEventListener("hashchange", followLegacyLink);
    return () => window.removeEventListener("hashchange", followLegacyLink);
  }, [cms, editing, router, slug]);

  const serviceHref = post ? blogServiceHref(post) : "";
  const bookingLabel = post?.bookingLabel?.trim() ?? "Book Now";
  const serviceSlug = /^\/services\/([a-z0-9-]+)\/?$/.exec(serviceHref)?.[1];
  const base = `copy.blogPage.items.${index}`;
  const Heading = slug ? "h1" : "h2";

  return (
    <PageFrame light flush eyebrow="Blog" title={page.title} hero={<></>}>
      <div className={collapsed ? `${deals.shell} ${deals.shellCollapsed}` : deals.shell}>
        <aside className={deals.sidebar} aria-label="Blog navigation">
          <div className={deals.sidebarInner}>
            <div className={deals.sidebarTop}>
              {slug ? (
                <Link className={deals.pageTitle} href="/blog/" data-cms="copy.blogPage.title">
                  {page.title || "—"}
                </Link>
              ) : (
                <h1 className={deals.pageTitle} data-cms="copy.blogPage.title">{page.title || "—"}</h1>
              )}
              <button
                type="button"
                className={deals.collapse}
                aria-label={collapsed ? "Expand blog navigation" : "Collapse blog navigation"}
                aria-expanded={!collapsed}
                aria-controls="blog-navigation"
                onClick={() => setCollapsed((value) => !value)}
              >
                {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
              </button>
            </div>
            <ul className={deals.nav} id="blog-navigation" hidden={collapsed}>
              {page.items.map((item, itemIndex) => (
                editing || indexableBlogPost(item) ? (
                  <li key={item.id}>
                    {editing ? (
                      <button type="button" className={deals.item} aria-current={itemIndex === index ? "true" : undefined}
                        onClick={() => setDraftId(item.id)}>
                        {item.title || "—"}
                      </button>
                    ) : (
                      <Link className={`${deals.item} ${styles.navLink}`} href={`/blog/${blogSlug(item)}/`}
                        aria-current={itemIndex === index ? "true" : undefined}>
                        {item.title}
                      </Link>
                    )}
                  </li>
                ) : null
              ))}
            </ul>
            {editing && !collapsed ? (
              <button type="button" className={deals.add} onClick={() => setDraftId(addBlogPost())}>New post</button>
            ) : null}
          </div>
        </aside>

        <div className={deals.main}>
          {post ? (
            <article className={styles.article} data-cms-card={`blog:${index}`}>
              <Heading className={styles.title} data-cms={`${base}.title`}>{post.title || "—"}</Heading>
              {post.media || editing ? (
                <figure className={styles.figure} data-empty={post.media ? undefined : ""}>
                  {post.media && post.kind === "video" ? (
                    <video className={styles.media} src={assetPath(post.media)} controls playsInline data-cms-src={`${base}.media`} />
                  ) : post.media ? (
                    <Image className={styles.media} src={assetPath(post.media)} alt={post.alt}
                      width={800} height={450} priority data-cms-src={`${base}.media`} />
                  ) : <div className={styles.media} aria-hidden="true" />}
                </figure>
              ) : null}
              <p className={styles.text} data-cms={`${base}.text`}>
                {post.text || "—"}
              </p>
              <div className={styles.actions}>
                {serviceHref && (
                  <a href={serviceHref} className={styles.secondary}>{post.serviceLabel?.trim() || blogServiceLabelDefault(post.id)}</a>
                )}
                {bookingLabel && (
                  <button type="button" className={styles.primary} onClick={() => openQuote({ service: serviceSlug })}>
                    {bookingLabel}
                  </button>
                )}
              </div>
            </article>
          ) : <p className={deals.empty}>No posts yet.</p>}
        </div>
      </div>
    </PageFrame>
  );
}
