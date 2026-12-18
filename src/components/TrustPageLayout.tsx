import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

export function TrustPageLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft className="size-4" /> Back to Pune RideMate
          </Link>
          <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Pune RideMate
          </span>
        </div>

        <header className="space-y-2 border-b border-border pb-4">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </header>

        <article className="space-y-5 text-sm leading-relaxed text-muted-foreground">
          {children}
        </article>

        <footer className="flex flex-wrap gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
          <Link to="/how-it-works" className="hover:text-foreground hover:underline">
            How It Works
          </Link>
          <Link to="/safety" className="hover:text-foreground hover:underline">
            Safety
          </Link>
          <Link to="/terms" className="hover:text-foreground hover:underline">
            Terms
          </Link>
          <Link to="/privacy" className="hover:text-foreground hover:underline">
            Privacy
          </Link>
        </footer>
      </div>
    </main>
  );
}
