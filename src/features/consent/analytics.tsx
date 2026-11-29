import Script from "next/script";
import { GA_MEASUREMENT_ID, googleConsentBootstrap } from "@/lib/cookie-consent";

/**
 * Advanced Consent Mode for the existing GA4 tag.
 * Default signals are denied before gtag.js loads. A stored Accept grants them in the same script.
 */
export function ConsentAnalytics() {
  const bootstrap = googleConsentBootstrap(GA_MEASUREMENT_ID);
  if (!bootstrap) return null;
  return (
    <Script
      id="primefix-ga"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: bootstrap }}
    />
  );
}
