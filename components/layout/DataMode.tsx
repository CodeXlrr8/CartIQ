"use client";

import { createContext, useContext } from "react";
import type { DataMode } from "@/lib/providers/types";
import { useCartIQStore } from "@/lib/store";

const DefaultMode = createContext<DataMode>("demo");
export function ModeProvider({mode,children}: {mode:DataMode;children:React.ReactNode}) {
  return <DefaultMode.Provider value={mode}>{children}</DefaultMode.Provider>;
}
export function useDataMode() {
  const fallback = useContext(DefaultMode);
  return useCartIQStore(s=>s.hydrated ? s.dataMode ?? fallback : fallback);
}
export function ModeToggle() {
  const mode = useDataMode();
  const change = useCartIQStore(s=>s.setDataMode);
  return <label className="flex flex-wrap items-center gap-2 text-xs text-cq-muted">
    Data mode
    <select aria-label="Data mode" value={mode} className="max-w-full rounded-lg border border-cq-border bg-cq-surface p-1 text-cq-text" onChange={e=>change(e.target.value==="live" ? "live":"demo")}>
      <option value="demo">Demo</option><option value="live">Live</option>
    </select>
  </label>;
}
