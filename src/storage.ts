import { useEffect, useState } from 'react';
export function useStored<T>(key: string, initial: T, onFail?: () => void) {
  const [value, set] = useState<T>(() => {
    try { const s = localStorage.getItem('wsl:' + key); return s ? (JSON.parse(s) as T) : initial; } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem('wsl:' + key, JSON.stringify(value)); } catch { onFail?.(); }
  }, [key, value]);
  return [value, set] as const;
}
