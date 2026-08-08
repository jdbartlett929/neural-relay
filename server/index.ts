import { WebSocketServer, WebSocket } from "ws";

type PromptFrame = {
  type: "prompt.create";
  requestId: string;
  prompt: string;
  model: string;
};

const port = Number(process.env.PORT ?? 8080);
const server = new WebSocketServer({ port });

const responses: Record<string, (prompt: string) => string> = {
  analyst: (prompt) =>
    `Analysis complete. ${prompt} can be approached by defining the signal, separating assumptions from evidence, and measuring the result. I would begin with a small observable workflow, capture latency and failure modes, then scale the successful path.`,
  architect: (prompt) =>
    `Architecture proposal for ${prompt}: use an event envelope with request IDs, a bounded queue, isolated model adapters, heartbeat monitoring, and idempotent consumers. Add retry budgets, trace spans, and a fallback path before increasing concurrency.`,
  reviewer: (prompt) =>
    `Review summary: ${prompt} has a clear goal. The highest-value improvements are stricter input validation, explicit timeout handling, structured errors, and tests around reconnection and duplicate delivery.`,
};

function send(socket: WebSocket, payload: object) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

server.on("connection", (socket) => {
  send(socket, { type: "session.ready", serverTime: Date.now() });

  socket.on("message", (raw) => {
    try {
      const frame = JSON.parse(raw.toString()) as PromptFrame;

      if (frame.type !== "prompt.create" || !frame.prompt?.trim()) {
        send(socket, { type: "error", message: "Invalid prompt frame." });
        return;
      }

      const startedAt = Date.now();
      const buildResponse = responses[frame.model] ?? responses.analyst;
      const tokens = buildResponse(frame.prompt.trim()).split(/(?<=\s)/);

      send(socket, {
        type: "response.started",
        requestId: frame.requestId,
        model: frame.model,
        queuedMs: Math.floor(Math.random() * 18) + 7,
      });

      let index = 0;
      const timer = setInterval(() => {
        if (index >= tokens.length || socket.readyState !== WebSocket.OPEN) {
          clearInterval(timer);
          send(socket, {
            type: "response.completed",
            requestId: frame.requestId,
            latencyMs: Date.now() - startedAt,
            tokenCount: tokens.length,
          });
          return;
        }

        send(socket, {
          type: "response.delta",
          requestId: frame.requestId,
          index,
          delta: tokens[index],
        });
        index += 1;
      }, 34);
    } catch {
      send(socket, { type: "error", message: "Malformed JSON frame." });
    }
  });

  const heartbeat = setInterval(() => send(socket, { type: "heartbeat", at: Date.now() }), 10_000);
  socket.on("close", () => clearInterval(heartbeat));
});

console.log(`Neural Relay WebSocket server listening on ws://localhost:${port}`);
