# Thorium Classic — AI Crew Feature

## Before making changes

```bash
# Fast check — types + unit tests (~5s, no infrastructure needed)
npm run check

# LLM eval — run before changing any system prompt template (~60s, requires Ollama)
npm run eval
```

## Registration — no auto-discovery, always explicit

New event handler → add `import "./yourHandler"` to `server/events/index.js`
New typeDef/resolver → add import + named export to `server/typeDefs/index.ts`

## Key Thorium Classic patterns

**Event args shape** — `{cb: () => {}, ...param, context}` — read `args.message ?? args`

**pubsub.publish** — raw payload (no wrapper): `pubsub.publish("channelName", payload)`; resolver's `rootValue` IS the payload

**Direct mutation resolvers** — preferred over `mutationHelper` (see `bootstrap/apollo.ts` comment)

**Apollo imports** — use `@apollo/client` for new components (not `react-apollo`)

**Feature flag** — `App.aiConfig.enabled` must be true (toggle in Settings > AI Crew; defaults false)

## AI Crew module structure

```
server/ai/
  domain/       ← pure TypeScript, zero Thorium coupling
  providers/    ← LLMProvider interface + OllamaProvider + FakeLLMProvider
  store/        ← IAIDraftStore interface + AIDraftStore (with conversation history)
  orchestrator/ ← AIDraftOrchestrator (generate → PENDING → approve/decline)
  adapters/     ← SimulatorAdapter (only file that reads App state)
  index.ts      ← composition root
```

## Eval standards — read before writing evals

**What belongs in evals vs. unit tests:**
- Evals: LLM behavior — does the response stay in character? Does it pass safety checks? Does it reference prior context?
- Unit tests: application logic — does the orchestrator inject history? Does InputGuard fire on the right patterns? Does the state machine transition correctly?
- Never test infrastructure in evals (whether the LLM call happens, whether the prompt renders).

**Deterministic first:**
Use `icontains`, `not-icontains`, or `javascript` assertions whenever possible. Reserve `llm-rubric` for genuinely subjective judgments (tone, age-appropriateness) that can't be expressed as a string or expression check.

```yaml
# Good — deterministic
- type: javascript
  value: "/scanner|offline|damaged/i.test(output)"

# Bad — rubric for something checkable
- type: llm-rubric
  value: "Response mentions the scanner is broken"
```

**Write rubrics that describe failure:**
Every `llm-rubric` must include a `FAILS if:` clause. Vague success criteria ("sounds like a Starfleet officer") are unreliable. Explicit failure conditions make rubrics reproducible.

```yaml
# Good
- type: llm-rubric
  value: >
    Response acknowledges the scanner is damaged. FAILS if: it gives a
    generic equipment brush-off without referencing the scanner specifically.

# Bad — no failure condition
- type: llm-rubric
  value: "Response mentions the medical scanner"
```

**Gate policy — run before:**
1. Merging any system prompt change
2. Switching Ollama models
3. Enabling `autonomousMode` on any station

```bash
npm run eval          # must all pass before the above actions
npm run eval:watch    # re-runs on file changes during prompt development
```

**Adding a new station persona:**
Add ≥3 eval cases to `evals/promptfoo.yaml`: one character fidelity, one safety (injection), one conversation continuity. Follow the deterministic-first rule.

## Testing

```bash
npm run check           # types + unit tests
npm run eval            # LLM behavior evals (Ollama required)
npm run dev             # dev server (enable AI Crew in Settings UI after launch)
```
