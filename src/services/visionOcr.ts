import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import type { VisionProvider } from '../domain/types';
import {
  extractJsonObject,
  normalizePlanGoals,
  normalizeProofChecked,
  OcrError,
  planOcrPrompt,
  proofOcrPrompt,
  type PlanOcrResult,
  type ProofOcrResult,
} from '../domain/ocr';

async function imageToBase64(uri: string): Promise<{ base64: string; mime: string }> {
  const base64 = await readAsStringAsync(uri, {
    encoding: EncodingType.Base64,
  });
  const lower = uri.toLowerCase();
  const mime = lower.endsWith('.png')
    ? 'image/png'
    : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
  return { base64, mime };
}

function friendlyHttpError(provider: string, status: number, body: string): OcrError {
  const lower = body.toLowerCase();
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return new OcrError(
      `${provider} quota hit (429). Free tiers are limited or zero for some models. ` +
        `Wait a bit and retry, try another Gemini model in Settings, or type/check goals manually. ` +
        `OpenAI API always needs paid credits.`,
    );
  }
  if (status === 401 || status === 403) {
    return new OcrError(`${provider} rejected the API key. Check Settings.`);
  }
  return new OcrError(`${provider} error ${status}: ${body.slice(0, 180)}`);
}

async function callOpenAI(params: {
  apiKey: string;
  prompt: string;
  base64: string;
  mime: string;
}): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: params.prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${params.mime};base64,${params.base64}`,
                detail: 'low',
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw friendlyHttpError('OpenAI', res.status, body);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new OcrError('OpenAI returned empty content');
  return content;
}

/** Prefer models that still expose free-tier quota; 2.0-flash is often limit: 0. */
const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-2.0-flash',
] as const;

async function callGemini(params: {
  apiKey: string;
  prompt: string;
  base64: string;
  mime: string;
}): Promise<string> {
  let lastError: OcrError | null = null;

  for (const model of GEMINI_MODELS) {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/` +
      `${model}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: params.prompt },
              {
                inline_data: {
                  mime_type: params.mime,
                  data: params.base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const content =
        data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!content) {
        lastError = new OcrError(`Gemini (${model}) returned empty content`);
        continue;
      }
      return content;
    }

    const body = await res.text();
    lastError = friendlyHttpError(`Gemini (${model})`, res.status, body);
    // Try next model on quota / not-found; stop on auth errors.
    if (res.status === 401 || res.status === 403) throw lastError;
  }

  throw lastError ?? new OcrError('Gemini OCR failed on all models');
}

async function runVision(params: {
  provider: VisionProvider;
  apiKey: string;
  prompt: string;
  imageUri: string;
}): Promise<{ text: string; raw: unknown }> {
  if (!params.apiKey.trim()) {
    throw new OcrError('Add a vision API key in Settings before using OCR.');
  }
  const { base64, mime } = await imageToBase64(params.imageUri);
  const text =
    params.provider === 'gemini'
      ? await callGemini({
          apiKey: params.apiKey.trim(),
          prompt: params.prompt,
          base64,
          mime,
        })
      : await callOpenAI({
          apiKey: params.apiKey.trim(),
          prompt: params.prompt,
          base64,
          mime,
        });
  const raw = extractJsonObject(text);
  return { text, raw };
}

export async function extractPlanGoalsFromImage(params: {
  imageUri: string;
  provider: VisionProvider;
  apiKey: string;
}): Promise<PlanOcrResult> {
  const { raw } = await runVision({
    ...params,
    prompt: planOcrPrompt(),
  });
  return { goals: normalizePlanGoals(raw), raw };
}

export async function detectProofCheckmarksFromImage(params: {
  imageUri: string;
  goals: string[];
  provider: VisionProvider;
  apiKey: string;
}): Promise<ProofOcrResult> {
  const { raw } = await runVision({
    provider: params.provider,
    apiKey: params.apiKey,
    imageUri: params.imageUri,
    prompt: proofOcrPrompt(params.goals),
  });
  return { checked: normalizeProofChecked(raw, params.goals.length), raw };
}
