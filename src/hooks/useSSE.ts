"use client";
import { useState, useEffect, useCallback, useRef } from "react";

interface SSEEvent {
  event: string;
  data: unknown;
}

type Handler = (data: unknown) => void;

const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 30000;

// EventSource cannot send an Authorization header, so the stream is read with
// fetch. The token travels in the header only, never in the URL or logs.
class SharedStream {
  private readonly controller = new AbortController();
  private readonly statusListeners = new Set<(connected: boolean) => void>();
  private readonly handlers = new Map<string, Set<Handler>>();
  private isConnected = false;

  constructor(private readonly url: string, private readonly token: string) {
    void this.run();
  }

  onStatus(fn: (connected: boolean) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.isConnected);
    return () => {
      this.statusListeners.delete(fn);
    };
  }

  on(eventName: string, fn: Handler): () => void {
    let set = this.handlers.get(eventName);
    if (!set) {
      set = new Set();
      this.handlers.set(eventName, set);
    }
    set.add(fn);
    return () => {
      this.handlers.get(eventName)?.delete(fn);
    };
  }

  close() {
    this.controller.abort();
    this.statusListeners.clear();
    this.handlers.clear();
  }

  private setConnected(value: boolean) {
    if (this.isConnected === value) return;
    this.isConnected = value;
    this.statusListeners.forEach((fn) => fn(value));
  }

  private dispatch(eventName: string, raw: string) {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    this.handlers.get(eventName)?.forEach((fn) => fn(data));
  }

  private async run() {
    let delay = RECONNECT_MIN_MS;
    while (!this.controller.signal.aborted) {
      try {
        const res = await fetch(this.url, {
          headers: { Authorization: `Bearer ${this.token}`, Accept: "text/event-stream" },
          cache: "no-store",
          signal: this.controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          this.setConnected(false);
          this.close();
          return;
        }
        if (!res.ok || !res.body) throw new Error(`SSE request failed with ${res.status}`);
        this.setConnected(true);
        delay = RECONNECT_MIN_MS;
        await this.read(res.body);
      } catch {
        if (this.controller.signal.aborted) return;
      }
      this.setConnected(false);
      if (this.controller.signal.aborted) return;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, RECONNECT_MAX_MS);
    }
  }

  private async read(body: ReadableStream<Uint8Array>) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let end = buffer.indexOf("\n\n");
      while (end !== -1) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        this.parseBlock(block);
        end = buffer.indexOf("\n\n");
      }
    }
  }

  private parseBlock(block: string) {
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line === "" || line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") eventName = value;
      else if (field === "data") dataLines.push(value);
    }
    if (dataLines.length > 0) this.dispatch(eventName, dataLines.join("\n"));
  }
}

// One stream per URL and token is shared by every consumer on the page. Browsers
// cap HTTP/1.1 connections per origin (six in Chrome), so a duplicate stream per
// component would starve other requests.
const sharedStreams = new Map<string, { stream: SharedStream; refs: number }>();

if (typeof window !== "undefined") {
  // Abort active streams on page unload so browser HTTP/1.1 sockets are released
  // immediately instead of lingering until server heartbeat timeout.
  window.addEventListener("pagehide", () => {
    for (const { stream } of sharedStreams.values()) stream.close();
    sharedStreams.clear();
  });
}

function acquireStream(url: string, token: string): { key: string; stream: SharedStream } {
  const key = `${url}\n${token}`;
  let entry = sharedStreams.get(key);
  if (!entry) {
    entry = { stream: new SharedStream(url, token), refs: 0 };
    sharedStreams.set(key, entry);
  }
  entry.refs++;
  return { key, stream: entry.stream };
}

function releaseStream(key: string) {
  const entry = sharedStreams.get(key);
  if (!entry) return;
  entry.refs--;
  if (entry.refs <= 0) {
    entry.stream.close();
    sharedStreams.delete(key);
  }
}

export function useSSE(url: string = "/api/events", token?: string) {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const streamRef = useRef<SharedStream | null>(null);
  const cleanupRef = useRef<Set<() => void>>(new Set());

  useEffect(() => {
    if (!token) {
      setConnected(false);
      return;
    }
    const { key, stream } = acquireStream(url, token);
    streamRef.current = stream;

    const offStatus = stream.onStatus(setConnected);
    const offMessage = stream.on("message", (data) => {
      setEvents((prev) => [...prev.slice(-50), { event: "message", data }]);
    });

    const cleanups = cleanupRef.current;
    return () => {
      offStatus();
      offMessage();
      cleanups.forEach((fn) => fn());
      cleanups.clear();
      streamRef.current = null;
      releaseStream(key);
    };
  }, [url, token]);

  const subscribe = useCallback((eventName: string, handler: Handler) => {
    const stream = streamRef.current;
    if (!stream) return () => {};
    const off = stream.on(eventName, (data) => {
      handler(data);
      setEvents((prev) => [...prev.slice(-50), { event: eventName, data }]);
    });
    cleanupRef.current.add(off);
    return () => {
      off();
      cleanupRef.current.delete(off);
    };
  }, []);

  return { connected, events, subscribe };
}
