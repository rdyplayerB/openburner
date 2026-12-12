"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useEnvironment } from "./use-environment";
import { log } from "@/lib/log";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let registrationStarted = false;

async function registerWorker() {
  if (registrationStarted || !("serviceWorker" in navigator)) return;
  registrationStarted = true;
  const build =
    process.env.NEXT_PUBLIC_BUILD_ID ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
    process.env.NEXT_PUBLIC_APP_VERSION ||
    "dev";
  try {
    await navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(build)}`, {
      updateViaCache: "none",
    });
  } catch {
    registrationStarted = false;
    log.warn("[SW] registration failed");
  }
}

// Home subscribes before the lazy mobile connect screen mounts. Both need the
// same one-shot prompt, including after a disconnect returns to that screen.
const initial = {
  prompt: null as BeforeInstallPromptEvent | null,
  isInstalled: false,
  isOffline: false,
};
let state = initial;
const listeners = new Set<() => void>();

function update(changes: Partial<typeof state>) {
  state = { ...state, ...changes };
  listeners.forEach((notify) => notify());
}

function beforeInstall(event: Event) {
  if (state.isInstalled) return;
  event.preventDefault();
  update({ prompt: event as BeforeInstallPromptEvent });
}

function installed() {
  update({ isInstalled: true, prompt: null });
}

function connectivityChanged() {
  update({ isOffline: !navigator.onLine });
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
    if (standalone || window.matchMedia?.("(display-mode: standalone)").matches) installed();
    connectivityChanged();
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installed);
    window.addEventListener("online", connectivityChanged);
    window.addEventListener("offline", connectivityChanged);
  }
  return () => {
    listeners.delete(notify);
    if (listeners.size) return;
    window.removeEventListener("beforeinstallprompt", beforeInstall);
    window.removeEventListener("appinstalled", installed);
    window.removeEventListener("online", connectivityChanged);
    window.removeEventListener("offline", connectivityChanged);
  };
}

async function installApp() {
  const { prompt } = state;
  if (!prompt) return;
  // Consume synchronously so a double tap or rejected prompt can't reuse it.
  update({ prompt: null });
  try {
    await prompt.prompt();
  } catch {
    log.warn("[PWA] install prompt failed");
  }
}

const subscribeDisabled = () => () => {};
const getState = () => state;
const getInitialState = () => initial;

export function usePWA() {
  const { isHosted, isMobile } = useEnvironment();
  const shouldEnablePWA = isHosted && isMobile;
  const { prompt, isInstalled, isOffline } = useSyncExternalStore(
    shouldEnablePWA ? subscribe : subscribeDisabled,
    shouldEnablePWA ? getState : getInitialState,
    getInitialState,
  );

  // Register once per document in all modes. Retry a failed registration
  // when connectivity returns, without reloading an active wallet.
  useEffect(() => {
    const register = () => void registerWorker();
    register();
    window.addEventListener("online", register);
    return () => window.removeEventListener("online", register);
  }, []);

  return {
    isInstallable: !!prompt,
    isInstalled,
    isOffline,
    installApp,
    shouldEnablePWA,
  };
}
