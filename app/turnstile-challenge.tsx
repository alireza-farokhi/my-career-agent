"use client";

import Script from "next/script";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { TurnstileAction } from "@/lib/turnstile";

type Turnstile = {
  render(element: HTMLElement, options: {
    sitekey: string;
    action: TurnstileAction;
    appearance: "interaction-only";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }): string;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window { turnstile?: Turnstile }
}

const SiteKey = createContext("");

export function TurnstileProvider({ siteKey, children }: { siteKey: string; children: ReactNode }) {
  return <SiteKey.Provider value={siteKey}>{children}</SiteKey.Provider>;
}

export function useTurnstile(action: TurnstileAction | null) {
  const siteKey = useContext(SiteKey);
  const element = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);
  const enabled = !!(siteKey && action);

  useEffect(() => {
    const api = window.turnstile;
    if (!loaded || !siteKey || !action || !element.current || !api) return;
    const id = api.render(element.current, {
      sitekey: siteKey,
      action,
      appearance: "interaction-only",
      callback: (value) => { setToken(value); setFailed(false); },
      "expired-callback": () => setToken(""),
      "error-callback": () => { setToken(""); setFailed(true); },
    });
    widget.current = id;
    return () => {
      api.remove(id);
      widget.current = null;
    };
  }, [action, loaded, siteKey]);

  function reset() {
    setToken("");
    if (widget.current !== null) window.turnstile?.reset(widget.current);
  }

  return {
    token: enabled ? token : undefined,
    waiting: enabled && !token,
    reset,
    challenge: enabled && (
      <div>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
        <div ref={element} />
        {failed
          ? <p className="form-error" role="status">The security check didn’t load. Refresh the page to try again.</p>
          : !token && <p className="account-password-hint" role="status">Running a quick security check…</p>}
      </div>
    ),
  };
}
