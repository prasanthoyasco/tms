import { useEffect, useRef } from "react";

interface ShortcutOptions {
  enabled: boolean;
  isAdmin: boolean;
  onNavigate: (page: string) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[role="dialog"], [role="combobox"], [cmdk-root]'));
}

export function useGlobalShortcuts({
  enabled,
  isAdmin,
  onNavigate,
}: ShortcutOptions) {
  const waitingForGoRef = useRef(false);
  const goTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const resetGo = () => {
      waitingForGoRef.current = false;
      if (goTimerRef.current !== null) {
        window.clearTimeout(goTimerRef.current);
        goTimerRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const key = e.key.toLowerCase();

      if (waitingForGoRef.current) {
        resetGo();
        if (key === "d") {
          e.preventDefault();
          onNavigate("dashboard");
        } else if (key === "t") {
          e.preventDefault();
          onNavigate("tasks");
        } else if (key === "p") {
          e.preventDefault();
          onNavigate("projects");
        } else if (key === "a") {
          e.preventDefault();
          onNavigate("attendance");
        } else if (key === "s") {
          e.preventDefault();
          onNavigate("settings");
        }
        return;
      }

      if (key === "g") {
        waitingForGoRef.current = true;
        goTimerRef.current = window.setTimeout(resetGo, 900);
        return;
      }

      if (key === "/") {
        e.preventDefault();
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "k", ctrlKey: true })
        );
        return;
      }

      if (key === "n" && isAdmin) {
        e.preventDefault();
        onNavigate("/tasks?new=1");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      resetGo();
    };
  }, [enabled, isAdmin, onNavigate]);
}
