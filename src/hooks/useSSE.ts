"use client";
import { useState, useEffect, useCallback, useRef } from "react";

interface SSEEvent {
  event: string;
  data: unknown;
}

interface SharedStream {
  es: EventSource;
  refs: number;
  connected: boolean;
  statusListeners: Set<(connected: boolean) => void>;
}

// One EventSource per URL is shared by every consumer on the page. Browsers
// cap HTTP/1.1 connections per origin (six in Chrome), so a duplicate stream
// per component would starve other requests.
const sharedStreams = new Map<string, SharedStream>();

function acquireStream(key: string): SharedStream {
  let stream = sharedStreams.get(key);
  if (!stream) {
    const es = new EventSource(key);
    const created: SharedStream = { es, refs: 0, connected: false, statusListeners: new Set() };
    const setStatus = (connected: boolean) => {
      created.connected = connected;
      created.statusListeners.forEach((fn) => fn(connected));
    };
    es.onopen = () => setStatus(true);
    es.onerror = () => setStatus(false);
    es.addEventListener("connected", () => setStatus(true));
    sharedStreams.set(key, created);
    stream = created;
  }
  stream.refs++;
  return stream;
}

function releaseStream(key: string) {
  const stream = sharedStreams.get(key);
  if (!stream) return;
  stream.refs--;
  if (stream.refs <= 0) {
    stream.es.close();
    sharedStreams.delete(key);
  }
}

export function useSSE(url: string = "/api/events", token?: string) {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const eventSourceRef = useRef<EventSource | null>(null);
  const listenersRef = useRef<Map<string, Set<(data: unknown) => void>>>(new Map());
  const cleanupRef = useRef<Map<string, () => void>>(new Map());

  useEffect(() => {
    const wsUrl = token ? `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}` : url;
    const stream = acquireStream(wsUrl);
    const cleanupMap = cleanupRef.current;
    eventSourceRef.current = stream.es;
    setConnected(stream.connected);

    const onStatus = (state: boolean) => setConnected(state);
    stream.statusListeners.add(onStatus);

    const onMessage = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        setEvents(prev => [...prev.slice(-50), { event: "message", data }]);
      } catch { /* ignore */ }
    };
    stream.es.addEventListener("message", onMessage);

    return () => {
      stream.es.removeEventListener("message", onMessage);
      stream.statusListeners.delete(onStatus);
      cleanupMap.forEach(fn => fn());
      cleanupMap.clear();
      eventSourceRef.current = null;
      releaseStream(wsUrl);
    };
  }, [url, token]);

  const subscribe = useCallback((eventName: string, handler: (data: unknown) => void) => {
    if (!listenersRef.current.has(eventName)) {
      listenersRef.current.set(eventName, new Set());
    }
    listenersRef.current.get(eventName)!.add(handler);

    const es = eventSourceRef.current;
    if (es) {
      const listener = (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          handler(data);
          setEvents(prev => [...prev.slice(-50), { event: eventName, data }]);
        } catch { /* ignore */ }
      };
      es.addEventListener(eventName, listener);

      const unsubscribe = () => {
        listenersRef.current.get(eventName)?.delete(handler);
        es.removeEventListener(eventName, listener);
      };
      cleanupRef.current.set(eventName + String(Math.random()), unsubscribe);
      return unsubscribe;
    }

    return () => {
      listenersRef.current.get(eventName)?.delete(handler);
    };
  }, []);

  return { connected, events, subscribe };
}
