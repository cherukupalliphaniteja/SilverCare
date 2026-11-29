"use client";

import { useEffect, useState } from "react";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "checking" | "unsupported" | "off" | "on" | "blocked" | "working";

/**
 * Free browser notifications for alerts. Works in Chrome, Edge, Firefox and
 * Safari on a computer, Chrome on Android, and on iPhone once the dashboard
 * is added to the Home Screen (Share → Add to Home Screen).
 */
export function PushToggle({ vapidPublicKey }: { vapidPublicKey?: string }) {
  const [state, setState] = useState<State>("checking");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!vapidPublicKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub ? "on" : "off"))
      .catch(() => setState("unsupported"));
  }, [vapidPublicKey]);

  const turnOn = async () => {
    setError(undefined);
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey!) }));
      const res = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? "Couldn't save");
      setState("on");
    } catch (err) {
      setError((err as Error).message);
      setState("off");
    }
  };

  const turnOff = async () => {
    setState("working");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState("off");
  };

  if (state === "checking") return null;
  return (
    <div className="push">
      {state === "on" && (
        <>
          <span>🔔 Alerts will pop up on this device.</span>
          <button className="link-button" onClick={turnOff}>
            Turn off
          </button>
        </>
      )}
      {(state === "off" || state === "working") && (
        <button className="btn btn-soft" onClick={turnOn} disabled={state === "working"}>
          🔔 Get alerts on this device
        </button>
      )}
      {state === "blocked" && <span className="muted">🔕 Notifications are blocked for this site in your browser settings.</span>}
      {state === "unsupported" && (
        <span className="muted">🔕 This browser can't show alerts. On iPhone, add this page to your Home Screen first.</span>
      )}
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
