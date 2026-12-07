import { useMemo, useState } from "react";
import { CalendarDays, Download, Gauge, MapPin, Plane, QrCode, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SyncQrScreen } from "@/components/SyncQrScreen";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useEntries, usePilot, useSites } from "@/lib/vot-hooks";
import { deleteEntry, effectiveTimestamp, entryTail, evaluateEntry, methodLabel, methodTolerance, type VotEntry } from "@/lib/vot-storage";
import { exportJson, exportTxt, exportXlsx } from "@/lib/vot-exports";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

const fmtDeg = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}°`;

const HistoryRow = ({ e, onDelete }: { e: VotEntry; onDelete: (id: string) => void }) => {
  const [confirming, setConfirming] = useState(false);
  const result = evaluateEntry(e);
  const tol = methodTolerance(e.method);
  const mLabel = methodLabel(e.method);
  return (
    <li className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          {entryTail(e) && (
            <div className="flex items-center gap-1.5 text-sm font-mono text-muted-foreground" title={!e.tailNumber ? "Assumed from default aircraft (Settings)" : undefined}>
              <Plane className="h-4 w-4 shrink-0" />
              <span className="break-all">{entryTail(e)}{!e.tailNumber && " *"}</span>
            </div>
          )}
          <div className="flex items-start gap-2">
            <MapPin className="h-5 w-5 mt-0.5 shrink-0 text-accent" />
            <span className="text-lg font-semibold leading-snug break-words [overflow-wrap:anywhere]">{e.location}</span>
          </div>
        </div>
        <div className="flex items-start gap-1 shrink-0">
          {result && (
            <span className={"mt-2 rounded border px-2 py-1 text-xs font-semibold " + (result === "PASS" ? "bg-success/15 text-success border-success/30" : "bg-destructive/15 text-destructive border-destructive/30")}>
              {result}
            </span>
          )}
          {!confirming && (
            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label="Delete entry" title="Delete entry" onClick={() => setConfirming(true)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] gap-4 border-y border-border py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Gauge className="h-3.5 w-3.5" /> Deviation</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-accent break-words">{fmtDeg(e.deviationDeg)}</div>
        </div>
        <div className="min-w-0 border-l border-border pl-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Method &amp; limit</div>
          <div className="mt-1 text-sm font-medium leading-snug break-words">{mLabel || "—"}</div>
          {tol !== null && <div className="mt-1 text-sm font-mono text-muted-foreground">±{tol.toFixed(1)}°</div>}
        </div>
      </div>
      <div className="space-y-2 text-sm text-muted-foreground">
        <div className="flex items-start gap-2"><CalendarDays className="h-4 w-4 mt-0.5 shrink-0" /><span className="font-mono break-words">{fmtDate(effectiveTimestamp(e))}</span></div>
        <div className="flex items-start gap-2"><UserRound className="h-4 w-4 mt-0.5 shrink-0" /><span className="break-words [overflow-wrap:anywhere]">Signed by <span className="text-foreground">{e.signedBy}</span></span></div>
      </div>
      {e.notes && <p className="border-t border-border pt-3 text-sm text-muted-foreground whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{e.notes}</p>}
      {confirming && (
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-border">
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => onDelete(e.id)}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
          </Button>
        </div>
      )}
    </li>
  );
};

const History = () => {
  const entries = useEntries();
  const pilot = usePilot();
  const sites = useSites();
  const [exportOpen, setExportOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const [tailFilter, setTailFilter] = useState<string>("__all__");

  const tails = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      const t = entryTail(e);
      if (t) set.add(t);
    }
    return [...set].sort();
  }, [entries]);

  const sorted = useMemo(
    () =>
      [...entries]
        .filter((e) => tailFilter === "__all__" || entryTail(e) === tailFilter)
        .sort(
          (a, b) =>
            new Date(effectiveTimestamp(b)).getTime() -
            new Date(effectiveTimestamp(a)).getTime(),
        ),
    [entries, tailFilter],
  );

  const activeTail = tailFilter === "__all__" ? undefined : tailFilter;

  const onExport = (kind: "xlsx" | "txt" | "json") => {
    if (kind === "xlsx") exportXlsx(sorted, pilot?.certificateNumber, sites, activeTail);
    if (kind === "txt") exportTxt(sorted, sites, activeTail);
    if (kind === "json") exportJson(sorted, sites, activeTail);
    setExportOpen(false);
  };

  const startSync = () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      // Offline: route the user to the file fallback per spec.
      alert(
        "No internet connection. Use Export > JSON Backup and AirDrop to sync manually.",
      );
      return;
    }
    setExportOpen(false);
    setSyncOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">History</h1>
        <div className="flex items-center gap-2">
          {tails.length > 0 && (
            <Select value={tailFilter} onValueChange={setTailFilter}>
              <SelectTrigger className="h-9 w-[130px]" aria-label="Filter by aircraft">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Aircraft</SelectItem>
                {tails.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Sheet open={exportOpen} onOpenChange={setExportOpen}>
          <SheetTrigger asChild>
            <Button size="sm" variant="outline" disabled={sorted.length === 0 && sites.length === 0}>
              <Download className="h-4 w-4 mr-1.5" /> Export
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>Export VOT Log</SheetTitle>
              <SheetDescription>Sync to another device or download a copy.</SheetDescription>
            </SheetHeader>
            <div className="mt-4 grid gap-2">
              <Button variant="outline" className="justify-start h-12" onClick={startSync}>
                <QrCode className="h-4 w-4 mr-2" /> Sync to Another Device
              </Button>
              <Button variant="outline" className="justify-start h-12" onClick={() => onExport("xlsx")}>
                Excel (.xlsx)
              </Button>
              <Button variant="outline" className="justify-start h-12" onClick={() => onExport("txt")}>
                Plain Text (.txt)
              </Button>
              <Button variant="outline" className="justify-start h-12" onClick={() => onExport("json")}>
                JSON backup (.json)
              </Button>
            </div>
          </SheetContent>
        </Sheet>
        </div>
      </div>

      <SyncQrScreen
        open={syncOpen}
        onOpenChange={setSyncOpen}
        entries={sorted}
        sites={sites}
      />

      {sorted.length === 0 ? (
        <div className="text-center text-muted-foreground py-16 border border-dashed border-border rounded-xl">
          No VOT checks logged yet.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {sorted.map((e) => (
            <HistoryRow key={e.id} e={e} onDelete={deleteEntry} />
          ))}
        </ul>
      )}

      {sorted.length > 0 && (
        <div className="border-t border-border px-4 py-3 text-sm text-center text-muted-foreground font-mono">
          <span className="text-foreground font-medium">{sorted.length}</span> total
          {" · "}
          <span className="text-success font-medium">
            {sorted.filter((e) => evaluateEntry(e) === "PASS").length}
          </span>{" "}pass
          {" · "}
          <span className="text-destructive font-medium">
            {sorted.filter((e) => evaluateEntry(e) === "FAIL").length}
          </span>{" "}fail
        </div>
      )}
    </div>
  );
};

export default History;
