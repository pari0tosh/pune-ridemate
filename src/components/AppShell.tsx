import { Link } from "@tanstack/react-router";
import { Car, Home, Inbox, MessageCircle, Moon, ShieldCheck, Sun, User } from "lucide-react";
import { InstallPrompt } from "@/components/InstallPrompt";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/rides";

export type NavTab = "home" | "my-rides" | "requests" | "chats" | "profile";

export function AppShell({
  profile,
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  pendingIncomingCount,
  acceptedChatCount,
  showInstallPrompt,
  children,
}: {
  profile: Profile;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  pendingIncomingCount: number;
  acceptedChatCount: number;
  showInstallPrompt: boolean;
  children: React.ReactNode;
}) {
  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "home", label: "Home", icon: <Home className="size-4" /> },
    { id: "my-rides", label: "My Rides", icon: <Car className="size-4" /> },
    {
      id: "requests",
      label: "Requests",
      icon: <Inbox className="size-4" />,
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined,
    },
    {
      id: "chats",
      label: "Chats",
      icon: <MessageCircle className="size-4" />,
      badge: acceptedChatCount > 0 ? acceptedChatCount : undefined,
    },
    { id: "profile", label: "Profile", icon: <User className="size-4" /> },
  ];

  return (
    <main className="min-h-dvh bg-background text-foreground">
      {showInstallPrompt && <InstallPrompt />}
      <div className="mx-auto max-w-5xl px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] lg:pb-10">
        <header className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => onSelectTab("home")}
            className="text-left text-xl font-bold tracking-tight"
          >
            Pune <span className="text-primary">RideMate</span>
          </button>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === item.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      activeTab === item.id
                        ? "bg-primary-foreground text-primary"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTab("profile")}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-sm hover:bg-accent"
            >
              <span>{profile.avatar}</span>
              <span className="max-w-[7.5rem] truncate font-medium">{profile.display_name}</span>
              {(pendingIncomingCount > 0 || acceptedChatCount > 0) && (
                <span className="size-2 rounded-full bg-primary md:hidden" />
              )}
            </button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Toggle theme"
              onClick={onToggleTheme}
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">{children}</div>

          <aside className="hidden space-y-4 lg:block">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <ShieldCheck className="size-4 text-primary" /> How Pune RideMate works
              </h2>
              <ol className="space-y-2 text-xs text-muted-foreground">
                <li>1. Post or search a Pune route with your departure time.</li>
                <li>2. Send a join request — your number stays private.</li>
                <li>
                  3. Once accepted, coordinate pickup in the in-app chat and split the cab fare
                  directly.
                </li>
              </ol>
              <p className="rounded-xl bg-secondary/60 p-2.5 text-xs text-muted-foreground">
                Free for commuters. RideMate does not book cabs or handle payments.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Trust & Safety
              </p>
              <div className="flex flex-col gap-1.5 text-xs">
                <Link
                  to="/how-it-works"
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  How It Works
                </Link>
                <Link
                  to="/safety"
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  Safety Guidelines
                </Link>
                <Link
                  to="/terms"
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  Terms of Use
                </Link>
                <Link
                  to="/privacy"
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  Privacy Policy
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                activeTab === item.id ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <span className="relative">
                {item.icon}
                {item.badge !== undefined && (
                  <span className="absolute -right-2.5 -top-1.5 rounded-full bg-primary px-1 text-[9px] font-bold leading-tight text-primary-foreground">
                    {item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}
