export const COOKIE_CONSENT_KEY = "primefix-cookie-consent";
export const COOKIE_CONSENT_EVENT = "primefix-cookie-consent";
export const COOKIE_CONSENT_OPEN_EVENT = "primefix-cookie-consent-open";

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "G-R1EWB8T76C";

export type CookieConsentValue = "accepted" | "rejected";

export type CookieConsentDetail = {
  value: CookieConsentValue | null;
};

function isConsentValue(value: unknown): value is CookieConsentValue {
  return value === "accepted" || value === "rejected";
}

export function readCookieConsent(): CookieConsentValue | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    return isConsentValue(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function writeCookieConsent(value: CookieConsentValue) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
  } catch {
    void 0;
  }
  window.dispatchEvent(
    new CustomEvent<CookieConsentDetail>(COOKIE_CONSENT_EVENT, { detail: { value } }),
  );
}

export function clearCookieConsent() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(COOKIE_CONSENT_KEY);
  } catch {
    void 0;
  }
  window.dispatchEvent(
    new CustomEvent<CookieConsentDetail>(COOKIE_CONSENT_EVENT, { detail: { value: null } }),
  );
}

export function openCookieConsentBanner() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(COOKIE_CONSENT_OPEN_EVENT));
}

const CONSENT_GRANTED = {
  ad_storage: "granted",
  ad_user_data: "granted",
  ad_personalization: "granted",
  analytics_storage: "granted",
} as const;

const CONSENT_DENIED = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
} as const;

type GtagFn = (...args: unknown[]) => void;

type ConsentWindow = Window & { gtag?: GtagFn; __primefixConsentGranted?: number };

/** Flip Consent Mode to granted after Accept. No-op until gtag exists, and only once until withdrawn. */
export function grantAnalyticsConsent() {
  if (typeof window === "undefined") return;
  const host = window as ConsentWindow;
  if (host.__primefixConsentGranted) return;
  if (typeof host.gtag !== "function") return;
  host.__primefixConsentGranted = 1;
  host.gtag("consent", "update", CONSENT_GRANTED);
}

/** Return Consent Mode to denied after Withdraw. Allows a later Accept on the same page. */
export function denyAnalyticsConsent() {
  if (typeof window === "undefined") return;
  const host = window as ConsentWindow;
  host.__primefixConsentGranted = 0;
  if (typeof host.gtag !== "function") return;
  host.gtag("consent", "update", CONSENT_DENIED);
}

const ANALYTICS_COOKIE = /^(?:_ga|_ga_.+|_gid|_gat|_gat_.+)$/;

/** Delete first-party Google Analytics cookies this page can access. Leaves the admin session cookie alone. */
export function clearAnalyticsCookies() {
  if (typeof document === "undefined") return;
  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => ANALYTICS_COOKIE.test(name));
  if (!names.length) return;

  const host = window.location.hostname;
  const domains = new Set<string>(["", host]);
  if (host && host !== "localhost" && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    domains.add(`.${host}`);
    const parts = host.split(".");
    if (parts.length > 2) domains.add(`.${parts.slice(-2).join(".")}`);
  }

  for (const name of names) {
    for (const domain of domains) {
      const domainAttr = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; Max-Age=0; path=/${domainAttr}`;
      document.cookie = `${name}=; Max-Age=0; path=/; Secure${domainAttr}`;
    }
  }
}

/**
 * One GA4 bootstrap: consent default denied, then granted when Accept is already stored,
 * then a single gtag config. Must stay idempotent so client navigations do not load a second tag.
 */
export function googleConsentBootstrap(measurementId: string) {
  if (!/^G-[A-Z0-9]+$/.test(measurementId)) return "";
  const id = JSON.stringify(measurementId);
  const storageKey = JSON.stringify(COOKIE_CONSENT_KEY);
  return `(function(){
    var path = location.pathname || "/";
    if (path === "/admin" || path.indexOf("/admin/") === 0) return;
    if (window.__primefixGa) return;
    window.__primefixGa = 1;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(){window.dataLayer.push(arguments);};
    window.gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
      wait_for_update: 500
    });
    window.gtag("set", "ads_data_redaction", true);
    try {
      if (localStorage.getItem(${storageKey}) === "accepted") {
        window.__primefixConsentGranted = 1;
        window.gtag("consent", "update", {
          ad_storage: "granted",
          ad_user_data: "granted",
          ad_personalization: "granted",
          analytics_storage: "granted"
        });
      }
    } catch (e) {}
    window.gtag("js", new Date());
    window.gtag("config", ${id});
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + ${id};
    document.head.appendChild(script);
  })();`;
}
