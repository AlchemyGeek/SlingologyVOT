// Domain types and localStorage helpers for SlingologyVOT.

export interface Pilot {
  fullName: string;
  certificateNumber?: string;
}

export type VotMethod =
  | "vot"
  | "repair_station"
  | "ground_checkpoint"
  | "airborne_checkpoint"
  | "dual_vor";

export const VOT_METHODS: { code: VotMethod; label: string; tolerance: number }[] = [
  { code: "vot", label: "VOT", tolerance: 4 },
  { code: "repair_station", label: "Certified repair station test signal", tolerance: 4 },
  { code: "ground_checkpoint", label: "Designated surface checkpoint", tolerance: 4 },
  { code: "airborne_checkpoint", label: "Designated airborne checkpoint", tolerance: 6 },
  { code: "dual_vor", label: "Dual VOR system check", tolerance: 4 },
];

export function methodLabel(code?: VotMethod): string {
  return VOT_METHODS.find((m) => m.code === code)?.label ?? "";
}
export function methodTolerance(code?: VotMethod): number | null {
  return VOT_METHODS.find((m) => m.code === code)?.tolerance ?? null;
}
export function evaluateEntry(e: { method?: VotMethod; deviationDeg: number }): "PASS" | "FAIL" | null {
  const tol = methodTolerance(e.method);
  if (tol === null) return null;
  return Math.abs(e.deviationDeg) <= tol ? "PASS" : "FAIL";
}

export interface VotEntry {
  id: string;
  /** Aircraft tail number, e.g. "N12345". Uppercase. May be absent on legacy entries. */
  tailNumber?: string;
  method?: VotMethod;
  /** ISO timestamp captured automatically when the New Check screen opened. */
  autoTimestamp: string;
  /** ISO timestamp set by the pilot if they edited the time. */
  userTimestamp?: string;
  timeOverridden: boolean;
  location: string;
  /** Bearing error in degrees, e.g. -3.5, +1.0 */
  deviationDeg: number;
  notes?: string;
  signed: boolean;
  signedBy: string;
  /** Certificate number of the pilot at the moment of signing. Snapshotted so imports preserve original signer. */
  signedByCert?: string;
  /** ISO timestamp of the moment of signing. */
  signedAt: string;
}

const PILOT_KEY = "vot.pilot";
const ENTRIES_KEY = "vot.entries";
const LAST_TAIL_KEY = "vot.lastTail";
const DEFAULT_TAIL_KEY = "vot.defaultTail";

export function getLastTail(): string {
  return localStorage.getItem(LAST_TAIL_KEY) ?? "";
}

export function saveLastTail(tail: string) {
  const t = tail.trim().toUpperCase();
  if (t) localStorage.setItem(LAST_TAIL_KEY, t);
}

export function getDefaultTail(): string {
  return localStorage.getItem(DEFAULT_TAIL_KEY) ?? "";
}

export function saveDefaultTail(tail: string) {
  const t = tail.trim().toUpperCase();
  if (t) localStorage.setItem(DEFAULT_TAIL_KEY, t);
  else localStorage.removeItem(DEFAULT_TAIL_KEY);
  window.dispatchEvent(new Event("vot:pilot-changed"));
}

/** Effective tail for an entry: its own tail number, or the configured default when absent (legacy/imported entries). */
export function entryTail(e: VotEntry): string {
  return e.tailNumber || getDefaultTail();
}

export function getPilot(): Pilot | null {
  try {
    const raw = localStorage.getItem(PILOT_KEY);
    return raw ? (JSON.parse(raw) as Pilot) : null;
  } catch {
    return null;
  }
}

export function savePilot(p: Pilot) {
  localStorage.setItem(PILOT_KEY, JSON.stringify(p));
  window.dispatchEvent(new Event("vot:pilot-changed"));
}

