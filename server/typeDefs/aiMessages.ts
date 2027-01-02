import App from "../app";
import {gql, withFilter} from "apollo-server-express";
import {pubsub} from "../helpers/subscriptionManager";
import uuid from "uuid";
import {orchestrator, aiDraftStore} from "../ai";
import {DEFAULT_SYSTEM_PROMPT} from "../ai/domain/PromptRenderer";
import type {AIDraft} from "../ai/domain/AIDraft";

const MAX_SYSTEM_PROMPT_CHARS = 2000;

function isFeatureEnabled(): boolean {
  return !!App.aiCrewEnabled;
}

function auditLog(
  simulatorId: string,
  station: string,
  outcome: string,
  body: string,
): void {
  App.handleEvent(
    {
      simulatorId,
      component: "AICrewCore",
      title: `AI Crew → ${station} [${outcome}]`,
      body: body.slice(0, 120),
      color: "info",
    },
    "addCoreFeed",
  );
}

const schema = gql`
  enum AIDraftStatus {
    GENERATING
    PENDING
    APPROVED
    EDITED
    DECLINED
    FAILED
  }

  type AIDraft {
    id: ID!
    simulatorId: ID!
    station: String!
    originalSender: String!
    incomingMessage: String!
    suggestedContent: String!
    status: AIDraftStatus!
    flagged: Boolean!
    createdAt: Float!
    resolvedAt: Float
  }

  type AIStationConfig {
    station: String!
    enabled: Boolean!
    systemPrompt: String!
    takenOver: Boolean!
    autonomousMode: Boolean!
    fallbackResponses: [String!]!
  }

  extend type Query {
    """
    Returns current PENDING drafts for a station. Used to hydrate FD panel on (re)connect.
    """
    aiDrafts(simulatorId: ID!, station: String!): [AIDraft]
    aiStationConfig(simulatorId: ID!, station: String!): AIStationConfig
    """
    Returns config for all AI-enabled stations on a simulator. Used by the AI Crew panel
    to render the station control bar.
    """
    aiStationConfigs(simulatorId: ID!): [AIStationConfig]
  }

  extend type Mutation {
    """
    Approve a pending AI draft. Optionally provide editedContent to modify before sending.
    Sends the approved message as a real Thorium crew message.
    """
    approveAIDraft(draftId: ID!, editedContent: String): String
    declineAIDraft(draftId: ID!): String
    """
    Toggle Flight Director manual takeover for a station. When active, no AI drafts generated.
    """
    setAITakeover(simulatorId: ID!, station: String!, active: Boolean!): String
    """
    Update AI config for a station. systemPrompt max 2000 characters.
    autonomousMode defaults false — reflection guard required before enabling.
    """
    updateAIStationConfig(
      simulatorId: ID!
      station: String!
      enabled: Boolean
      systemPrompt: String
      autonomousMode: Boolean
      fallbackResponses: [String!]
    ): String
    """
    Clear conversation history for a station mid-flight.
    Use when a conversation goes off-rails and the agent needs a fresh start.
    """
    clearStationHistory(simulatorId: ID!, station: String!): String
  }

  extend type Subscription {
    """
    Fires on every AIDraft state change for a specific station.
    station is required — prevents cross-station data leaks in multi-station setups.
    On (re)connect, also query aiDrafts to hydrate existing PENDING drafts.
    """
    aiDraftUpdates(simulatorId: ID!, station: String!): AIDraft
  }
`;

const DEFAULT_STATION_CONFIG = {
  enabled: false,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  takenOver: false,
  autonomousMode: false,
  fallbackResponses: [] as string[],
};

function getSimAny(simulatorId: string) {
  const sim = App.simulators.find(s => s.id === simulatorId);
  if (!sim) throw new Error(`Simulator ${simulatorId} not found`);
  const simAny = sim as any;
  if (!simAny.aiStations) simAny.aiStations = {};
  return simAny;
}

