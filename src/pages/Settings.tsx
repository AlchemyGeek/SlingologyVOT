import { useEffect, useRef, useState } from "react";
import { QrCode, Upload, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/hooks/use-toast";
import { findSimilarEntries, getDefaultTail, mergeEntries, mergeSites, saveDefaultTail, savePilot, effectiveTimestamp, type VotEntry } from "@/lib/vot-storage";
import { usePilot } from "@/lib/vot-hooks";
import { parseImportFile, type ImportPayload } from "@/lib/vot-exports";
import { SyncScannerScreen } from "@/components/SyncScannerScreen";
import { DriveSyncCard } from "@/components/DriveSyncCard";

const Settings = () => {
  const pilot = usePilot();
  const [fullName, setFullName] = useState("");
  const [cert, setCert] = useState("");
  const [defaultTail, setDefaultTail] = useState(() => getDefaultTail());
  const [savedHint, setSavedHint] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ImportPayload | null>(null);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Incoming entries that match an existing entry by content (not ID)
  const similar = pending ? findSimilarEntries(pending.entries) : [];

  useEffect(() => {
    setFullName(pilot?.fullName ?? "");
    setCert(pilot?.certificateNumber ?? "");
  }, [pilot]);

  const handleSave = () => {
    if (!fullName.trim()) {
      toast({ title: "Full name is required", variant: "destructive" });
      return;
    }
    if (!defaultTail.trim()) {
      toast({ title: "Default aircraft N number is required", variant: "destructive" });
      return;
    }
    savePilot({ fullName: fullName.trim(), certificateNumber: cert.trim() || undefined });
    saveDefaultTail(defaultTail);
    setSavedHint(true);
    setTimeout(() => setSavedHint(false), 1500);
    toast({ title: "Pilot identity saved" });
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      const entries = parseImportFile(text);
      setPending(entries);
    } catch (err) {
      toast({
        title: "Could not read backup",
        description: err instanceof Error ? err.message : "Invalid file",
        variant: "destructive",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    const addedEntries = mergeEntries(pending.entries);
    const addedSites = mergeSites(pending.sites);
    setPending(null);
    const parts: string[] = [];
    if (addedEntries) parts.push(`${addedEntries} ${addedEntries === 1 ? "entry" : "entries"}`);
    if (addedSites) parts.push(`${addedSites} ${addedSites === 1 ? "site" : "sites"}`);
    toast({ title: parts.length ? `Imported ${parts.join(" and ")}.` : "No new items found." });
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Pilot Identity
        </h2>
        <div className="rounded-xl border border-border bg-card p-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Full Name <span className="text-destructive">*</span></Label>
            <Input
              id="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Stathis Kanakaris"
              autoComplete="name"
            />
            <p className="text-xs text-muted-foreground">Used as the electronic signature on every log entry.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cert">Certificate Number (optional)</Label>
            <Input
              id="cert"
              value={cert}
              onChange={(e) => setCert(e.target.value)}
              placeholder="e.g. 1234567"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="defaultTail">Default Aircraft N Number <span className="text-destructive">*</span></Label>
            <Input
              id="defaultTail"
              value={defaultTail}
              onChange={(e) => setDefaultTail(e.target.value.toUpperCase())}
              placeholder="e.g. N12345"
              autoComplete="off"
              className="uppercase"
            />
            <p className="text-xs text-muted-foreground">
              Used for entries without an N number (legacy or imported records) and as the default aircraft in the header.
            </p>
          </div>
          <Button onClick={handleSave} className="w-full bg-primary hover:bg-primary-glow text-primary-foreground">
            {savedHint ? "Saved ✓" : "Save"}
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Data Management
        </h2>
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Receive entries and sites from another device by scanning a sync code, or restore from a JSON backup file.
          </p>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setImportSheetOpen(true)}
          >
            <Upload className="h-4 w-4 mr-1.5" />
            Import Data
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Google Drive Sync
        </h2>
        <DriveSyncCard />
      </section>

      <Sheet open={importSheetOpen} onOpenChange={setImportSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Import Data</SheetTitle>
            <SheetDescription>Choose how to bring data into this device.</SheetDescription>
          </SheetHeader>
          <div className="mt-4 grid gap-2">
            <Button
              variant="outline"
              className="justify-start h-12"
              onClick={() => {
                setImportSheetOpen(false);
                setScannerOpen(true);
              }}
            >
              <QrCode className="h-4 w-4 mr-2" /> Scan QR Code
            </Button>
            <Button
              variant="outline"
              className="justify-start h-12"
              onClick={() => {
                setImportSheetOpen(false);
                fileInputRef.current?.click();
              }}
            >
              <FileUp className="h-4 w-4 mr-2" /> Import from File
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <SyncScannerScreen
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onScanned={(payload) => setPending(payload)}
      />

      <p className="text-xs text-muted-foreground text-center">
        All data stays on this device, unless you turn on Google Drive sync.
      </p>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Import {pending?.entries.length ?? 0} entries and {pending?.sites.length ?? 0} sites?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>Existing items with the same ID will not be overwritten.</p>
                {pending && similar.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
                    <p className="font-medium text-foreground">
                      {similar.length} incoming {similar.length === 1 ? "entry looks" : "entries look"} similar to {similar.length === 1 ? "one" : "ones"} already on this device (same aircraft, location, date, and deviation):
                    </p>
                    <ul className="text-xs space-y-0.5 max-h-32 overflow-y-auto">
                      {similar.map((e: VotEntry) => (
                        <li key={e.id}>
                          • {e.tailNumber || "—"} · {e.location} · {new Date(effectiveTimestamp(e)).toLocaleDateString()} · {e.deviationDeg > 0 ? "+" : ""}{e.deviationDeg}°
                        </li>
                      ))}
                    </ul>
                    <p>They will be added as separate entries — nothing is removed automatically. You can delete duplicates afterwards from History.</p>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmImport} className="bg-primary hover:bg-primary-glow text-primary-foreground">
              {similar.length > 0 ? "Import Anyway" : "Import"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Settings;
