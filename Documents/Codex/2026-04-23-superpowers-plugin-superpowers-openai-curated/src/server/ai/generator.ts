import OpenAI from "openai";
import {
  generatedNoteSchema,
  type GeneratedNote,
  type NoteTemplate,
  templateSchema
} from "../../shared/schemas";
import type { AppConfig } from "../config";
import { buildPrompt } from "./prompt";

export { buildPrompt };

export type GenerateNoteInput = {
  topic: string;
  template: NoteTemplate;
};

export type CompletionClient = {
  createCompletion(prompt: string): Promise<string>;
};

export function createOpenAICompletionClient(config: AppConfig): CompletionClient {
  const client = new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl
  });

  return {
    async createCompletion(prompt: string) {
      if (!config.openaiApiKey) {
        throw new Error("OPENAI_API_KEY is missing");
      }

      const response = await client.chat.completions.create({
        model: config.openaiModel,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.8
      });

      return response.choices[0]?.message?.content ?? "";
    }
  };
}

function parseModelJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("AI response was not valid JSON");
  }
}

export async function generateNote(
  input: GenerateNoteInput,
  client: CompletionClient
): Promise<GeneratedNote> {
  const template = templateSchema.parse(input.template);
  const prompt = buildPrompt({ topic: input.topic, template });
  const raw = await client.createCompletion(prompt);
  const parsed = parseModelJson(raw);
  return generatedNoteSchema.parse(parsed);
}
