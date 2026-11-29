import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import {
  buildPowerZoneArtifacts,
  buildTssArtifacts,
  buildWeeklyPlanArtifacts,
} from "@/lib/artifacts/builders";
import {
  calculatePowerZones,
  calculateTss,
  generateWeeklyPlan,
} from "@/lib/ai/tools";
import { toolCalculateSchema } from "@/lib/validation/schemas";
import { isE2EPreviewRequest } from "@/lib/e2e-preview";

export async function POST(request: Request) {
  try {
    const input = await readJson(request, toolCalculateSchema);
    if (!isE2EPreviewRequest(request)) await requireActiveUser();

    if (input.tool === "power_zones") {
      const result = calculatePowerZones({ ftpWatts: input.input.ftpWatts });
      return ok({
        result,
        artifacts: buildPowerZoneArtifacts(result, input.input),
      });
    }

    if (input.tool === "tss") {
      const result = calculateTss({
        duracionMinutos: input.input.durationMinutes,
        ftpWatts: input.input.ftpWatts,
        ...(input.input.normalizedPowerWatts !== undefined
          ? { npWatts: input.input.normalizedPowerWatts }
          : {}),
        ...(input.input.intensityFtpPct !== undefined
          ? { intensidadPct: input.input.intensityFtpPct }
          : {}),
      });
      return ok({
        result,
        artifacts: buildTssArtifacts(result, input.input),
      });
    }

    const result = generateWeeklyPlan({
      nivel: input.input.level,
      diasDisponibles: input.input.availableDays,
      objetivo: input.input.goal,
      horasSemanales: input.input.weeklyHours,
      weekStart: input.input.weekStart,
    });
    return ok({
      result,
      artifacts: buildWeeklyPlanArtifacts(result, input.input, {
        timeZone: input.input.timeZone,
      }),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
