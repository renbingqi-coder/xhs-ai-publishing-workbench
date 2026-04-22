import {
  automationRunSchema,
  draftSchema,
  generatedNoteSchema,
  type Draft,
  type AutomationRun,
  type GeneratedNote,
  type NoteTemplate,
  type UpsertDraftInput
} from "../shared/schemas";

async function parseJson<T>(response: Response, parser: { parse(value: unknown): T }) {
  const text = await response.text();
  let data: unknown;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : text || response.statusText || "Request failed";
    throw new Error(message);
  }

  if (data === undefined) {
    throw new Error("Invalid JSON response");
  }

  return parser.parse(data);
}

export async function generateDraft(topic: string, template: NoteTemplate): Promise<GeneratedNote> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, template })
  });
  return parseJson(response, generatedNoteSchema);
}

export async function saveDraft(input: UpsertDraftInput): Promise<Draft> {
  const response = await fetch("/api/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  return parseJson(response, draftSchema);
}

export async function preparePublish(draftId: string): Promise<AutomationRun> {
  const response = await fetch(`/api/drafts/${draftId}/prepare-publish`, {
    method: "POST"
  });
  return parseJson(response, automationRunSchema);
}
