import OpenAI from "openai";
import {
  type AccountPersona,
  generatedNoteSchema,
  type GeneratedNote,
  type NoteTemplate,
  templateSchema
} from "../../shared/schemas";
import { z } from "zod";
import type { AppConfig } from "../config";
import { buildMatrixPrompt, buildPrompt, buildRepairPrompt } from "./prompt";

export { buildMatrixPrompt, buildPrompt, buildRepairPrompt };

export type GenerateNoteInput = {
  topic: string;
  template: NoteTemplate;
};

export type GenerateMatrixNoteInput = GenerateNoteInput & {
  sourceBrief: string;
  imagePaths: string[];
  persona: Pick<AccountPersona, "tone" | "audience" | "styleRules" | "bannedPhrases" | "tagPreferences" | "promptTemplate">;
};

export type CompletionClient = {
  createCompletion(prompt: string): Promise<string>;
};

const generateNoteInputSchema = z.object({
  topic: z.string().trim().min(1),
  template: templateSchema
});

export function createOpenAICompletionClient(config: AppConfig): CompletionClient {
  let openAIClient: OpenAI | null = null;

  return {
    async createCompletion(prompt: string) {
      if (!config.openaiApiKey) {
        throw new Error("本地服务不能读取当前 Codex 会话凭证，请在 .env 配置 OPENAI_API_KEY。");
      }

      if (openAIClient === null) {
        openAIClient = new OpenAI({
          apiKey: config.openaiApiKey,
          baseURL: config.openaiBaseUrl
        });
      }

      const response = await openAIClient.chat.completions.create({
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
  if (!raw || !raw.trim()) {
    throw new Error("AI response was empty");
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("AI response was not valid JSON");
  }
}

function parseGeneratedNote(raw: string, template: NoteTemplate): GeneratedNote {
  const parsed = parseModelJson(raw);
  const note = generatedNoteSchema.parse(parsed);

  if (note.template !== template) {
    throw new Error("AI response template did not match requested template");
  }

  return note;
}

function shouldRepairResponse(raw: string, error: unknown) {
  if (!raw || !raw.trim()) {
    return false;
  }

  if (error instanceof z.ZodError) {
    return true;
  }

  if (error instanceof Error) {
    return error.message === "AI response was not valid JSON" || error.message === "AI response template did not match requested template";
  }

  return false;
}

export async function generateNote(
  input: GenerateNoteInput,
  client: CompletionClient
): Promise<GeneratedNote> {
  const normalizedInput = generateNoteInputSchema.parse(input);
  const { topic, template } = normalizedInput;
  const prompt = buildPrompt({ topic, template });
  const raw = await client.createCompletion(prompt);

  try {
    return parseGeneratedNote(raw, template);
  } catch (error) {
    if (!shouldRepairResponse(raw, error)) {
      throw error;
    }
  }

  const repairedRaw = await client.createCompletion(buildRepairPrompt(raw, template));
  return parseGeneratedNote(repairedRaw, template);
}

const generateMatrixNoteInputSchema = generateNoteInputSchema.extend({
  sourceBrief: z.string().trim().default(""),
  imagePaths: z.array(z.string().trim().min(1)).default([]),
  persona: z.object({
    tone: z.string().trim().min(1),
    audience: z.string().trim().min(1),
    styleRules: z.array(z.string().trim().min(1)).default([]),
    bannedPhrases: z.array(z.string().trim().min(1)).default([]),
    tagPreferences: z.array(z.string().trim().min(1)).default([]),
    promptTemplate: z.string().trim().default("")
  })
});

export async function generateMatrixNote(
  input: GenerateMatrixNoteInput,
  client: CompletionClient
): Promise<GeneratedNote> {
  const normalizedInput = generateMatrixNoteInputSchema.parse(input);
  const prompt = buildMatrixPrompt(normalizedInput);
  const raw = await client.createCompletion(prompt);

  try {
    return parseGeneratedNote(raw, normalizedInput.template);
  } catch (error) {
    if (!shouldRepairResponse(raw, error)) {
      throw error;
    }
  }

  const repairedRaw = await client.createCompletion(buildRepairPrompt(raw, normalizedInput.template));
  return parseGeneratedNote(repairedRaw, normalizedInput.template);
}
