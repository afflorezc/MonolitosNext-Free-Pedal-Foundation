import type { AssistantArtifact } from "@/lib/artifacts/types";

export type UserRole = "USER" | "ADMIN";
export type MessageRole = "user" | "assistant";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  clientMessageId: string | null;
  role: MessageRole;
  content: string;
  createdAt: string;
  metadata: MessageMetadata | null;
}

export interface AssistantSettings {
  id: number;
  model: string;
  systemPrompt: string;
  temperature: number;
  enabled: boolean;
  updatedAt: string;
}

export interface MessageMetadata {
  artifactVersion?: 1;
  artifacts?: AssistantArtifact[];
  followUpQuestions?: string[];
  disclaimer?: string;
  scope?: {
    inScope: boolean;
    category: string;
    confidence: number;
  };
  toolsUsed?: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: unknown;
  }>;
  model?: string;
  elapsedSeconds?: number;
  toolIterations?: number;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
}

export type TrainingSessionStatus = "planned" | "completed" | "skipped";

export interface TrainingSession {
  id: string;
  userId: string;
  conversationId: string | null;
  sourceMessageId: string | null;
  sourceKey: string;
  sessionDate: string;
  title: string;
  zone: string | null;
  description: string | null;
  durationMinutes: number | null;
  intensityFtpPct: number | null;
  estimatedTss: number | null;
  status: TrainingSessionStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
