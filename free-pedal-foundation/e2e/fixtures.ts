import { buildPowerZoneArtifacts, buildTssArtifacts, buildWeeklyPlanArtifacts } from "@/lib/artifacts/builders";
import { calculatePowerZones, calculateTss, generateWeeklyPlan } from "@/lib/ai/tools";
import type { AdminAuditLog, AdminStats, AdminUser, AssistantSettings, ChatMessage, Conversation, RiderProfile, SessionUser, TrainingSession } from "@/lib/types";
import type { AssistantArtifact } from "@/lib/artifacts/types";

export const testUser: SessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "ciclista@example.com",
  fullName: "Ciclista de prueba",
  role: "USER",
  isActive: true,
};

export const testConversation: Conversation = {
  id: "22222222-2222-4222-8222-222222222222",
  userId: testUser.id,
  riderProfileId: null,
  profileSnapshot: null,
  isTest: false,
  title: "Plan de base y métricas",
  status: "active",
  summary: null,
  summaryUntilSequence: 0,
  summaryUpdatedAt: null,
  model: "fixture",
  messageCount: 4,
  createdAt: "2026-11-23T12:00:00.000Z",
  updatedAt: "2026-11-27T12:00:00.000Z",
  lastMessageAt: "2026-11-27T12:01:00.000Z",
};

const zonesArgs = { ftp_watts: 250 };
const tssArgs = { duracion_minutos: 90, ftp_watts: 250, intensidad_pct: 90 };
const planArgs = {
  nivel: "principiante",
  dias_disponibles: 3,
  objetivo: "general",
  horas_semanales: 4,
  fecha_inicio_semana: "2026-11-23",
};

const zoneArtifacts = buildPowerZoneArtifacts(calculatePowerZones({ ftpWatts: 250 }), zonesArgs);
const tssArtifacts = buildTssArtifacts(calculateTss({ duracionMinutos: 90, ftpWatts: 250, intensidadPct: 90 }), tssArgs);
const planArtifacts = buildWeeklyPlanArtifacts(generateWeeklyPlan({
  nivel: "principiante",
  diasDisponibles: 3,
  objetivo: "general",
  horasSemanales: 4,
  weekStart: "2026-11-23",
}), planArgs, { timeZone: "America/Argentina/Buenos_Aires" });

export const richArtifacts = [
  zoneArtifacts.find((artifact) => artifact.type === "metric_grid"),
  zoneArtifacts.find((artifact) => artifact.type === "chart"),
  zoneArtifacts.find((artifact) => artifact.type === "data_table"),
  planArtifacts.find((artifact) => artifact.type === "checklist"),
  planArtifacts.find((artifact) => artifact.type === "calendar_plan"),
  tssArtifacts[0],
].filter((artifact) => artifact !== undefined);

export const richMessages: ChatMessage[] = [
  {
    id: "33333333-3333-4333-8333-333333333333",
    conversationId: testConversation.id,
    clientMessageId: null,
    sequence: 1,
    role: "user",
    content: "Tengo FTP 250 y quiero organizar tres días de resistencia.",
    structured: null,
    scope: null,
    toolCalls: null,
    usage: null,
    createdAt: "2026-11-27T12:00:00.000Z",
    metadata: null,
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    conversationId: testConversation.id,
    clientMessageId: null,
    sequence: 2,
    role: "assistant",
    content: "Con un FTP de 250 W, la base aeróbica queda principalmente en Z2. Te dejo las zonas, la carga estimada y una semana de ejemplo.\n\n| Día | Sesión | TSS |\n| --- | --- | ---: |\n| Martes | Resistencia | 46 |\n| Jueves | Resistencia | 39 |\n| Sábado | Fondo | 78 |\n\n- [x] Revisar disponibilidad semanal\n- [ ] Ajustar la carga según sensaciones",
    structured: null,
    scope: { inScope: true, category: "entrenamiento", confidence: 0.9 },
    toolCalls: null,
    usage: { promptTokens: 120, completionTokens: 80 },
    createdAt: "2026-11-27T12:00:05.000Z",
    metadata: {
      artifactVersion: 1,
      artifacts: richArtifacts,
      followUpQuestions: ["¿Querés que adapte el plan a cuatro días?"],
      disclaimer: "La información es orientativa y no sustituye una valoración profesional.",
      provider: "ollama",
      model: "fixture",
    },
  },
  {
    id: "55555555-5555-4555-8555-555555555555",
    conversationId: testConversation.id,
    clientMessageId: null,
    sequence: 3,
    role: "assistant",
    content: "Este es un mensaje antiguo sin artefactos. Debe seguir renderizando como prosa.",
    structured: null,
    scope: null,
    toolCalls: null,
    usage: null,
    createdAt: "2026-11-27T12:01:00.000Z",
    metadata: null,
  },
];

