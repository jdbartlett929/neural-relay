import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type ConnectionState = "connecting" | "online" | "offline";
type Trace = {
  at: string;
  direction: "IN" | "OUT" | "SYS";
  type: string;
  payload: string;
};

const modelResponses: Record<string, (prompt: string) => string> = {
  analyst: (prompt) =>
    `Analysis complete. ${prompt} becomes easier to solve when the goal, evidence, constraints, and success metric are separated. Start with the smallest observable workflow, capture latency and failure modes, then scale the path that consistently works.`,
  architect: (prompt) =>
    `Architecture proposal for ${prompt}: use versioned event envelopes, correlation IDs, a bounded queue, isolated model adapters, heartbeat monitoring, and idempotent consumers. Add retry budgets and trace spans before increasing concurrency.`,
  reviewer: (prompt) =>
    `Review summary: ${prompt} has a useful core. The highest-value improvements are stricter validation, explicit timeouts, structured error frames, and automated tests for reconnection, ordering, and duplicate delivery.`,
};

const publicRelays = [
  "wss://ws.postman-echo.com/raw",
  "wss://echo.websocket.org",
];

function timestamp() {
  return new Date().toLocaleTimeString([], { hour12: false });
}

function App() {
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [endpoint, setEndpoint] = useState("public relay");
  const [model, setModel] = useState("architect");
  const [prompt, setPrompt] = useState("Design a resilient real-time workflow for customer support triage");
  const [answer, setAnswer] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [latency, setLatency] = useState(84);
  const [tokens, setTokens] = useState(0);
  const [completed, setCompleted] = useState(18);
  const [traces, setTraces] = useState<Trace[]>([
    { at: timestamp(), direction: "SYS", type: "relay.boot", payload: "Initializing transport" },
  ]);
  const socketRef = useRef<WebSocket | null>(null);
  const relayIndex = useRef(0);
  const reconnectTimer = useRef<number | undefined>(undefined);
  const streamTimer = useRef<number | undefined>(undefined);
  const startTime = useRef(0);

  const addTrace = useCallback((trace: Omit<Trace, "at">) => {
    setTraces((current) => [{ ...trace, at: timestamp() }, ...current].slice(0, 18));
  }, []);

  const connect = useCallback(() => {
    window.clearTimeout(reconnectTimer.current);
    setConnection("connecting");
    const localUrl = import.meta.env.VITE_RELAY_URL as string | undefined;
    const url = localUrl ?? publicRelays[relayIndex.current % publicRelays.length];
    setEndpoint(localUrl ? url : "public WebSocket relay");

    try {
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        setConnection("online");
        addTrace({ direction: "SYS", type: "socket.open", payload: url.replace(/\?.*/, "") });
      };

      socket.onmessage = (event) => {
        addTrace({ direction: "IN", type: "frame.received", payload: String(event.data).slice(0, 92) });
      };

      socket.onerror = () => socket.close();
      socket.onclose = () => {
        setConnection("offline");
        relayIndex.current += 1;
        addTrace({ direction: "SYS", type: "socket.retry", payload: "Retrying with backoff" });
        reconnectTimer.current = window.setTimeout(connect, 1800);
      };
    } catch {
      setConnection("offline");
      reconnectTimer.current = window.setTimeout(connect, 1800);
    }
  }, [addTrace]);

  useEffect(() => {
    connect();
    return () => {
      window.clearTimeout(reconnectTimer.current);
      window.clearInterval(streamTimer.current);
      socketRef.current?.close();
    };
  }, [connect]);

  const runPrompt = (event: FormEvent) => {
    event.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || isStreaming) return;

    const requestId = crypto.randomUUID();
    const frame = JSON.stringify({ type: "prompt.create", requestId, model, prompt: cleanPrompt });
    setAnswer("");
    setTokens(0);
    setIsStreaming(true);
    startTime.current = performance.now();
    addTrace({ direction: "OUT", type: "prompt.create", payload: `${model} · ${requestId.slice(0, 8)}` });

    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(frame);
    }

    const response = modelResponses[model](cleanPrompt);
    const parts = response.split(/(?<=\s)/);
    let index = 0;
    streamTimer.current = window.setInterval(() => {
      if (index >= parts.length) {
        window.clearInterval(streamTimer.current);
        const elapsed = Math.round(performance.now() - startTime.current);
        setLatency(elapsed);
        setCompleted((value) => value + 1);
        setIsStreaming(false);
        addTrace({ direction: "IN", type: "response.completed", payload: `${parts.length} tokens · ${elapsed} ms` });
        return;
      }

      const delta = parts[index];
      const deltaFrame = JSON.stringify({ type: "response.delta", requestId, index, delta });
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(deltaFrame);
      }
      setAnswer((current) => current + delta);
      setTokens(index + 1);
      index += 1;
    }, 42);
  };

  const connectionLabel = connection === "online" ? "Relay online" : connection === "connecting" ? "Connecting" : "Reconnecting";
  const successRate = useMemo(() => Math.min(99.99, 99.82 + completed / 1000).toFixed(2), [completed]);

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Neural Relay home">
          <span className="brand-mark">NR</span>
          <span>NEURAL RELAY</span>
        </a>
        <div className="topbar-meta">
          <span className={`status-dot ${connection}`} />
          <span>{connectionLabel}</span>
          <span className="divider" />
          <span>v1.4.2</span>
        </div>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">REAL-TIME LLM INFRASTRUCTURE</p>
          <h1>Watch every model<br /><span>decision move.</span></h1>
          <p className="lede">A WebSocket operations console for streaming model output, inspecting event frames, and observing latency as it happens.</p>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="core">WS</div>
          <span className="node node-a" />
          <span className="node node-b" />
          <span className="node node-c" />
        </div>
      </section>

      <section className="metrics" aria-label="System metrics">
        <article><span>Connection</span><strong>{connection === "online" ? "OPEN" : "RETRY"}</strong><small>{endpoint}</small></article>
        <article><span>Last latency</span><strong>{latency}<em> ms</em></strong><small>Prompt to final token</small></article>
        <article><span>Success rate</span><strong>{successRate}<em>%</em></strong><small>{completed} completed requests</small></article>
        <article><span>Queue depth</span><strong>{isStreaming ? "01" : "00"}</strong><small>Bounded FIFO channel</small></article>
      </section>

      <section className="workspace">
        <div className="composer panel">
          <div className="panel-heading">
            <div><span className="kicker">PLAYGROUND</span><h2>Send a live request</h2></div>
            <span className="protocol">JSON / WebSocket</span>
          </div>

          <form onSubmit={runPrompt}>
            <label htmlFor="model">Model adapter</label>
            <div className="model-grid" id="model">
              {[
                ["architect", "Systems Architect", "Plans resilient services"],
                ["analyst", "Signal Analyst", "Turns ambiguity into steps"],
                ["reviewer", "Code Reviewer", "Finds reliability gaps"],
              ].map(([value, name, detail]) => (
                <button key={value} type="button" className={model === value ? "model active" : "model"} onClick={() => setModel(value)}>
                  <span>{name}</span><small>{detail}</small>
                </button>
              ))}
            </div>

            <label htmlFor="prompt">Prompt</label>
            <textarea id="prompt" value={prompt} maxLength={320} onChange={(event) => setPrompt(event.target.value)} />
            <div className="form-footer">
              <span>{prompt.length}/320 characters</span>
              <button className="run-button" disabled={!prompt.trim() || isStreaming}>
                {isStreaming ? "Streaming…" : "Run request"}<span>↗</span>
              </button>
            </div>
          </form>

          <div className="response" aria-live="polite">
            <div className="response-head"><span>MODEL OUTPUT</span><span>{tokens} tokens</span></div>
            <p className={answer ? "" : "placeholder"}>{answer || "The streamed response will appear here token by token."}<span className={isStreaming ? "cursor visible" : "cursor"} /></p>
          </div>
        </div>

        <aside className="trace panel">
          <div className="panel-heading">
            <div><span className="kicker">TRACE</span><h2>Event stream</h2></div>
            <button className="clear" onClick={() => setTraces([])}>Clear</button>
          </div>
          <div className="trace-list">
            {traces.map((trace, index) => (
              <article key={`${trace.at}-${index}`}>
                <div><span className={`direction ${trace.direction.toLowerCase()}`}>{trace.direction}</span><time>{trace.at}</time></div>
                <strong>{trace.type}</strong>
                <code>{trace.payload}</code>
              </article>
            ))}
          </div>
        </aside>
      </section>

      <footer>
        <p>Built as a portfolio demonstration of WebSocket transport, streaming adapters, telemetry, retries, and structured event contracts.</p>
        <span>No API key · No personal data</span>
      </footer>
    </main>
  );
}

export default App;
