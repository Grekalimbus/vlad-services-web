"use client";

import Image from "next/image";
import { useLayoutEffect } from "react";
import { useQuote } from "@/features/quote";
import { useCms, useEditing } from "@/lib/cms/use-cms";
import { socialLinks } from "@/lib/social";
import { assetPath } from "@/lib/site";
import styles from "./hero.module.css";

function syncHeroViewport() {
  const root = document.documentElement;
  const mobileQuery = window.matchMedia("(max-width: 1023px)");
  let frame = 0;
  let loops = 0;

  const clearInline = () => {
    root.style.removeProperty("--hero-viewport");
    root.style.removeProperty("--browser-bottom-inset");
    root.style.removeProperty("--mobile-cta-height");
  };

  const measure = () => {
    const section = document.getElementById("top");
    const bar = document.querySelector<HTMLElement>("[data-mobile-cta]");
    const vv = window.visualViewport;
    const barHidden = !bar || getComputedStyle(bar).display === "none";

    if (!section || !vv || vv.scale !== 1 || vv.offsetTop < 0 || !mobileQuery.matches || barHidden) {
      clearInline();
      return false;
    }

    let changed = false;
    const setProp = (name: string, value: string) => {
      if (root.style.getPropertyValue(name) === value) return;
      if (value === "0px") root.style.removeProperty(name);
      else root.style.setProperty(name, value);
      changed = true;
    };

    const barHeight = `${Math.round(bar.getBoundingClientRect().height)}px`;
    setProp("--mobile-cta-height", barHeight);

    if (window.scrollY > 4) return changed;

    const currentInset = Number.parseFloat(root.style.getPropertyValue("--browser-bottom-inset")) || 0;
    const delta = bar.getBoundingClientRect().bottom - vv.height;
    if (Math.abs(delta) > 1.5 && (delta > 0 || currentInset > 0)) {
      setProp("--browser-bottom-inset", `${Math.max(0, Math.round(currentInset + delta))}px`);
    }

    const limit = Math.min(vv.height, bar.getBoundingClientRect().top);
    const rect = section.getBoundingClientRect();
    const overflow = rect.bottom - limit;
    if (overflow > 1.5) {
      const basis = Math.round(rect.height - overflow + bar.getBoundingClientRect().height);
      setProp("--hero-viewport", `${Math.max(0, basis)}px`);
    }

    return changed;
  };

  const run = (resetBasis: boolean) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (resetBasis) root.style.removeProperty("--hero-viewport");
      if (measure() && loops < 4) {
        loops += 1;
        run(false);
      } else {
        loops = 0;
      }
    });
  };

  const onViewport = () => {
    if (window.scrollY > 4) return;
    run(false);
  };
  const onResize = () => run(true);

  run(true);
  mobileQuery.addEventListener("change", onResize);
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  window.visualViewport?.addEventListener("resize", onViewport);
  window.visualViewport?.addEventListener("scroll", onViewport);

  return () => {
    cancelAnimationFrame(frame);
    mobileQuery.removeEventListener("change", onResize);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    window.visualViewport?.removeEventListener("resize", onViewport);
    window.visualViewport?.removeEventListener("scroll", onViewport);
    clearInline();
  };
}

