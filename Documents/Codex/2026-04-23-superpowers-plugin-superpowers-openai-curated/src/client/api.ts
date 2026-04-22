import {
  draftSchema,
  generatedNoteSchema,
  type Draft,
  type GeneratedNote,
  type NoteTemplate,
  type UpsertDraftInput
} from "../shared/schemas";

async function parseJson<T>(response: Response, parser: { parse(value: unknown): T }) {
  const data = (await response.json()) as unknown;
  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : "Request failed";
    throw new Error(message);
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
