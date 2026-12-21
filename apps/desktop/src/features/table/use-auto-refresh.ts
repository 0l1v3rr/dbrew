import { useEffect } from "react";

export function useAutoRefresh(seconds: number, ready: boolean, reload: () => void): void {
  useEffect(() => {
    if (seconds === 0 || !ready) {
      return;
    }
    const timer = setTimeout(reload, seconds * 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [seconds, ready, reload]);
}
