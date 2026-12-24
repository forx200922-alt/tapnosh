interface TurnstileClient {
  render: (element: HTMLElement, options: { sitekey: string; execution: "execute"; appearance: "execute"; callback: (token: string) => void; "error-callback": () => void; "expired-callback": () => void }) => string;
  execute: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}
type TurnstileWindow = { turnstile?: TurnstileClient };

let scriptReady: Promise<TurnstileClient> | undefined;
let pending: Promise<string> | undefined;

export function getTurnstileToken(siteKey: string): Promise<string> {
  if (siteKey.length === 0) return Promise.reject(new Error("turnstile_failed"));
  if (pending !== undefined) return pending;
  pending = loadTurnstile().then((turnstile) => new Promise<string>((resolve, reject) => {
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden";
    document.body.appendChild(host);
    let widgetId = "";
    let timer = 0;
    const finish = (token?: string) => {
      window.clearTimeout(timer);
      if (widgetId !== "") turnstile.remove(widgetId);
      host.remove();
      pending = undefined;
      if (token === undefined) reject(new Error("turnstile_failed")); else resolve(token);
    };
    timer = window.setTimeout(() => finish(), 15_000);
    widgetId = turnstile.render(host, { sitekey: siteKey, execution: "execute", appearance: "execute", callback: (token) => finish(token), "error-callback": () => finish(), "expired-callback": () => finish() });
    turnstile.execute(widgetId);
  })).catch((exception: unknown) => { pending = undefined; throw exception; });
  return pending;
}

function loadTurnstile(): Promise<TurnstileClient> {
  const existing = (window as unknown as TurnstileWindow).turnstile;
  if (existing !== undefined) return Promise.resolve(existing);
  if (scriptReady !== undefined) return scriptReady;
  scriptReady = new Promise<TurnstileClient>((resolve, reject) => {
    let script = document.getElementById("tapnosh-turnstile-script") as HTMLScriptElement | null;
    if (script === null) {
      script = document.createElement("script"); script.id = "tapnosh-turnstile-script";
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; script.async = true; document.head.appendChild(script);
    }
    const timeout = window.setTimeout(() => reject(new Error("turnstile_failed")), 15_000);
    const poll = window.setInterval(() => {
      const turnstile = (window as unknown as TurnstileWindow).turnstile;
      if (turnstile !== undefined) { window.clearTimeout(timeout); window.clearInterval(poll); resolve(turnstile); }
    }, 50);
    script.addEventListener("error", () => { window.clearTimeout(timeout); window.clearInterval(poll); reject(new Error("turnstile_failed")); }, { once: true });
  }).catch((exception: unknown) => { scriptReady = undefined; throw exception; });
  return scriptReady;
}
