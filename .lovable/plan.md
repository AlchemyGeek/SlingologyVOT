# Multi-Aircraft (N Number) Support — Plan

Implement the spec v1.1 multi-aircraft features. Resolved decisions: **keep purple accent**, **keep current 24/30-day currency color scheme**, **keep Sites included in exports/sync**.

## 1. Data model (`src/lib/vot-storage.ts`)

- Add `tailNumber: string` (required) to `VotEntry`. Uppercase enforced on input.
- New key `vot.lastTail` — N number of the most recently saved entry.
- `addEntry` updates `vot.lastTail` on save.
- Import merge already preserves all entry fields (typed cast); `tailNumber` flows through JSON/QR sync unchanged. Excel/TXT exports gain an **Aircraft** column/line.
- Legacy entries without `tailNumber`: treated as `""` — they appear under "All Aircraft" but not in the N-number list. No data migration.

## 2. New Check screen (`src/pages/NewCheck.tsx`)

- N Number field between Date/Time and Site selector, pre-populated from `vot.lastTail` (empty if none). Editable without confirmation.
- Uppercase transform on input; required for Save (button disabled until N Number, Location, Deviation populated — Method/site flow unchanged).
- Sign & Save confirmation dialog gains an **Aircraft** row.
- On save: store `tailNumber` on the entry and update `vot.lastTail`.
- Site autofill unchanged.

## 3. Status header (`src/components/AppShell.tsx`)

Replace the current global last-check badge with the spec's per-aircraft header:

- **Left:** selected N number; tappable with chevron `›` when 2+ N numbers exist (tap cycles alphabetically, wraps). Hidden chevron + non-interactive for a single aircraft. `No aircraft on record` when empty.
- **Right:** days-remaining display — large number + `days remaining` label, computed as `30 − days since most recent signed PASS entry for the selected tail`.
  - Most recent signed entry is FAIL → show `—` with FAIL label.
  - No signed entry for that tail → `No check on record`.
- **Colors (current scheme kept):** green when ≤24 days elapsed (>5 remaining), amber 25–30 (0–5 remaining), red when expired / FAIL / no check.
- Header selection independent of History filter; not persisted — defaults to `vot.lastTail` on each load.
- Keep the existing `Days remain` chip info merged into this header (it already shows elapsed + remaining; restructure to spec layout).

## 4. History screen (`src/pages/History.tsx`)

- **Aircraft filter dropdown** in the header, left of Export: `All Aircraft` (default) + distinct tail numbers from entries, alphabetical. Not persisted between sessions.
- **Summary strip:** Total / Pass / Fail counts reflect the active filter.
- Entry rows add the N number (when filtering is off, or always — small, recessive).
- **Exports respect the filter:** xlsx/txt/json contain only filtered entries; filenames become `SlingologyVOT-N5512E-log-YYYY-MM-DD.*` when filtered, existing names when "All Aircraft".
- QR sync (Sync to Another Device) also respects the filter for entries (Sites always included in full).

## 5. Exports (`src/lib/vot-exports.ts`)

- XLSX: add **Aircraft** column after Date.
- TXT: add `Aircraft:  [N NUMBER]` line per block.
- JSON: unchanged (full entry objects already serialize).

## 6. Out of scope (per spec §11, unchanged)

- No cloud accounts, no per-aircraft alerts, no aircraft profiles beyond the tail string, no renaming/merging tails, no CSV export.

## Files touched

- `src/lib/vot-storage.ts` — `tailNumber`, `vot.lastTail` helpers
- `src/pages/NewCheck.tsx` — N number field, prefill, save
- `src/components/AppShell.tsx` — per-aircraft status header with cycling
- `src/pages/History.tsx` — filter dropdown, filtered summary/exports, N number in rows
- `src/lib/vot-exports.ts` — Aircraft column/line
- Version bump to v26.05.03 in `AppShell.tsx` footer
