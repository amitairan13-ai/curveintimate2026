import Script from "next/script";
import { ConsentBanner } from "./consent-banner";

/**
 * Google Analytics 4 with Consent Mode v2: nothing is stored until the visitor accepts
 * (Google then only receives anonymous, cookieless pings). Page views on client navigation are
 * tracked by GA4's enhanced measurement (browser history events), which is on by default.
 */
export function GoogleAnalytics({ id }: { id: string }) {
  if (!/^G-[A-Z0-9]{4,15}$/.test(id)) return null; // also guarantees the inline script below is safe
  return (
    <>
      <Script id="ga-init" strategy="afterInteractive">{`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
var c = null; try { c = localStorage.getItem('ci_consent'); } catch (e) {}
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: c === 'granted' ? 'granted' : 'denied', wait_for_update: 500 });
gtag('js', new Date());
gtag('config', '${id}');
`}</Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <ConsentBanner />
    </>
  );
}
