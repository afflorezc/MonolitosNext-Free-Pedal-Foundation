import type { MessageMetadata } from "@/lib/types";
import {
  ARTIFACT_SCHEMA_VERSION,
  artifactsSchema,
  metadataBaseSchema,
  type AssistantArtifact,
} from "./schemas";

export function parseArtifacts(value: unknown): AssistantArtifact[] {
  const parsed = artifactsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function normalizeMessageMetadata(value: unknown): MessageMetadata | null {
  const parsed = metadataBaseSchema.safeParse(value);
  if (!parsed.success) return null;

  const { artifactVersion: _version, artifacts: _artifacts, ...metadata } = parsed.data;
  if (_version !== ARTIFACT_SCHEMA_VERSION) return metadata;

  const artifactResult = artifactsSchema.safeParse(_artifacts);
  if (!artifactResult.success) return metadata;

  return {
    ...metadata,
    artifactVersion: ARTIFACT_SCHEMA_VERSION,
    artifacts: artifactResult.data,
  };
}

export { artifactsSchema, assistantArtifactSchema, metadataBaseSchema } from "./schemas";
export * from "./types";
export * from "./identity";
