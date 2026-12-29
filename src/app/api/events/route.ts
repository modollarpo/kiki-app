import { eventBus } from "@/lib/events";
import { getUserFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 15000;

export async function GET(req: Request) {
  const user = getUserFromRequest(req);
  if (!user) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized", code: "UNAUTHORIZED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let activeController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = () => {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = undefined;
    }
    if (activeController) {
      eventBus.removeSSEClient(activeController);
      activeController = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      activeController = controller;
      try {
        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ ok: true, time: Date.now() })}\n\n`)
        );
      } catch {
        cleanup();
        return;
      }

      // Register as SSE client, scoped to the authenticated tenant so we
      // never broadcast another tenant's events to this session.
      eventBus.addSSEClient(controller, user.tenantId);

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          cleanup();
        }
      }, HEARTBEAT_INTERVAL_MS);

      // Clean up immediately when the client disconnects or aborts the fetch.
      if (req.signal.aborted) {
        cleanup();
      } else {
        req.signal.addEventListener("abort", cleanup, { once: true });
      }
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
