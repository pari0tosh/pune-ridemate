import { useEffect, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "rm-install-dismissed";

/** Nudge to install the PWA. Android/Chrome: native prompt. iOS: Share-menu instructions. */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY)) return undefined;
      const nav = navigator as Navigator & { standalone?: boolean };
      if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone) return;
      if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
        setIos(true);
        setShow(true);
        return undefined;
      }
      const onBip = (e: Event) => {
        e.preventDefault();
        setDeferred(e as InstallEvent);
        setShow(true);
      };
      window.addEventListener("beforeinstallprompt", onBip);
      return () => window.removeEventListener("beforeinstallprompt", onBip);
    } catch {
      return undefined; /* ignore storage/matchMedia failures */
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ }
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch { /* ignore */ }
    dismiss();
  };

  return (
    <div
      role="region"
      aria-label="Install app"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-2xl"
    >
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-xl">
        {ios ? <Share2 className="size-5 text-primary" /> : <Download className="size-5 text-primary" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Add RideMate to your Home Screen</p>
        <p className="text-xs text-muted-foreground">
          {ios ? <>Tap the Share icon, then <span className="font-medium text-foreground">Add to Home Screen</span>.</> : "Open it like a real app — one tap from your home screen."}
        </p>
      </div>
      {ios ? (
        <Button size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Dismiss" onClick={dismiss}>
          <X className="size-4" />
        </Button>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" className="h-9" onClick={install}>Install</Button>
          <Button size="icon" variant="ghost" className="size-8" aria-label="Dismiss" onClick={dismiss}>
            <X className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
