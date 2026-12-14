import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { ACTIVE_KEY } from "./auth";

export const IDLE_LIMIT_MS = 20 * 60 * 1000; // sign out after 20 minutes without activity
const WARN_BEFORE_MS = 60 * 1000;           // warn one minute before
const CHECK_EVERY_MS = 10 * 1000;
const WRITE_EVERY_MS = 5 * 1000;            // throttle localStorage writes while the user is busy
const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];
const WARN_ID = "desk-idle-warning";

const lastActive = () => Number(localStorage.getItem(ACTIVE_KEY)) || 0;

/**
 * Signs the desk user out after IDLE_LIMIT_MS without mouse, keyboard, touch or scroll activity.
 * Activity in any open desk tab or window on this device keeps the session alive. The check also
 * runs when the laptop wakes or the tab becomes visible, so a closed lid counts as inactivity.
 * Editor changes are autosaved on the device, so nothing typed is lost.
 */
export function useIdleLogout(onTimeout) {
  const fire = useRef(onTimeout);
  fire.current = onTimeout;

  useEffect(() => {
    let lastWrite = 0;
    let warned = false;
    let done = false;

    const touch = () => {
      const now = Date.now();
      if (now - lastWrite < WRITE_EVERY_MS) return;
      lastWrite = now;
      localStorage.setItem(ACTIVE_KEY, String(now));
      if (warned) { warned = false; toast.dismiss(WARN_ID); }
    };

    const check = () => {
      if (done) return;
      const idle = Date.now() - lastActive();
      if (idle >= IDLE_LIMIT_MS) {
        done = true;
        toast.dismiss(WARN_ID);
        fire.current();
      } else if (idle >= IDLE_LIMIT_MS - WARN_BEFORE_MS) {
        if (!warned) {
          warned = true;
          toast.warning("You'll be signed out in 1 minute because of inactivity.", {
            id: WARN_ID, duration: WARN_BEFORE_MS,
            action: { label: "Stay signed in", onClick: () => { lastWrite = 0; touch(); } },
          });
        }
      } else if (warned) {
        // Another tab or window was used.
        warned = false;
        toast.dismiss(WARN_ID);
      }
    };

    // A session left over from before (e.g. the laptop was closed for hours) is checked straight away.
    if (!localStorage.getItem(ACTIVE_KEY)) touch();
    check();
    if (!done) { lastWrite = 0; touch(); }

    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      clearInterval(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      toast.dismiss(WARN_ID);
    };
  }, []);
}
