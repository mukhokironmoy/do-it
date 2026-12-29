import { createContext, useContext, useLayoutEffect, useState } from "react";

export const Presentation = createContext<
  | (ReturnType<typeof usePreferences> & {
      owner: string;
      overlay: "navigation" | "overview" | null;
      setOverlay: (overlay: "navigation" | "overview" | null) => void;
    })
  | null
>(null);
export function usePresentation() {
  const value = useContext(Presentation);
  if (!value) throw new Error("Presentation provider missing");
  return value;
}

export type Preferences = {
  version: 1;
  theme: "system" | "light" | "dark";
  accent: "blue" | "green" | "purple";
  collapsed: boolean;
  listWidths: Record<string, number>;
  overviewWidth: number;
  overviewOpen: boolean;
  layout: "vertical" | "columns";
  sections: Record<string, boolean>;
};
const defaults: Preferences = {
  version: 1,
  theme: "system",
  accent: "blue",
  collapsed: false,
  listWidths: {},
  overviewWidth: 320,
  overviewOpen: true,
  layout: "vertical",
  sections: {},
};
const clamp = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function read(key: string): Preferences {
  try {
    const p = record(JSON.parse(localStorage.getItem(key) ?? "null"));
    if (p.version !== 1) return defaults;
    return {
      version: 1,
      theme: p.theme === "light" || p.theme === "dark" ? p.theme : "system",
      accent: p.accent === "green" || p.accent === "purple" ? p.accent : "blue",
      collapsed: p.collapsed === true,
      listWidths: Object.fromEntries(
        Object.entries(record(p.listWidths)).map(([id, width]) => [
          id,
          clamp(width, 280, 220, 480),
        ]),
      ),
      overviewWidth: clamp(p.overviewWidth, 320, 260, 480),
      overviewOpen: p.overviewOpen !== false,
      layout: p.layout === "columns" ? "columns" : "vertical",
      sections: Object.fromEntries(
        Object.entries(record(p.sections)).filter(
          ([, value]) => typeof value === "boolean",
        ),
      ) as Record<string, boolean>,
    };
  } catch {
    return defaults;
  }
}

// Presentation only: never put credentials, task content or planner state here.
export function usePreferences(owner: string) {
  const key = "do-it:preferences:v1:" + owner;
  const [preferences, setPreferences] = useState(() => read(key));
  const [storageFailed, setStorageFailed] = useState(false);
  useLayoutEffect(() => {
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        preferences.theme === "system"
          ? scheme.matches
            ? "dark"
            : "light"
          : preferences.theme;
      document.documentElement.dataset.accent = preferences.accent;
    };
    apply();
    scheme.addEventListener("change", apply);
    return () => {
      scheme.removeEventListener("change", apply);
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.accent;
    };
  }, [preferences.theme, preferences.accent]);
  function update(change: Partial<Omit<Preferences, "version">>) {
    const next = { ...preferences, ...change };
    setPreferences(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }
  return { preferences, update, storageFailed };
}
