import { BackendConsole } from "@/components/backend-console";
import { AppShell } from "@/components/shell/app-shell";

export default function BackendPage() {
  return (
    <AppShell>
      <BackendConsole />
    </AppShell>
  );
}
