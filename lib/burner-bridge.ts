import type { HaloExec } from "./card/keys";

const BRIDGE_WS_URL = "ws://127.0.0.1:32868/ws";
const NO_CARD = "No Burner card detected. Please place your Burner card on the reader and try again.";

interface BridgeMessage {
  event: string;
  uid: string | null;
  data: any;
}

interface BridgeSession {
  ready: Promise<void>;
  handle: string | null;
  failure?: Error;
  exec: HaloExec;
  close: (reason?: Error) => void;
}

let active: BridgeSession | null = null;

export function isCardConnected(): boolean {
  return !!active?.handle;
}

/** A short availability probe, independent of any card read in progress. */
export async function isBridgeRunning(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  return new Promise((resolve) => {
    let socket: WebSocket;
    try {
      socket = new window.WebSocket(BRIDGE_WS_URL);
    } catch {
      resolve(false);
      return;
    }
    const timeout = setTimeout(() => finish(false), 500);
    function finish(running: boolean) {
      clearTimeout(timeout);
      socket.onopen = socket.onerror = socket.onclose = null;
      socket.close();
      resolve(running);
    }
    socket.onopen = () => finish(true);
    socket.onerror = socket.onclose = () => finish(false);
  });
}

/** A socket, its handle and every pending command belong to exactly one attempt. */
function startSession(signal?: AbortSignal): BridgeSession {
  if (signal?.aborted) throw new DOMException("Card read cancelled", "AbortError");
  if (typeof window === "undefined") throw new Error("Bridge connection only works in browser");
  if (active) throw new Error("The USB reader is busy. Wait for the current operation to finish.");

  const socket = new window.WebSocket(BRIDGE_WS_URL);
  const pending = new Map<string, (error: Error | null, result?: any) => void>();
  const abort = () => close(new DOMException("Card read cancelled", "AbortError"));
  const timeout = setTimeout(() => close(new Error(NO_CARD)), 2000);

  let rejectReady: (error: Error) => void;
  const ready = new Promise<void>((resolve, reject) => {
    rejectReady = reject;
    socket.onmessage = (event) => {
      if (session.failure) return;
      let msg: BridgeMessage;
      try {
        msg = JSON.parse(event.data);
      } catch {
        close(new Error("Invalid response from HaLo Bridge. Please try again."));
        return;
      }

      if (msg?.event === "handle_added") {
        const handle = msg.data?.handle;
        if (!session.handle && typeof handle === "string" && handle) {
          session.handle = handle;
          clearTimeout(timeout);
          resolve();
        }
      } else if (msg?.event === "handle_removed" && session.handle && msg.data?.handle === session.handle) {
        close(new Error(NO_CARD));
      } else if (msg?.uid) {
        const complete = pending.get(msg.uid);
        if (!complete) return;
        if (msg.event === "exec_success") {
          const result = msg.data?.res;
          complete(result?.error ? new Error(result.error) : null, result);
        } else if (msg.event === "exec_exception") {
          const message = String(msg.data?.exception?.message || "Bridge command failed");
          if (message.includes("ERROR_CODE_WRONG_PWD")) {
            complete(new Error("Incorrect PIN. Please try again."));
          } else if (message.includes("NEEDS_CONSENT")) {
            // Keep the command pending through consent_success until exec_success.
            window.open(`http://localhost:32868/consent?uid=${msg.uid}`, "Burner PIN", "width=400,height=600");
          } else {
            complete(new Error(message));
          }
        }
      }
    };
  });

  function close(reason = new Error("HaLo Bridge disconnected. Please try again.")) {
    if (session.failure) return;
    session.failure = reason;
    if (active === session) active = null;
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
    socket.onmessage = socket.onerror = socket.onclose = null;
    rejectReady(reason);
    for (const complete of pending.values()) complete(reason);
    socket.close();
  }

  async function exec(command: Record<string, unknown>): Promise<any> {
    if (session.failure) throw session.failure;
    if (!session.handle) throw new Error("Not connected to bridge or no card present");

    const uid = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => close(new Error("Command timeout")), 30000);
      pending.set(uid, (error, result) => {
        clearTimeout(timer);
        pending.delete(uid);
        if (error) reject(error);
        else resolve(result);
      });

      try {
        socket.send(JSON.stringify({ uid, type: "exec_halo", handle: session.handle, command }));
      } catch {
        close(new Error("Failed to send command to HaLo Bridge. Please try again."));
      }
    });
  }

  const session: BridgeSession = { ready, handle: null, exec, close };
  active = session;
  socket.onerror = () => close(new Error("Failed to connect to HaLo Bridge"));
  socket.onclose = () => close();
  signal?.addEventListener("abort", abort, { once: true });
  return session;
}

/** Keep a scan's fallback commands and cleanup bound to the socket it opened. */
export async function withBridge<T>(operation: (exec: HaloExec) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const session = startSession(signal);
  try {
    await session.ready;
    const result = await operation(session.exec);
    if (session.failure) throw session.failure;
    return result;
  } catch (error) {
    // A scan can otherwise report "no keys" after a transport failure or abort.
    throw session.failure ?? error;
  } finally {
    session.close();
  }
}

export async function connectToBridge(): Promise<void> {
  return startSession().ready;
}

export async function execBridgeCommand(command: any): Promise<any> {
  if (!active) throw new Error("Not connected to bridge or no card present");
  return active.exec(command);
}

export function disconnectBridge() {
  active?.close();
}
