# AI-Assisted Messaging — Space Center POC

Human-in-the-loop AI draft replies inside Thorium Classic's Flight Director messaging workflow.
Uses Ollama (local) as the LLM provider. No cloud API keys required for development or demo.

---

## How It Works

1. A student sends a message to a crew station with AI enabled (e.g. SickBay)
2. The server generates a suggested reply using Ollama and surfaces it in the **AI Drafts** Core panel
3. The Flight Director can: **Approve & Send**, **Edit & Send**, **Decline**, or **Take Over** (disable AI for that station)
4. Nothing is sent without human approval

---

## Prerequisites

### 1 — Ollama

```bash
# macOS
brew install ollama
ollama serve               # starts at http://localhost:11434

# Pull the default model (small, fast, works well for crew replies)
ollama pull llama3.2
```

Any Ollama-compatible model works. Set `OLLAMA_MODEL` to change it (e.g. `mistral`, `llama3.1`).

### 2 — Thorium Classic deps

```bash
cd thorium-classic

# On macOS ARM64 (Apple Silicon): the upstream package-lock.json was generated
# on Linux x64 and pins platform-specific rollup packages as non-optional,
# causing EBADPLATFORM on ARM64. Delete and regenerate the lockfile:
rm package-lock.json
npm install --legacy-peer-deps

# On Linux x64 / standard environments (no lockfile issue):
npm install --legacy-peer-deps
```

---

## Running Locally

### Option A — With real Ollama (demo mode)

```bash
# In thorium-classic/
cp server/__tests__/fixtures/sickbay_seed.json snapshots/snapshot-dev.json
npm run dev
```

Open:
- `http://localhost:3000` — Flight Director Core view
- Add **AI Drafts** panel to your Core layout via the Core Layout editor
- In a second tab/window, open the SickBay station view

### Option B — With fake LLM (fast / no Ollama needed)

```bash
AI_PROVIDER=fake npm run dev
```

This uses `FakeLLMProvider` — deterministic, instant responses, no network calls. Good for UI development.

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_MODEL` | `llama3.2` | Model to use |
| `OLLAMA_TIMEOUT_MS` | `30000` | Request timeout (ms) |
| `AI_PROVIDER` | _(unset)_ | Set to `fake` to use FakeLLMProvider |

---

## Enabling AI for SickBay

If you load the seed snapshot (`sickbay_seed.json`), AI is already enabled for SickBay.

To enable AI on a different station at runtime, use the GraphQL mutation:

```graphql
mutation {
  updateAIStationConfig(
    simulatorId: "your-sim-id"
    station: "SickBay"
    enabled: true
    systemPrompt: "You are {crewName}, {crewRole} aboard the {shipName}..."
  )
}
```

Or toggle via the **AI Drafts** panel controls (ON/OFF button).

---

## Running Tests

```bash
# Unit tests only (no Thorium process, no Ollama)
# Run from thorium-classic/
node_modules/.bin/jest --config test/jest.server.js --testPathPattern="__tests__/ai" --no-coverage

# All server tests
node_modules/.bin/jest --config test/jest.server.js --no-coverage

# TypeScript type check (server)
npm run typecheck:server
```

---

## Adding the AI Drafts Panel to Core Layout

1. Start Thorium, create a flight with the USS Cassini simulator
2. Go to the Core view → Core Layout editor
3. Add a new panel: search for **AIDraftsCore**
4. Save layout — the panel will show PENDING drafts and Approve/Decline controls

---

## Architecture Overview

```
server/ai/
  domain/         ← pure TypeScript, zero Thorium coupling
  providers/      ← LLMProvider interface + OllamaProvider + FakeLLMProvider
  store/          ← IAIDraftStore interface + AIDraftStore singleton
  orchestrator/   ← AIDraftOrchestrator (owns async flow)
  adapters/       ← SimulatorAdapter (only file that reads App state)
  index.ts        ← composition root (wires provider + store + orchestrator)
```

To swap LLM providers: implement `LLMProvider` interface in a new file, wire it in `server/ai/index.ts`. Zero other changes.

Nova migration: replace `adapters/SimulatorAdapter.ts` + `events/aiMessage.ts` + `typeDefs/aiMessages.ts` with Nova-pattern equivalents. Domain, providers, store, and orchestrator are unchanged.

---

## Demo Script (3.5 min)

See `ARCHITECTURE.md` Section 11 for the full scripted demo runbook (5 scenes: happy path, edit, injection attempt, takeover).

**Quick reset between takes:**
```bash
cp server/__tests__/fixtures/sickbay_seed.json snapshots/snapshot-dev.json
# Ctrl+C and restart npm run dev
```
