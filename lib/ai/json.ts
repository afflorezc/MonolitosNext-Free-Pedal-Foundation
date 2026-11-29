export function extractJson(content: string): unknown {
  let cleaned = content.trim();
  if (cleaned.includes("</think")) cleaned = cleaned.split("</think").at(-1)?.trim() ?? "";
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  }
  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    } catch {
      return null;
    }
  }
}

export function cleanAnswer(content: string): string {
  let answer = content.trim();
  if (answer.includes("</think")) answer = answer.split("</think").at(-1)?.trim() ?? "";
  return answer;
}
