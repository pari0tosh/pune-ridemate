import { useEffect, useState } from "react";
import { Star, X } from "lucide-react";
import { searchAddress } from "@/lib/geocode";
import { isFavorite, loadFavorites, toggleFavorite } from "@/lib/favorites";
import { searchPlaces, type Place } from "@/lib/pune";

export function PlaceSearch({
  icon,
  placeholder,
  value,
  onChange,
  action,
}: {
  icon: React.ReactNode;
  placeholder: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  action?: React.ReactNode;
}) {
  const [q, setQ] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<Place[]>([]);
  const [favs, setFavs] = useState<Place[]>([]);

  useEffect(() => {
    if (!open) setQ(value?.name ?? "");
  }, [value?.name, open]);

  useEffect(() => {
    if (!open || q.trim().length < 3) {
      setRemote([]);
      return;
    }
    const ac = new AbortController();
    const t = setTimeout(
      () =>
        searchAddress(q, ac.signal)
          .then(setRemote)
          .catch(() => {}),
      400,
    );
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q, open]);

  const local = searchPlaces(q);
  const results = [
    ...local,
    ...remote.filter(
      (r) =>
        !local.some(
          (l) =>
            l.name === r.name ||
            (Math.abs(l.lat - r.lat) < 0.001 && Math.abs(l.lng - r.lng) < 0.001),
        ),
    ),
  ];
  const needle = q.trim().toLowerCase();
  const favResults = favs
    .filter((f) => !needle || f.name.toLowerCase().includes(needle))
    .filter(
      (f) =>
        !results.some(
          (r) =>
            r.name === f.name ||
            (Math.abs(r.lat - f.lat) < 0.001 && Math.abs(r.lng - f.lng) < 0.001),
        ),
    );

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl px-2">
        {icon}
        <input
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          placeholder={placeholder}
          value={open ? q : (value?.name ?? "")}
          onFocus={() => {
            setQ(value?.name ?? "");
            setFavs(loadFavorites());
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            const next = e.target.value;
            setQ(next);
            if (!next.trim() && value) onChange(null);
          }}
        />
        {(value || (open && q)) && (
          <button
            type="button"
            aria-label="Clear place"
            className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
            onMouseDown={(e) => {
              e.preventDefault();
              setQ("");
              onChange(null);
            }}
          >
            <X className="size-4" />
          </button>
        )}
        {action}
      </div>
      {open && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-2xl">
          {favResults.length > 0 && (
            <>
              <li className="px-3 pt-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Favourites
              </li>
              {favResults.map((p) => (
                <li key={`fav-${p.name}-${p.lat}`} className="flex items-center">
                  <button
                    type="button"
                    className="min-w-0 flex-1 rounded-lg px-3 py-3 text-left text-sm hover:bg-accent active:bg-accent"
                    onMouseDown={() => {
                      onChange(p);
                      setQ(p.name);
                      setOpen(false);
                    }}
                  >
                    {p.name}
                    <span className="text-muted-foreground">, Pune</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Remove from favourites"
                    className="shrink-0 p-2 text-primary"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setFavs(toggleFavorite(favs, p));
                    }}
                  >
                    <Star className="h-4 w-4 fill-current" />
                  </button>
                </li>
              ))}
              {results.length > 0 && <li className="mx-3 my-1 border-t border-border" />}
            </>
          )}
          {results.length === 0 && favResults.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              {q.trim().length < 3 ? "Type an area, street or landmark" : "Searching Pune…"}
            </li>
          )}
          {results.map((p) => {
            const fav = isFavorite(favs, p);
            const detail = (p as { detail?: string }).detail;
            return (
              <li key={`${p.name}-${p.lat}`} className="flex items-center">
                <button
                  type="button"
                  className="min-w-0 flex-1 rounded-lg px-3 py-3 text-left text-sm hover:bg-accent active:bg-accent"
                  onMouseDown={() => {
                    onChange(p);
                    setQ(p.name);
                    setOpen(false);
                  }}
                >
                  {p.name}
                  {detail ? (
                    <span className="block truncate text-xs text-muted-foreground">{detail}</span>
                  ) : (
                    <span className="text-muted-foreground">, Pune</span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={fav ? "Remove from favourites" : "Save to favourites"}
                  className={`shrink-0 p-2 ${fav ? "text-primary" : "text-muted-foreground"}`}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setFavs(toggleFavorite(favs, p));
                  }}
                >
                  <Star className={`h-4 w-4 ${fav ? "fill-current" : ""}`} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
