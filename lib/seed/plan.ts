export function upsertByKey<T>(existing: readonly T[], incoming: T, key: (item: T) => string): T[] {
  const index = existing.findIndex((item) => key(item) === key(incoming));
  if (index === -1) return [...existing, incoming];
  return existing.map((item, itemIndex) => itemIndex === index ? { ...item, ...incoming } : item);
}

export function uniqueSeedLabels(labels: readonly string[]): string[] {
  const seen = new Set<string>();
  return labels.filter((label) => {
    const normalized = label.trim().toLowerCase();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

export function shouldInitializeSeedProfile(
  existing: { onboarding_completed: boolean } | null,
  userWasCreated: boolean,
): boolean {
  return userWasCreated && existing !== null && !existing.onboarding_completed;
}

export function shouldInitializeAdminTestDefault(input: {
  adminCreated: boolean;
  hasDefault: boolean;
}): boolean {
  return input.adminCreated || !input.hasDefault;
}

export function preserveExistingSeedState<T>(existing: T | null, desired: T): T {
  return existing ?? desired;
}

export const seedEmails = {
  admin: "admin@example.com",
  beginner: "principiante@example.com",
  intermediate: "intermedio@example.com",
} as const;
