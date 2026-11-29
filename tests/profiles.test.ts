import { describe, expect, it } from "vitest";
import { applyProfileUpdate, buildOnboardedProfile, deriveLevel, deriveWeeklyHours, determineTrainingBasis, estimateFtpRange, normalizeTestProfileCreate } from "@/lib/profiles/derivation";
import { testRiderProfile } from "@/e2e/fixtures";

describe("rider profile derivation", () => {
  it("derives weekly hours and experience-based levels", () => {
    expect(deriveWeeklyHours(3, 90)).toBe(4.5);
    expect(deriveWeeklyHours(0, 90)).toBeNull();
    expect(deriveLevel(1.5, 12)).toBe("principiante");
    expect(deriveLevel(4, 18)).toBe("intermedio");
    expect(deriveLevel(7, 36)).toBe("avanzado");
    expect(deriveLevel(9, 72)).toBe("experto");
  });

  it("estimates bounded FTP ranges from weight and level", () => {
    expect(estimateFtpRange(70, "intermedio")).toEqual([154, 196, 175]);
    expect(estimateFtpRange(65, "avanzado")).toEqual([188, 228, 208]);
    expect(estimateFtpRange(null, "intermedio")).toBeNull();
  });

  it("chooses power, heart-rate, or RPE training basis", () => {
    expect(determineTrainingBasis("measured", { has_power_meter: true })).toBe("power");
    expect(determineTrainingBasis("unknown", { has_heart_rate_monitor: true })).toBe("heart_rate");
    expect(determineTrainingBasis("estimated", {})).toBe("rpe");
  });

  it("onboards measured, estimated, and unknown FTP states", () => {
    const base = { modality: "ruta" as const, goal: "resistencia" as const, availableDays: 3, weeklyRides: 3, avgRideMinutes: 60, experienceMonths: 24, equipment: {}, preferences: {}, units: "metric", estimateFtp: false };
    expect(buildOnboardedProfile(testRiderProfile, { ...base, knownFtpWatts: 220 }).ftpStatus).toBe("measured");
    expect(buildOnboardedProfile(testRiderProfile, { ...base, weightKg: 70, estimateFtp: true }).ftpStatus).toBe("estimated");
    expect(buildOnboardedProfile(testRiderProfile, base).ftpStatus).toBe("unknown");
  });

  it("normalizes test-profile FTP, weekly hours, and training basis like personal profiles", () => {
    const profile = normalizeTestProfileCreate({
      label: "Intermedio de prueba",
      isDefault: false,
      ftpWatts: 220,
      weeklyRides: 3,
      avgRideMinutes: 60,
      equipment: { has_power_meter: true },
    });
    expect(profile.ftpStatus).toBe("measured");
    expect(profile.ftpConfidence).toBe("medium");
    expect(profile.weeklyHours).toBe(3);
    expect(profile.trainingBasis).toBe("power");
    expect(profile.onboardingCompleted).toBe(true);
  });

  it("respeta la fuente y confianza del nivel definidas por el administrador", () => {
    const profile = normalizeTestProfileCreate({
      label: "Perfil con metadata",
      isDefault: false,
      level: "experto",
      levelSource: "self_reported",
      levelConfidence: "low",
    });
    expect(profile.level).toBe("experto");
    expect(profile.levelSource).toBe("self_reported");
    expect(profile.levelConfidence).toBe("low");
  });

  it("keeps estimated FTP ranges supplied by the admin form", () => {
    const profile = normalizeTestProfileCreate({
      label: "Perfil estimado",
      isDefault: false,
      ftpStatus: "estimated",
      ftpEstimatedWatts: 175,
      ftpEstimatedMinWatts: 154,
      ftpEstimatedMaxWatts: 196,
      ftpConfidence: "low",
    });
    expect(profile.ftpStatus).toBe("estimated");
    expect(profile.ftpEstimatedWatts).toBe(175);
    expect(profile.ftpEstimatedMinWatts).toBe(154);
    expect(profile.ftpEstimatedMaxWatts).toBe(196);
  });

  it("re-derives level and estimated FTP after profile updates", () => {
    const updated = applyProfileUpdate({ ...testRiderProfile, ftpStatus: "estimated", ftpWatts: null }, { weeklyHours: 9, experienceMonths: 72, weightKg: 75 });
    expect(updated.level).toBe("experto");
    expect(updated.ftpEstimatedMinWatts).not.toBeNull();
    expect(updated.levelSource).toBe("derived");
  });
});
