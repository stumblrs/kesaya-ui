"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "kesaya_install_dismissed_v1";

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    // Register service worker for PWA installability
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    const isMobile = window.innerWidth <= 760 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const wasDismissed = (() => {
      try {
        return localStorage.getItem(DISMISS_KEY) === "1";
      } catch {
        return false;
      }
    })();

    if (isStandalone || !isMobile || wasDismissed) return;
    setDismissed(false);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isSafari = /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent);
    if (isIos && isSafari) {
      setShowIos(true);
    }

    const onInstalled = () => {
      setDeferred(null);
      setShowIos(false);
      setDismissed(true);
    };
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (dismissed || (!deferred && !showIos)) return null;

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      setDeferred(null);
      setDismissed(true);
    }
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  return (
    <div className="install-banner" role="dialog" aria-label="Install Kesaya">
      <img src="/icon-192.png" alt="Kesaya" width={36} height={36} className="install-icon" />
      <div className="install-copy">
        <strong>Wụnye Kesaya n&apos;ekwentị gị</strong>
        {showIos ? (
          <span>Pịa Share → Add to Home Screen ka ọ dị ka ngwa.</span>
        ) : (
          <span>Tinye ya n&apos;ihu ekwentị gị ka i jiri ya ngwa ngwa.</span>
        )}
      </div>
      <div className="install-actions">
        {deferred && (
          <button className="install-btn" onClick={install}>
            Wụnye
          </button>
        )}
        <button className="install-close" onClick={dismiss} aria-label="Mechie">
          ×
        </button>
      </div>
    </div>
  );
}