export const calendarSessions: TrainingSession[] = [
  {
    id: "66666666-6666-4666-8666-666666666666",
    userId: testUser.id,
    conversationId: testConversation.id,
    sourceMessageId: richMessages[1]?.id ?? null,
    sourceKey: "fixture:2026-11-24-1",
    sessionDate: "2026-11-24",
    title: "Resistencia aeróbica",
    zone: "Z2",
    description: "Rodaje continuo a ritmo conversacional.",
    durationMinutes: 64,
    intensityFtpPct: 68,
    estimatedTss: 52,
    status: "planned",
    notes: "Revisar sensaciones al terminar.",
    createdAt: "2026-11-23T12:00:00.000Z",
    updatedAt: "2026-11-23T12:00:00.000Z",
  },
  {
    id: "77777777-7777-4777-8777-777777777777",
    userId: testUser.id,
    conversationId: testConversation.id,
    sourceMessageId: richMessages[1]?.id ?? null,
    sourceKey: "fixture:2026-11-26-1",
    sessionDate: "2026-11-26",
    title: "Resistencia aeróbica",
    zone: "Z2",
    description: "Rodaje continuo a ritmo conversacional.",
    durationMinutes: 54,
    intensityFtpPct: 68,
    estimatedTss: 37,
    status: "completed",
    notes: "",
    createdAt: "2026-11-23T12:00:00.000Z",
    updatedAt: "2026-11-24T12:00:00.000Z",
  },
  {
    id: "88888888-8888-4888-8888-888888888888",
    userId: testUser.id,
    conversationId: testConversation.id,
    sourceMessageId: richMessages[1]?.id ?? null,
    sourceKey: "fixture:2026-11-28-1",
    sessionDate: "2026-11-28",
    title: "Fondo largo",
    zone: "Z2",
    description: "Salida larga con avituallamiento.",
    durationMinutes: 102,
    intensityFtpPct: 68,
    estimatedTss: 131,
    status: "planned",
    notes: "",
    createdAt: "2026-11-23T12:00:00.000Z",
    updatedAt: "2026-11-23T12:00:00.000Z",
  },
];

export const longUnbroken = "W".repeat(240);
export const longTableUnbroken = "T".repeat(1000);

export const stressArtifacts: AssistantArtifact[] = [
  {
    schemaVersion: 1,
    id: "stress-metric",
    type: "metric_grid",
    title: "Métrica con texto largo",
    source: "fixture",
    data: {
      metrics: [
        {
          key: "long-label",
          label: longUnbroken,
          value: 123,
          unit: "W",
          description: longUnbroken,
        },
      ],
    },
  },
  {
    schemaVersion: 1,
    id: "stress-table",
    type: "data_table",
    title: "Tabla con celda larga",
    source: "fixture",
    data: {
      caption: "Celda sin espacios de 1000 caracteres",
      columns: [{ key: "value", label: "Valor" }],
      rows: [{ value: longTableUnbroken }],
    },
  },
  {
    schemaVersion: 1,
    id: "stress-checklist",
    type: "checklist",
    title: "Checklist con texto largo",
    source: "fixture",
    data: {
      items: [{ id: "long-item", label: longUnbroken, detail: longUnbroken }],
    },
  },
  {
    schemaVersion: 1,
    id: "stress-calendar",
    type: "calendar_plan",
    title: longUnbroken,
    source: "fixture",
    data: {
      weekStart: "2026-11-23",
      timeZone: "UTC",
      sessions: [
        {
          key: "long-session",
          date: "2026-11-24",
          dayLabel: "Martes",
          title: longUnbroken,
          zone: "Z2",
          durationMinutes: 60,
          intensityFtpPct: 68,
          estimatedTss: 51,
          description: longUnbroken,
        },
      ],
    },
  },
];

