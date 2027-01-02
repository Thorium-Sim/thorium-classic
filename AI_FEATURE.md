# AI Crew

AI Crew lets crew stations in Thorium Classic automatically suggest replies to student messages. The Flight Director reviews and approves every reply before students see it — keeping humans in control while reducing the typing burden during a mission.

## Requirements

- [Ollama](https://ollama.com) running locally (free, open-source, no API keys)
- A pulled model: `ollama pull llama3.2`

## How to enable

1. Start your Thorium server normally — no special flags needed
2. Open the Flight Director config at `http://localhost:3001`
3. Go to **Settings → AI Crew**
4. Check **Enable AI Crew** and test the Ollama connection

## How to use during a flight

1. Open the Core view
2. Add the **AI Crew** panel to your Core layout
3. Select a crew station and toggle **AI Crew ON**
4. When students send messages, review the suggested reply and click **Approve & Send**

## Per-station controls (in the AI Crew panel)

- **Handle Manually** — pause AI drafts for that station; you type all replies
- **Resume AI Crew** — re-enable AI drafts for that station
- **⚙** — edit the system prompt, reset conversation memory

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL (also configurable in Settings UI) |
| `OLLAMA_MODEL` | `llama3.2` | Model to use (also configurable in Settings UI) |

## Running evals (before changing system prompts)

```bash
npm run eval
```

Requires Ollama running. All 9 eval cases should pass before deploying prompt changes.

## Architecture

The AI Crew feature lives entirely in `server/ai/` with a clean ports-and-adapters design. The LLM provider is swappable — see `server/ai/providers/` to add Anthropic, OpenAI, or other providers.

See `CLAUDE.md` for developer notes.
