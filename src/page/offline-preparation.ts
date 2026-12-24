import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { z } from "zod";
import { DINER_WORKER_VERSION } from "../shared/constants";

const ReplySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("OFFLINE_GAMES_PROGRESS"), completed: z.number().int().nonnegative(), total: z.number().int().positive() }),
  z.strictObject({ type: z.literal("OFFLINE_GAMES_READY"), completed: z.number().int().nonnegative(), total: z.number().int().positive(), failed: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal("OFFLINE_GAMES_ERROR") }),
]);
type Props = {
  t: (key: string, values?: Record<string, string>) => string;
  configUrl: string; config: unknown;
};
type Status = { phase: "idle" | "preparing" | "ready" | "partial" | "error"; completed: number; total: number };

async function activeWorker(): Promise<ServiceWorker> {
  if (!("serviceWorker" in navigator)) throw new Error("offline_unavailable");
  const script = new URL("/diner-sw.js", location.origin);
  script.searchParams.set("version", DINER_WORKER_VERSION);
  const registration = await navigator.serviceWorker.register(script.href, { scope: "/", type: "module", updateViaCache: "none" });
  // A previous registration can still be active while the replacement installs.
  // Wait for the requested script before sending the preparation message.
  const target = await new Promise<ServiceWorker>((resolve, reject) => {
    const timeout = window.setTimeout(() => { window.clearInterval(poll); reject(new Error("offline_unavailable")); }, 20000);
    const check = () => {
      const active = registration.active;
      if (active?.scriptURL !== script.href || active.state !== "activated") return;
      window.clearTimeout(timeout); window.clearInterval(poll); resolve(active);
    };
    const poll = window.setInterval(check, 100);
    check();
  });
  // Retire the former per-restaurant worker so the root worker handles NFC redirects.
  const slug = new URL(location.href).pathname.match(/^\/r\/([a-z0-9]+(?:-[a-z0-9]+)*)/u)?.[1];
  if (slug) {
    const old = await navigator.serviceWorker.getRegistration("/r/" + slug);
    const oldScript = old?.active?.scriptURL ?? old?.installing?.scriptURL ?? old?.waiting?.scriptURL;
    if (oldScript && new URL(oldScript).pathname === "/r/" + slug + "/service-worker.js") await old?.unregister();
  }
  return target;
}

export function OfflinePreparation(props: Props) {
  const latest = useRef(props);
  latest.current = props;
  const running = useRef(false);
  const attempts = useRef(0);
  const [status, setStatus] = useState<Status>({ phase: "idle", completed: 0, total: 0 });
  const prepare = async () => {
    if (running.current || !navigator.onLine) return;
    running.current = true;
    attempts.current += 1;
    setStatus({ phase: "preparing", completed: 0, total: 0 });
    try {
      const target = await activeWorker();
      const channel = new MessageChannel();
      const timeout = window.setTimeout(() => {
        channel.port1.close(); running.current = false;
        setStatus((current) => current.phase === "preparing" ? { ...current, phase: "partial" } : current);
      }, 180_000);
      const finish = () => { window.clearTimeout(timeout); channel.port1.close(); running.current = false; };
      channel.port1.onmessage = (event: MessageEvent<unknown>) => {
        const reply = ReplySchema.safeParse(event.data);
        if (!reply.success) return;
        if (reply.data.type === "OFFLINE_GAMES_PROGRESS") {
          setStatus({ phase: "preparing", completed: reply.data.completed, total: reply.data.total }); return;
        }
        finish();
        if (reply.data.type === "OFFLINE_GAMES_ERROR") setStatus({ phase: "error", completed: 0, total: 0 });
        else setStatus({ phase: reply.data.failed === 0 ? "ready" : "partial", completed: reply.data.completed, total: reply.data.total });
      };
      channel.port1.onmessageerror = () => { finish(); setStatus({ phase: "error", completed: 0, total: 0 }); };
      const current = latest.current;
      target.postMessage({ type: "PREPARE_OFFLINE_PAGE", configUrl: current.configUrl, config: current.config }, [channel.port2]);
    } catch {
      running.current = false;
      setStatus({ phase: "error", completed: 0, total: 0 });
    }
  };
  useEffect(() => {
    attempts.current = 0;
    void prepare();
    const onOnline = () => { attempts.current = 0; void prepare(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [props.configUrl]);
  useEffect(() => {
    if ((status.phase !== "partial" && status.phase !== "error") || !navigator.onLine || attempts.current >= 3) return;
    const timer = window.setTimeout(() => void prepare(), attempts.current * 2000);
    return () => window.clearTimeout(timer);
  }, [status.phase]);
  useEffect(() => {
    if (status.phase !== "ready") return;
    const timer = window.setTimeout(() => setStatus({ phase: "idle", completed: 0, total: 0 }), 3000);
    return () => window.clearTimeout(timer);
  }, [status.phase]);
  if (status.phase === "idle") return null;
  const { t } = props;
  return h("aside", { class: "offline-auto-status", "aria-live": "polite" },
    h("p", { role: status.phase === "partial" || status.phase === "error" ? "alert" : "status" },
      status.phase === "preparing" ? t("offlineAutoPreparing") :
      status.phase === "ready" ? t("offlineAutoReady") :
      status.phase === "partial" ? t("offlineAutoPartial") : t("gamesOfflineError")),
    (status.phase === "partial" || status.phase === "error") && h("button", { type: "button", class: "diner-button secondary", onClick: () => { attempts.current = 0; void prepare(); } }, t("retry")),
  );
}

