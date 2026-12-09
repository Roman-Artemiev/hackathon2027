/* The deck's remote control for the live app (the same-origin iframe[data-live-app]). The presenter's
   clicker drives the live part: Next places the call, Next again starts the demo; Back hangs up or
   stops the demo. The app listens for these window events (components/shell/call-button.tsx,
   components/demo/demo-remote.tsx) and raises window.__rudolphRemote flags once it is listening, so
   a command sent while the app is still loading waits for it (up to 10s) instead of getting lost. */

type Command = { name: "call"; phase: "found" } | { name: "hangup" } | { name: "demo-start" } | { name: "demo-stop" };

const GROUP: Record<Command["name"], "call" | "demo"> = { call: "call", hangup: "call", "demo-start": "demo", "demo-stop": "demo" };

type AppWindow = Window & { __rudolphRemote?: Record<string, boolean>; CustomEvent: typeof CustomEvent };

export function sendToApp(cmd: Command) {
  const t0 = Date.now();
  const attempt = () => {
    const win = document.querySelector<HTMLIFrameElement>("iframe[data-live-app]")?.contentWindow as AppWindow | null | undefined;
    if (win?.__rudolphRemote?.[GROUP[cmd.name]]) {
      win.dispatchEvent(new win.CustomEvent(`rudolph:${cmd.name}`, { detail: cmd }));
      return;
    }
    if (Date.now() - t0 < 10_000) window.setTimeout(attempt, 200);
  };
  attempt();
}