export function Hero() {
  useLayoutEffect(() => syncHeroViewport(), []);
  const cms = useCms();
  const editing = useEditing();
  const { openQuote } = useQuote();
  const hero = cms.copy.home.hero;
  const builderSrc = hero.builder;
  const kicker = hero.kicker;
  const badges = hero.badges?.length
    ? hero.badges
    : [
        { id: "bbb", src: "/hero/badges/bbb.svg", alt: "BBB" },
        { id: "google", src: "/hero/badges/google.svg", alt: "Google" },
        { id: "yelp", src: "/hero/badges/yelp.svg", alt: "Yelp" },
      ];

  return (
    <section id="top" aria-labelledby="hero-heading" className={styles.section}>
      <Image
        src={assetPath("/hero/tools-background.webp")}
        alt=""
        fill
        priority
        fetchPriority="high"
        quality={70}
        sizes="100vw"
        className={styles.backdrop}
      />
      <div className={styles.glow} aria-hidden="true" />

      <div className={styles.layout}>
        <div className={styles.composition}>
          <div className={styles.copy}>
            <div className={styles.cluster}>
              <p className={styles.kicker} data-cms="copy.home.hero.kicker">
                <KickerText text={kicker} />
              </p>
              <h1 id="hero-heading" className={styles.heading}>
                <span className={styles.line} data-cms="copy.home.hero.line1">{hero.line1}</span>
                <span className={styles.line}>
                  <span data-cms="copy.home.hero.line2Lead">{hero.line2Lead}</span>{" "}
                  <strong className={styles.discount} data-cms="copy.home.hero.discount">{hero.discount}</strong>{" "}
                  <span data-cms="copy.home.hero.line2Tail">{hero.line2Tail}</span>
                </span>
              </h1>

              <p className={styles.tagline} data-cms="copy.home.hero.tagline">
                {hero.tagline}
              </p>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.startButton}
                  onClick={() => {
                    if (editing) return;
                    openQuote();
                  }}
                >
                  <span data-cms="ctas.letsStart">{cms.ctas.letsStart}</span>
                </button>
              </div>
            </div>

            <HeroBadges
              badges={badges}
              className={styles.badgesDesktop}
              googleUrl={cms.googleListing.mapsUrl}
            />
          </div>

          <div className={styles.figure} data-cms-photo="copy.home.hero.builder" aria-hidden="true">
            <Image
              src={assetPath(builderSrc)}
              data-cms-src="copy.home.hero.builder"
              alt=""
              width={720}
              height={690}
              priority
              // Tuned static WebP — optimizer resized decode caused hero CLS on mobile.
              unoptimized
              className={styles.builder}
            />
          </div>
        </div>
      </div>
      <HeroBadges
        badges={badges}
        className={styles.badgeStrip}
        googleUrl={cms.googleListing.mapsUrl}
      />
    </section>
  );
}

function KickerText({ text }: { text: string }) {
  const trimmed = text.trim();
  const splitAt = trimmed.lastIndexOf(" ");
  if (splitAt <= 0) return trimmed;
  const lead = trimmed.slice(0, splitAt);
  const accent = trimmed.slice(splitAt + 1);
  const accentLabel = accent === "PRO" ? "Pro" : accent;
  return (
    <>
      {lead}{" "}
      <span className={styles.kickerAccent}>{accentLabel}</span>
    </>
  );
}

type HeroBadge = {
  id: string;
  src: string;
  alt: string;
};

const badgeSlots = ["bbb", "google", "yelp"] as const;

const badgeLabels: Record<(typeof badgeSlots)[number], string> = {
  bbb: "BBB",
  google: "Google",
  yelp: "Yelp",
};

function badgeHref(id: string, googleUrl: string) {
  if (id === "google") return googleUrl;
  if (id === "yelp") return socialLinks.yelp;
  if (id === "bbb") return socialLinks.bbb;
  return undefined;
}

function HeroBadges({
  badges,
  className,
  googleUrl,
}: {
  badges: HeroBadge[];
  className: string;
  googleUrl: string;
}) {
  if (!badges?.length) return null;
  return (
    <ul className={className} aria-label="Trust badges">
      {badges.map((badge, index) => {
        const slot = badgeSlots[index];
        const href = badgeHref(slot ?? badge.id, googleUrl);
        const image = (
          <img
            src={assetPath(badge.src)}
            alt={slot ? badgeLabels[slot] : badge.alt || ""}
            width={120}
            height={40}
            decoding="async"
            data-cms-src={`copy.home.hero.badges.${index}.src`}
            className={styles.badgeImage}
          />
        );
        return (
          <li key={badge.id || badge.src} className={styles.badge}>
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.badgeLink}
              >
                {image}
              </a>
            ) : (
              image
            )}
          </li>
        );
      })}
    </ul>
  );
}
