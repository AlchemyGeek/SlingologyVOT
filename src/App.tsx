import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/components/AppShell";
import NewCheck from "./pages/NewCheck";
import History from "./pages/History";
import Sites from "./pages/Sites";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound.tsx";
import GoogleDriveReturn from "./pages/oauth/GoogleDriveReturn";
import { useDriveAutoSync } from "@/lib/drive-sync";

const DriveAutoSync = () => {
  useDriveAutoSync();
  return null;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <DriveAutoSync />
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<NewCheck />} />
            <Route path="/history" element={<History />} />
            <Route path="/sites" element={<Sites />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="/oauth/google-drive/return" element={<GoogleDriveReturn />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
