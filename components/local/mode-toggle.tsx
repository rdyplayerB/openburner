"use client";

import { useWalletStore, type ConnectionMode } from "@/store/wallet-store";
import { Smartphone, Usb } from "lucide-react";

const OPTIONS: { mode: ConnectionMode; label: string; Icon: typeof Usb }[] = [
  { mode: "bridge", label: "USB reader", Icon: Usb },
  { mode: "gateway", label: "Phone", Icon: Smartphone },
];

/** Native radios support Tab, arrow keys and Space without custom key handlers. */
export function ModeToggle({ onModeChange }: { onModeChange?: () => void }) {
  const connectionMode = useWalletStore((s) => s.connectionMode);
  const setConnectionMode = useWalletStore((s) => s.setConnectionMode);

  return (
    <fieldset className="flex gap-6 border-b border-(--sw-line)">
      <legend className="sr-only">Connect with</legend>
      {OPTIONS.map(({ mode, label, Icon }) => (
        <label key={mode} className="cursor-pointer">
          <input
            type="radio"
            name="card-reader"
            className="sr-only peer"
            checked={connectionMode === mode}
            onChange={() => {
              onModeChange?.();
              setConnectionMode(mode);
            }}
          />
          <span className={`sw-tab text-sm min-h-11 inline-flex items-center gap-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--sw-accent-ink) ${connectionMode === mode ? "sw-tab-active" : ""}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
