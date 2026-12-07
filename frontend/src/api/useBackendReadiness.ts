import { useEffect, useSyncExternalStore } from "react";
import { ensureBackendReady, getBackendReadiness, subscribeBackendReadiness } from "./backendReadiness";

// Check only on visits or a visible return; never keep an idle service awake.
export function useBackendReadiness() {
  const readiness = useSyncExternalStore(subscribeBackendReadiness, getBackendReadiness, getBackendReadiness);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void ensureBackendReady();
    };
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return readiness;
}
