import App from "../app";
import {pubsub} from "../helpers/subscriptionManager";
import uuid from "uuid";
import {orchestrator, aiDraftStore} from "../ai";
import {
  buildPromptContext,
  getAIConfig,
  getSystemPrompt,
} from "../ai/adapters/SimulatorAdapter";
import {checkInput} from "../ai/domain/InputGuard";
import type {AIDraft} from "../ai/domain/AIDraft";

const MAX_SYSTEM_PROMPT_CHARS = 2000;

// sendMessage event args shape (from Classic's handleEvent emit):
// {cb: () => {}, message?: MessageInput, ...MessageInput, isAIApproved?: boolean, context: any}
App.on("sendMessage", (args: any) => {
  // Feature gate — disabled until turned on in Settings > AI Crew (defaults false)
  if (!App.aiCrewEnabled) return;

  // CRITICAL: Guard against infinite loop — approved messages re-emit "sendMessage"
  if (args.isAIApproved) return;

  const msg = args.message ?? args;
  const {simulatorId, sender, destination: station, content} = msg;

  if (!simulatorId || !station || !content) return;

  const config = getAIConfig(simulatorId, station, App as any);
  if (!config?.enabled || config.takenOver) return;

  // Rate-limit: one draft in flight per station at a time
  if (aiDraftStore.hasPendingOrGenerating(simulatorId, station)) return;

  // Input guard — check for jailbreak attempts before calling LLM
  const guard = checkInput(content);
  if (guard.blocked) {
    const blockedDraft = aiDraftStore.create({
      simulatorId,
      station,
      originalSender: sender ?? "",
      incomingMessage: content,
      suggestedContent: "Please keep communications mission-focused.",
      status: "PENDING",
      flagged: true,
    });
    pubsub.publish("aiDraftUpdates", blockedDraft);
    notifyFD(simulatorId, station, "Review carefully — possible out-of-character attempt");
    App.handleEvent(
      {
        simulatorId,
        component: "AICrewCore",
        title: `AI Crew → ${station} [input blocked]`,
        body: content.slice(0, 120),
        color: "warning",
      },
      "addCoreFeed",
    );
    return;
  }

  const context = buildPromptContext(simulatorId, station, App as any);
  const systemPrompt = getSystemPrompt(config).slice(0, MAX_SYSTEM_PROMPT_CHARS);

  // Fire-and-forget — errors must not propagate to the synchronous EventEmitter
  orchestrator
    .generateDraft({
      simulatorId,
      station,
      originalSender: sender ?? "",
      incomingMessage: content,
      systemPrompt,
      context,
      autonomousMode: config.autonomousMode ?? false,
      onUpdate: (draft: AIDraft) => {
        pubsub.publish("aiDraftUpdates", draft);
        // Notify FD when draft is ready for review (not for GENERATING or terminal states)
        if (draft.status === "PENDING") {
          notifyFD(simulatorId, station, "AI Crew draft ready for review");
        }
        if (draft.status === "FAILED") {
          notifyFD(simulatorId, station, "AI Crew unavailable — respond manually");
        }
      },
    })
    .catch(err => {
      console.error("[AI Crew] Unhandled error in generateDraft:", err);
    });
});

function notifyFD(simulatorId: string, station: string, body: string): void {
  pubsub.publish("notify", {
    id: uuid.v4(),
    simulatorId,
    station: "Core",
    title: `AI Crew — ${station}`,
    body,
    color: "info",
    relevantCards: ["AICrewCore"],
  });
  pubsub.publish("widgetNotify", {
    widget: "messages",
    simulatorId,
    station: "Core",
  });
}
