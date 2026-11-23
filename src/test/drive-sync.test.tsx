import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DriveSyncCard } from "@/components/DriveSyncCard";
import { refreshDriveStatus, syncNow } from "@/lib/drive-sync";

vi.mock("@/lib/drive-sync", () => ({
  connectDrive: vi.fn(),
  disconnectDrive: vi.fn(),
  refreshDriveStatus: vi.fn().mockResolvedValue(undefined),
  syncNow: vi.fn().mockResolvedValue(undefined),
  useDriveState: vi.fn(() => ({ connected: true, syncing: false })),
  useSession: vi.fn(() => ({ user: { id: "pilot-1", email: "pilot@example.com" } })),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signOut: vi.fn() } },
}));

vi.mock("@/integrations/lovable/index", () => ({
  lovable: { auth: { signInWithOAuth: vi.fn() } },
}));

describe("manual Google Drive sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not sync when the signed-in settings card opens", async () => {
    render(<DriveSyncCard />);

    await waitFor(() => expect(refreshDriveStatus).toHaveBeenCalledOnce());
    expect(syncNow).not.toHaveBeenCalled();
  });

  it("syncs once when the pilot taps Sync now", async () => {
    render(<DriveSyncCard />);

    fireEvent.click(screen.getByRole("button", { name: "Sync now" }));

    await waitFor(() => expect(syncNow).toHaveBeenCalledOnce());
  });
});
