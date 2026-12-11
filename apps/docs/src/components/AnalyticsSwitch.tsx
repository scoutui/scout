import type React from "react";
import { useEffect, useState } from "react";
import { analyticsTurnedOff, browserAsksNotToTrack, loadAnalytics, setAnalyticsOff } from "../analytics";
import styles from "./AnalyticsSwitch.module.css";

type State = "on" | "off" | "browser";

/** Turns this site's analytics on or off for this browser. Off reloads the page so the running beacon stops. */
export default function AnalyticsSwitch(): React.ReactElement {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    setState(browserAsksNotToTrack() ? "browser" : analyticsTurnedOff() ? "off" : "on");
  }, []);

  function change(event: React.ChangeEvent<HTMLInputElement>): void {
    if (event.currentTarget.checked) {
      setAnalyticsOff(false);
      loadAnalytics();
      setState("on");
    } else {
      setAnalyticsOff(true);
      window.location.reload();
    }
  }

  return (
    <div className={styles.row}>
      <label className={styles.label}>
        <input
          type="checkbox"
          role="switch"
          aria-checked={state === "on"}
          {...({ switch: "" } as object)}
          className={styles.input}
          checked={state === "on"}
          disabled={state === null || state === "browser"}
          onChange={change}
        />
        Analytics on scoutui.dev
      </label>
      {state === "browser" && <p className={styles.note}>Off, because your browser sends Global Privacy Control.</p>}
    </div>
  );
}