const resolver = {
  Query: {
    aiDrafts(
      _: unknown,
      {simulatorId, station}: {simulatorId: string; station: string},
    ) {
      return aiDraftStore.getPending(simulatorId, station);
    },

    aiStationConfig(
      _: unknown,
      {simulatorId, station}: {simulatorId: string; station: string},
    ) {
      const sim = App.simulators.find(s => s.id === simulatorId);
      if (!sim) return null;
      const config = (sim as any).aiStations?.[station];
      if (!config) return null;
      return {station, ...DEFAULT_STATION_CONFIG, ...config};
    },

    aiStationConfigs(
      _: unknown,
      {simulatorId}: {simulatorId: string},
    ) {
      const sim = App.simulators.find(s => s.id === simulatorId);
      if (!sim) return [];
      return Object.entries((sim as any).aiStations ?? {}).map(
        ([station, config]: [string, any]) => ({
          station,
          ...DEFAULT_STATION_CONFIG,
          ...config,
        }),
      );
    },
  },

  Mutation: {
    approveAIDraft(
      _: unknown,
      {draftId, editedContent}: {draftId: string; editedContent?: string},
    ) {
      if (!isFeatureEnabled()) throw new Error("AI Crew feature is not enabled");
      const draft = aiDraftStore.get(draftId);
      if (!draft) throw new Error(`Draft ${draftId} not found`);
      if (draft.status !== "PENDING") {
        throw new Error(`Draft ${draftId} is not PENDING (status: ${draft.status})`);
      }

      const resolved = orchestrator.approveDraft(draftId, editedContent);
      pubsub.publish("aiDraftUpdates", resolved);

      const outcome = editedContent !== undefined ? "FD edited" : "FD approved";
      auditLog(draft.simulatorId, draft.station, outcome, resolved.suggestedContent);

      // Send as a real Thorium message. isAIApproved prevents re-generating a draft.
      App.handleEvent(
        {
          message: {
            simulatorId: draft.simulatorId,
            sender: draft.station,
            destination: draft.originalSender || "All",
            content: resolved.suggestedContent,
          },
          isAIApproved: true,
        },
        "sendMessage",
      );

      return "Draft approved";
    },

    declineAIDraft(_: unknown, {draftId}: {draftId: string}) {
      if (!isFeatureEnabled()) throw new Error("AI Crew feature is not enabled");
      const draft = aiDraftStore.get(draftId);
      if (!draft) throw new Error(`Draft ${draftId} not found`);
      if (draft.status !== "PENDING") {
        throw new Error(`Draft ${draftId} is not PENDING (status: ${draft.status})`);
      }

      const resolved = orchestrator.declineDraft(draftId);
      pubsub.publish("aiDraftUpdates", resolved);
      auditLog(draft.simulatorId, draft.station, "FD declined", draft.incomingMessage);
      return "Draft declined";
    },

    setAITakeover(
      _: unknown,
      {simulatorId, station, active}: {simulatorId: string; station: string; active: boolean},
    ) {
      const simAny = getSimAny(simulatorId);
      simAny.aiStations[station] = {
        ...DEFAULT_STATION_CONFIG,
        ...(simAny.aiStations[station] ?? {}),
        takenOver: active,
      };
      return active ? "AI Crew manual mode enabled" : "AI Crew manual mode disabled";
    },

    updateAIStationConfig(
      _: unknown,
      {
        simulatorId,
        station,
        enabled,
        systemPrompt,
        autonomousMode,
        fallbackResponses,
      }: {
        simulatorId: string;
        station: string;
        enabled?: boolean;
        systemPrompt?: string;
        autonomousMode?: boolean;
        fallbackResponses?: string[];
      },
    ) {
      if (systemPrompt !== undefined && systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS) {
        throw new Error(`System prompt exceeds maximum of ${MAX_SYSTEM_PROMPT_CHARS} characters`);
      }

      const simAny = getSimAny(simulatorId);
      const current = simAny.aiStations[station] ?? {...DEFAULT_STATION_CONFIG};

      simAny.aiStations[station] = {
        enabled: enabled !== undefined ? enabled : current.enabled,
        systemPrompt: systemPrompt !== undefined ? systemPrompt : current.systemPrompt,
        takenOver: current.takenOver,
        autonomousMode: autonomousMode !== undefined ? autonomousMode : current.autonomousMode,
        fallbackResponses: fallbackResponses !== undefined ? fallbackResponses : current.fallbackResponses,
      };

      return "AI Crew station config updated";
    },

    clearStationHistory(
      _: unknown,
      {simulatorId, station}: {simulatorId: string; station: string},
    ) {
      aiDraftStore.clearHistory(simulatorId, station);
      return "Conversation history cleared";
    },
  },

  Subscription: {
    aiDraftUpdates: {
      resolve(rootValue: AIDraft) {
        return rootValue;
      },
      subscribe: withFilter(
        () => pubsub.asyncIterator("aiDraftUpdates"),
        (payload: AIDraft, variables: {simulatorId: string; station: string}) =>
          payload.simulatorId === variables.simulatorId &&
          payload.station === variables.station,
      ),
    },
  },
};

export default {schema, resolver};
