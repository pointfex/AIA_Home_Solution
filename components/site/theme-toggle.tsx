"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";
import { themeStorageKey } from "@/lib/theme";

const themeEvent = "aia-theme-change";

function currentTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function setTheme(theme: "dark" | "light") {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function subscribe(notify: () => void) {
  function synchronize(event: StorageEvent) {
    if (event.key !== themeStorageKey && event.key !== null) return;
    setTheme(event.newValue === "dark" ? "dark" : "light");
    notify();
  }
  window.addEventListener(themeEvent, notify);
  window.addEventListener("storage", synchronize);
  return () => {
    window.removeEventListener(themeEvent, notify);
    window.removeEventListener("storage", synchronize);
  };
}

export function ThemeToggle({ className, showLabel }: { className?: string; showLabel?: boolean }) {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light");
  const label = theme === "light" ? "Switch to dark mode" : "Switch to light mode";

  return (
    <button type="button" className={className} aria-label={label} title={label} onClick={() => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      setTheme(next);
      try {
        localStorage.setItem(themeStorageKey, next);
      } catch {}
      window.dispatchEvent(new Event(themeEvent));
    }}>
      <Icon name={theme === "light" ? "moon" : "sun"} />
      {showLabel && <span>{label}</span>}
    </button>
  );
}
