# Neural Relay

Neural Relay is a real-time LLM operations portfolio project that demonstrates WebSocket message streaming, model adapters, event tracing, latency measurement, heartbeat monitoring, and automatic reconnection.

The hosted interface uses a public WebSocket echo transport with a deterministic browser-local model adapter so the demo works without API keys or paid services. The included Node.js WebSocket server moves the adapter to the server for a complete local implementation and provides a clean integration point for a real LLM provider.

## Features

- Real WebSocket connection state and frame transport
- Token-by-token response streaming
- Three swappable model adapters
- Correlation IDs and structured JSON event envelopes
- Live latency, queue depth, success rate, and token metrics
- Event trace inspector for inbound and outbound frames
- Automatic reconnect with backoff and relay fallback
- Standalone TypeScript WebSocket server
- Responsive, keyboard-friendly operations interface
- No API key and no personal data

## Technology

- React 19
- TypeScript
- Vite
- Node.js
- `ws` WebSocket server
- CSS

## Local setup

```bash
npm install
npm run dev
```

The frontend opens on `http://localhost:5173` and the local WebSocket server listens on `ws://localhost:8080`.

Create `.env.local` to point the frontend at the local server:

```env
VITE_RELAY_URL=ws://localhost:8080
```

## Production build

```bash
npm run build
```

## Architecture

1. The client emits a versioned `prompt.create` frame with a request ID.
2. The relay validates the envelope and selects a model adapter.
3. The adapter emits `response.started`, `response.delta`, and `response.completed` frames.
4. The client reconstructs output while recording timing and trace metadata.
5. Heartbeats and reconnect logic keep the connection observable.

## Connecting a real LLM

Replace the deterministic functions in `server/index.ts` with a provider adapter that returns a stream. Keep the frame contract unchanged so the client and telemetry layer do not need to change.

## Demo disclaimer

This is a portfolio demonstration, not a production AI gateway. The included adapter generates deterministic demonstration output and does not claim to be a trained language model.
