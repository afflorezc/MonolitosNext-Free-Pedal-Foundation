import type { AssistantArtifact } from "@/lib/artifacts/types";
import type { AIProvider } from "@/lib/ai/contracts";

export type UserRole = "USER" | "ADMIN";
export type MessageRole = "user" | "assistant";
export type RiderProfileKind = "personal" | "test";
export type FtpStatus = "measured" | "estimated" | "unknown";
export type Confidence = "low" | "medium" | "high";
export type RiderLevel = "principiante" | "intermedio" | "avanzado" | "experto";
export type TrainingBasis = "power" | "heart_rate" | "rpe";
export type ConversationStatus = "active" | "archived";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface RiderProfile {
  id: string;
  ownerUserId: string;
  label: string;
  kind: RiderProfileKind;
  isDefault: boolean;
  ftpWatts: number | null;
  ftpStatus: FtpStatus;
  ftpEstimatedWatts: number | null;
  ftpEstimatedMinWatts: number | null;
  ftpEstimatedMaxWatts: number | null;
  ftpConfidence: Confidence | null;
  weightKg: number | null;
  level: RiderLevel | null;
  levelSource: "derived" | "self_reported" | "admin" | null;
  levelConfidence: Confidence | null;
  modality: "ruta" | "mtb" | "gravel" | "indoor" | null;
  goal: "fondo" | "resistencia" | "potencia" | "velocidad" | "general" | "salud" | null;
  availableDays: number | null;
  weeklyHours: number | null;
  weeklyRides: number | null;
  avgRideMinutes: number | null;
  trainingBasis: TrainingBasis;
  experienceMonths: number | null;
  onboardingCompleted: boolean;
  limitations: string | null;
  equipment: Record<string, unknown>;
  preferences: Record<string, unknown>;
  units: string;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  riderProfileId: string | null;
  profileSnapshot: Record<string, unknown> | null;
  isTest: boolean;
  title: string;
  status: ConversationStatus;
  summary: string | null;
  summaryUntilSequence: number;
  summaryUpdatedAt: string | null;
  model: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
}

export interface WeeklyPlanDay {
  dia: string;
  sesion: string;
  zona: string | null;
  duracion_minutos: number | null;
  intensidad_ftp_pct: number | null;
  descripcion: string | null;
  tss_estimado: number | null;
}

export interface StructuredCoachResponse {
  estado: "respuesta" | "aclaracion";
  respuesta_directa: string;
  recomendaciones: string[];
  plan_semanal: WeeklyPlanDay[] | null;
  justificacion: string[];
  supuestos: string[];
  advertencias: string[];
  preguntas_seguimiento: string[];
  fuentes: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  clientMessageId: string | null;
  sequence: number;
  role: MessageRole;
  content: string;
  structured: StructuredCoachResponse | null;
  scope: {
    inScope: boolean;
    category: string;
    confidence: number;
  } | null;
  toolCalls: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: unknown;
  }> | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
  } | null;
  createdAt: string;
  metadata: MessageMetadata | null;
}

export interface AssistantSettings {
  id: number;
  provider: AIProvider;
  model: string;
  temperature: number;
  numPredict: number;
  numCtx: number;
  systemPrompt: string;
  scopePrompt: string;
  summaryPrompt: string | null;
  scopeCheck: boolean;
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: string;
}

export interface MessageMetadata {
  artifactVersion?: 1;
  artifacts?: AssistantArtifact[];
  structured?: StructuredCoachResponse;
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
  provider?: AIProvider;
  model?: string;
  elapsedSeconds?: number;
  toolIterations?: number;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AdminAuditLog {
  id: number;
  adminUserId: string | null;
  adminEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  status: "pending" | "completed" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface StatsPeriod {
  days: number;
  start: string;
  end: string;
}

export interface AdminStats {
  generatedAt: string;
  period: StatsPeriod;
  [key: string]: unknown;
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