export const stressMessage: ChatMessage = {
  id: "99999999-1111-4999-8111-999999999999",
  conversationId: testConversation.id,
  clientMessageId: null,
  sequence: 4,
  role: "assistant",
  content: "Fixture de strings largos sin espacios.",
  structured: null,
  scope: null,
  toolCalls: null,
  usage: null,
  createdAt: "2026-11-27T12:02:00.000Z",
  metadata: {
    artifactVersion: 1,
    artifacts: stressArtifacts,
    followUpQuestions: [longUnbroken],
    disclaimer: "Fixture de layout.",
  },
};

export const stressCalendarSessions: TrainingSession[] = [
  {
    ...calendarSessions[0]!,
    id: "99999999-2222-4999-8222-999999999999",
    sourceKey: "fixture:long-session",
    title: longUnbroken,
    description: longUnbroken,
  },
];

export const testRiderProfile: RiderProfile = {
  id: "aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa",
  ownerUserId: testUser.id,
  label: "Mi perfil",
  kind: "personal",
  isDefault: true,
  ftpWatts: 220,
  ftpStatus: "measured",
  ftpEstimatedWatts: null,
  ftpEstimatedMinWatts: null,
  ftpEstimatedMaxWatts: null,
  ftpConfidence: "medium",
  weightKg: 72,
  level: "intermedio",
  levelSource: "self_reported",
  levelConfidence: "medium",
  modality: "ruta",
  goal: "resistencia",
  availableDays: 4,
  weeklyHours: 8,
  weeklyRides: 3,
  avgRideMinutes: 90,
  trainingBasis: "power",
  experienceMonths: 48,
  onboardingCompleted: true,
  limitations: null,
  equipment: { has_power_meter: true, has_heart_rate_monitor: true },
  preferences: {},
  units: "metric",
  createdAt: "2026-11-23T12:00:00.000Z",
  updatedAt: "2026-11-23T12:00:00.000Z",
};

export const testAdminUser: AdminUser = {
  id: "bbbbbbbb-1111-4bbb-8bbb-bbbbbbbbbbbb",
  fullName: "Admin de prueba",
  email: "admin@example.com",
  role: "ADMIN",
  isActive: true,
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
  lastLoginAt: "2026-11-27T12:00:00.000Z",
};

export const testTestProfile: RiderProfile = {
  ...testRiderProfile,
  id: "cccccccc-1111-4ccc-8ccc-cccccccccccc",
  ownerUserId: testAdminUser.id,
  label: "Intermedio con FTP 220",
  kind: "test",
  isDefault: true,
};

export const testAssistantSettings: AssistantSettings = {
  id: 1,
  provider: "ollama",
  model: "llama3.1",
  temperature: 0.2,
  numPredict: 1024,
  numCtx: 8192,
  systemPrompt: "Sos Free Pedal Coach.",
  scopePrompt: "Clasificá el alcance de la consulta.",
  summaryPrompt: "Resumí sin inventar datos.",
  scopeCheck: true,
  enabled: true,
  updatedBy: testAdminUser.id,
  updatedAt: "2026-11-27T12:00:00.000Z",
};

export const testAuditLogs: AdminAuditLog[] = [
  {
    id: 1,
    adminUserId: testAdminUser.id,
    adminEmail: testAdminUser.email,
    action: "test_profile.created",
    targetType: "test_profile",
    targetId: testTestProfile.id,
    details: { label: testTestProfile.label },
    status: "completed",
    errorCode: null,
    errorMessage: null,
    completedAt: "2026-11-27T12:00:00.000Z",
    createdAt: "2026-11-27T12:00:00.000Z",
  },
];

export const testStats: AdminStats = {
  generatedAt: "2026-11-27T12:00:00.000Z",
  period: { days: 30, start: "2026-10-28T12:00:00.000Z", end: "2026-11-27T12:00:00.000Z" },
  totalUsers: 3,
  activeUsers: 3,
  inactiveUsers: 0,
  adminUsers: 1,
  regularUsers: 2,
  newUsersInPeriod: 3,
  usersWithActivityInPeriod: 2,
  neverLoggedIn: 0,
};

export const adminPreviewUser: SessionUser = { ...testUser, id: testAdminUser.id, fullName: testAdminUser.fullName, email: testAdminUser.email, role: "ADMIN" };
