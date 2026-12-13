import { useEffect, useState } from 'react';

interface InstallEvent extends Event { prompt(): Promise<void> }

/** Returns a function that shows Android/Chrome's native "Install app" prompt, or null when it is unavailable or already installed. */
export function useInstallPrompt() {
  const [ev, setEv] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const onInstalled = () => setEv(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  return ev ? () => { ev.prompt().finally(() => setEv(null)); } : null;
}