export function getEntries(): VotEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_KEY);
    return raw ? (JSON.parse(raw) as VotEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveEntries(entries: VotEntry[]) {
  localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  window.dispatchEvent(new Event("vot:entries-changed"));
}

export function addEntry(entry: VotEntry) {
  const entries = getEntries();
  entries.push(entry);
  saveEntries(entries);
  if (entry.tailNumber) saveLastTail(entry.tailNumber);
}

export function deleteEntry(id: string) {
  saveEntries(getEntries().filter((e) => e.id !== id));
}

/**
 * Find incoming entries that look similar to existing ones (same aircraft,
 * location, date and deviation) but have different IDs — i.e. the same check
 * logged independently on two devices. Used to warn before import; never
 * blocks or drops data.
 */
export function findSimilarEntries(incoming: VotEntry[]): VotEntry[] {
  const existing = getEntries();
  const existingIds = new Set(existing.map((e) => e.id));
  return incoming.filter((inc) => {
    if (existingIds.has(inc.id)) return false; // exact duplicate — skipped on merge anyway
    const incDay = effectiveTimestamp(inc).slice(0, 10);
    return existing.some((ex) => {
      if (ex.id === inc.id) return false;
      return (
        (ex.tailNumber ?? "").toUpperCase() === (inc.tailNumber ?? "").toUpperCase() &&
        ex.location.trim().toLowerCase() === inc.location.trim().toLowerCase() &&
        ex.deviationDeg === inc.deviationDeg &&
        effectiveTimestamp(ex).slice(0, 10) === incDay
      );
    });
  });
}

export function mergeEntries(incoming: VotEntry[]): number {
  const existing = getEntries();
  const seen = new Set(existing.map((e) => e.id));
  const added: VotEntry[] = [];
  for (const e of incoming) {
    if (!seen.has(e.id)) {
      added.push(e);
      seen.add(e.id);
    }
  }
  if (added.length) saveEntries([...existing, ...added]);
  return added.length;
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `vot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function effectiveTimestamp(e: VotEntry): string {
  return e.timeOverridden && e.userTimestamp ? e.userTimestamp : e.autoTimestamp;
}

// ---------- Sites ----------

export interface VotSite {
  id: string;
  method: VotMethod;
  location: string;
  frequency: string; // "112.30"
  azimuth: number;   // 0..359
  note?: string;     // <=100 chars
  createdAt: string;
  updatedAt: string;
}

const SITES_KEY = "vot.sites";

export function getSites(): VotSite[] {
  try {
    const raw = localStorage.getItem(SITES_KEY);
    return raw ? (JSON.parse(raw) as VotSite[]) : [];
  } catch {
    return [];
  }
}

export function saveSites(sites: VotSite[]) {
  localStorage.setItem(SITES_KEY, JSON.stringify(sites));
  window.dispatchEvent(new Event("vot:sites-changed"));
}

export function addSite(site: VotSite) {
  saveSites([...getSites(), site]);
}

export function updateSite(id: string, patch: Partial<Omit<VotSite, "id" | "createdAt">>) {
  saveSites(
    getSites().map((s) =>
      s.id === id ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s,
    ),
  );
}

export function deleteSite(id: string) {
  saveSites(getSites().filter((s) => s.id !== id));
}

function siteKey(s: Pick<VotSite, "method" | "location" | "frequency" | "azimuth">): string {
  return [
    s.method,
    s.location.trim().toLowerCase(),
    s.frequency.trim(),
    Math.round(s.azimuth),
  ].join("|");
}

export function mergeSites(incoming: VotSite[]): number {
  const existing = getSites();
  const seenIds = new Set(existing.map((s) => s.id));
  const seenKeys = new Set(existing.map(siteKey));
  const added: VotSite[] = [];
  for (const s of incoming) {
    if (seenIds.has(s.id)) continue;
    const key = siteKey(s);
    if (seenKeys.has(key)) continue;
    added.push(s);
    seenIds.add(s.id);
    seenKeys.add(key);
  }
  if (added.length) saveSites([...existing, ...added]);
  return added.length;
}
