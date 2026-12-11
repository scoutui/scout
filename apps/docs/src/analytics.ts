import ExecutionEnvironment from "@docusaurus/ExecutionEnvironment";

const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
const BEACON_TOKEN = "abd28f271c85405b8093455d92eac8f2";
const OFF_KEY = "scout-analytics-off";

/** Whether the browser sends Global Privacy Control. */
export function browserAsksNotToTrack(): boolean {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/** Whether the visitor turned analytics off on the privacy page. A browser that blocks storage counts as off. */
export function analyticsTurnedOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return true;
  }
}

export function setAnalyticsOff(off: boolean): void {
  if (off) localStorage.setItem(OFF_KEY, "1");
  else localStorage.removeItem(OFF_KEY);
}

/** Adds the Cloudflare Web Analytics beacon to the page, once. */
export function loadAnalytics(): void {
  if (document.querySelector(`script[src="${BEACON_SRC}"]`)) return;
  const script = document.createElement("script");
  script.src = BEACON_SRC;
  script.type = "module";
  script.setAttribute("data-cf-beacon", JSON.stringify({ token: BEACON_TOKEN }));
  document.head.append(script);
}

if (ExecutionEnvironment.canUseDOM && !browserAsksNotToTrack() && !analyticsTurnedOff()) loadAnalytics();
