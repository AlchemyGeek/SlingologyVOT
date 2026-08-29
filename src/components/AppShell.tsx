import { useMemo, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ChevronRight, ClipboardCheck, History as HistoryIcon, MapPin, Settings as SettingsIcon } from "lucide-react";
import logo from "@/assets/logo.png";
import { UpdateBanner } from "./UpdateBanner";
import { PullToRefresh } from "./PullToRefresh";
import { useDefaultTail, useEntries } from "@/lib/vot-hooks";
import { effectiveTimestamp, entryTail, evaluateEntry, getLastTail } from "@/lib/vot-storage";

const DAYS_VALID = 30;

const AircraftStatus = () => {
  const entries = useEntries();
  const defaultTail = useDefaultTail();

  // Distinct tail numbers present in the log, alphabetical.
  // Entries without a tail number fall back to the configured default aircraft.
  const tails = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      const t = entryTail(e);
      if (t) set.add(t);
    }
    return [...set].sort();
  }, [entries, defaultTail]);

  // Header selection: not persisted; defaults to last-used tail (or configured default) on each load.
  const [selected, setSelected] = useState<string>(() => {
    return getLastTail() || defaultTail;
  });
  const activeTail = tails.includes(selected) ? selected : tails[0] ?? "";

  const cycle = () => {
    if (tails.length < 2) return;
    const i = tails.indexOf(activeTail);
    setSelected(tails[(i + 1) % tails.length]);
  };

  if (tails.length === 0) {
    return (
      <div className="ml-auto flex items-center gap-3">
        <div className="flex flex-col items-end leading-tight" aria-label="No aircraft on record">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">No aircraft</span>
          <span className="text-sm font-semibold font-display text-muted-foreground">on record</span>
        </div>
      </div>
    );
  }

  // Entries for the selected tail, newest first.
  const forTail = entries
    .filter((e) => entryTail(e) === activeTail)
    .sort(
      (a, b) =>
        new Date(effectiveTimestamp(b)).getTime() - new Date(effectiveTimestamp(a)).getTime(),
    );
  const signed = forTail.filter((e) => e.signed);
  const latestSigned = signed[0];
  const latestPass = signed.find((e) => evaluateEntry(e) === "PASS");

  const lastFailed = latestSigned ? evaluateEntry(latestSigned) === "FAIL" : false;

  let big: string;
  let sub: string;
  let tone: string;
  let label: string;
  if (!latestSigned) {
    big = "—";
    sub = "No check on record";
    label = "status";
    tone = "bg-destructive/15 text-destructive border-destructive/30";
  } else if (lastFailed) {
    big = "—";
    sub = "FAIL";
    label = "days remaining";
    tone = "bg-destructive/15 text-destructive border-destructive/30";
  } else {
    const days = Math.floor(
      (Date.now() - new Date(effectiveTimestamp(latestPass ?? latestSigned)).getTime()) / 86_400_000,
    );
    const daysRemain = Math.max(0, DAYS_VALID - days);
    big = String(daysRemain);
    sub = daysRemain === 1 ? "day remaining" : "days remaining";
    label = "days remaining";
    tone =
      daysRemain >= 6
        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
        : daysRemain >= 1
        ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
        : "bg-destructive/15 text-destructive border-destructive/30";
    if (daysRemain === 0) {
      big = "0";
      sub = "EXPIRED";
    }
  }

  return (
    <div className="ml-auto flex items-center gap-3">
      <button
        type="button"
        onClick={cycle}
        disabled={tails.length < 2}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 -mx-1.5 enabled:hover:bg-muted/60 transition-colors"
        aria-label={tails.length > 1 ? `Aircraft ${activeTail} — tap to switch` : `Aircraft ${activeTail}`}
      >
        <span className="flex flex-col items-end leading-tight">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Aircraft</span>
          <span className="text-sm font-semibold font-display text-foreground">{activeTail}</span>
        </span>
        {tails.length > 1 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>
      <div
        className="flex flex-col items-end leading-tight"
        aria-label={`${activeTail}: ${sub}`}
        title={sub === "EXPIRED" || lastFailed ? "VOR cannot be used for IFR flight (14 CFR 91.171)" : undefined}
      >
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
        <span className={`mt-0.5 px-2 py-0.5 rounded-full border text-sm font-semibold font-display tabular-nums ${tone}`}>
          {big}
        </span>
        <span className="text-[9px] text-muted-foreground mt-0.5">{sub}</span>
      </div>
    </div>
  );
};

const tabs = [
  { to: "/", label: "New Check", icon: ClipboardCheck, end: true },
  { to: "/history", label: "History", icon: HistoryIcon },
  { to: "/sites", label: "Sites", icon: MapPin },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export const AppShell = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PullToRefresh />
      <header className="safe-top sticky top-0 z-30 bg-background/90 backdrop-blur border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <img src={logo} alt="SlingologyVOT logo" className="h-9 w-9 rounded-md" />
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-wide text-foreground">SLINGOLOGY</span>
            <span className="text-xs text-muted-foreground -mt-0.5">VOT · VOR Check Logger</span>
          </div>
          <AircraftStatus />
        </div>
      </header>

      <UpdateBanner />

      <main className="flex-1 w-full">
        <div className="max-w-2xl mx-auto px-4 pt-4 pb-28">
          <Outlet />
          <p className="text-[10px] text-muted-foreground text-center mt-6 opacity-60">
            v26.05.04
          </p>
        </div>
      </main>

      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur safe-bottom"
        aria-label="Primary"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-xs font-medium transition-colors ${
                    isActive
                      ? "text-accent"
                      : "text-muted-foreground hover:text-foreground"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`h-5 w-5 ${isActive ? "stroke-[2.25]" : ""}`} />
                    <span>{t.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
