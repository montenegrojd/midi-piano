import { useCallback, useEffect, useState } from "react";
import { DEFAULT_CLICK_OUTPUT, parseClickOutput, type ClickOutputSettings } from "@/lib/clickOutput";

const KEY = "clickOutput";

/** The click's output settings, remembered per browser. Shared by every drill. */
export function useClickOutputSettings() {
  const [settings, setSettings] = useState<ClickOutputSettings>(DEFAULT_CLICK_OUTPUT);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setSettings(parseClickOutput(JSON.parse(saved)));
    } catch {
      // storage unavailable or corrupt — the defaults are fine
    }
  }, []);

  const update = useCallback((patch: Partial<ClickOutputSettings>) => {
    setSettings((prev) => {
      const next = parseClickOutput({ ...prev, ...patch });
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return { settings, update };
}
