import {
  extractedGiftIntentSchema,
  VALID_DISTRICTS,
  type ExtractedGiftIntent,
  type GiftRecommendationInput,
} from "../schemas/gift-recommendation.schema";

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_PRIMARY_MODEL = "gemini-flash-lite-latest";
const DEFAULT_FALLBACK_MODEL = "gemini-3.1-flash-lite";
const GEMINI_TIMEOUT_MS = 8_000;

interface GeminiTelemetry {
  geminiCalls: number;
  geminiSuccesses: number;
  geminiFailures: number;
  fallbackCount: number;
  totalPromptTokens: number;
  totalOutputTokens: number;
  lastModelUsed: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

const telemetry: GeminiTelemetry = {
  geminiCalls: 0,
  geminiSuccesses: 0,
  geminiFailures: 0,
  fallbackCount: 0,
  totalPromptTokens: 0,
  totalOutputTokens: 0,
  lastModelUsed: null,
  lastLatencyMs: null,
  lastError: null,
  lastErrorAt: null,
};

export function getGeminiTelemetry() {
  return {
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    primaryModel: process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL,
    fallbackModel:
      process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL,
    ...telemetry,
  };
}

function normalizeDistrict(value: string | null | undefined): string | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  const matched = VALID_DISTRICTS.find((d) => d.toLowerCase() === lower);
  return matched ?? (value.trim() || null);
}

function dedupeStrings(values: Array<string | undefined | null>, max = 15): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    if (!val) continue;
    const clean = val.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function buildCompactPrompt(input: GiftRecommendationInput): string {
  const parts: string[] = [];
  if (input.prompt) parts.push(`Request: ${input.prompt}`);
  if (input.recipient) parts.push(`Recipient: ${input.recipient}`);
  if (input.age !== undefined) parts.push(`Age: ${input.age}`);
  if (input.occasion) parts.push(`Occasion: ${input.occasion}`);
  if (input.interests?.length) {
    parts.push(`Interests: ${input.interests.join(", ")}`);
  }
  if (input.budget !== undefined) parts.push(`Budget LKR: ${input.budget}`);
  if (input.preferredDistrict) parts.push(`District: ${input.preferredDistrict}`);
  if (input.additionalNotes) parts.push(`Notes: ${input.additionalNotes}`);
  return parts.join("\n").slice(0, 750);
}

const GEMINI_INTENT_SCHEMA = {
  type: "OBJECT",
  properties: {
    recipient: { type: "STRING", nullable: true },
    age: { type: "INTEGER", nullable: true },
    occasion: { type: "STRING", nullable: true },
    interests: { type: "ARRAY", items: { type: "STRING" } },
    budget: { type: "INTEGER", nullable: true },
    preferredDistrict: { type: "STRING", nullable: true },
    searchKeywords: { type: "ARRAY", items: { type: "STRING" } },
    summary: { type: "STRING" },
  },
  required: ["interests", "searchKeywords", "summary"],
} as const;

const SYSTEM_INSTRUCTION = [
  "You extract gift search preferences for GiftLK, a Sri Lankan curated gift marketplace.",
  "Return strict JSON matching the schema.",
  "Map occasion to Birthday, Anniversary, Valentine, Kids, or Wedding when fitting, or keep the named occasion.",
  "Convert Rs/LKR budget strings to integer LKR (e.g. 'Rs. 5,000' -> 5000).",
  "Generate 5-10 useful gift searchKeywords (related gift themes like tea, coffee, chocolate, candle, keepsake, plush, jewellery, botanical, frame).",
  "Never invent product names, seller names, or prices.",
].join(" ");

async function callGeminiModel(
  model: string,
  apiKey: string,
  compactText: string
): Promise<{
  rawText: string;
  promptTokens: number;
  outputTokens: number;
}> {
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: compactText }],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: GEMINI_INTENT_SCHEMA,
        temperature: 0.15,
        maxOutputTokens: 360,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Gemini HTTP ${response.status} on ${model}: ${errText.slice(0, 140)}`
    );
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    throw new Error(`Gemini returned empty output on ${model}`);
  }

  return {
    rawText,
    promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

/**
 * Deterministic backup parser used strictly when Gemini is unconfigured or temporarily failing.
 */
function extractIntentFallback(input: GiftRecommendationInput): ExtractedGiftIntent {
  const combined = [
    input.prompt ?? "",
    input.recipient ?? "",
    input.occasion ?? "",
    input.interests?.join(" ") ?? "",
    input.additionalNotes ?? "",
  ]
    .join(" ")
    .trim();
  const lower = combined.toLowerCase();

  let recipient = input.recipient ?? null;
  if (!recipient) {
    const recipientMatch = lower.match(
      /\b(father|dad|mother|mom|mum|wife|husband|girlfriend|boyfriend|partner|friend|best friend|sister|brother|son|daughter|kid|child|colleague|boss|teacher|parents)\b/
    );
    if (recipientMatch) {
      recipient =
        recipientMatch[1].charAt(0).toUpperCase() + recipientMatch[1].slice(1);
    }
  }

  let age = input.age ?? null;
  if (age === null) {
    const ageMatch = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:birthday|yrs?|years?\s*old)?\b/);
    if (ageMatch) {
      const candidate = Number.parseInt(ageMatch[1], 10);
      if (candidate >= 1 && candidate <= 115) {
        age = candidate;
      }
    }
  }

  let occasion = input.occasion ?? null;
  if (!occasion) {
    if (/\bbirthday\b|\bbday\b/.test(lower)) occasion = "Birthday";
    else if (/\banniversary\b/.test(lower)) occasion = "Anniversary";
    else if (/\bvalentine\b|\bromantic\b/.test(lower)) occasion = "Valentine";
    else if (/\bwedding\b|\bbride\b|\bgroom\b/.test(lower)) occasion = "Wedding";
    else if (/\bkids?\b|\bchild\b|\btoy\b/.test(lower)) occasion = "Kids";
  }

  let budget = input.budget ?? null;
  if (budget === null) {
    const budgetMatch = combined.match(
      /(?:rs\.?|lkr|budget\s*(?:is|of|around|under|below|max)?)\s*([0-9][0-9,]{2,6})/i
    );
    if (budgetMatch) {
      const val = Number.parseInt(budgetMatch[1].replace(/,/g, ""), 10);
      if (Number.isFinite(val) && val >= 100) budget = val;
    }
  }

  let preferredDistrict = normalizeDistrict(input.preferredDistrict);
  if (!preferredDistrict) {
    const foundDistrict = VALID_DISTRICTS.find((d) =>
      lower.includes(d.toLowerCase())
    );
    preferredDistrict = foundDistrict ?? null;
  }

  const keywordPool = [
    ...(input.interests ?? []),
    ...lower
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 3)
      .filter(
        (tok) =>
          ![
            "the",
            "and",
            "for",
            "with",
            "who",
            "loves",
            "like",
            "likes",
            "budget",
            "gift",
            "gifts",
            "find",
            "my",
            "his",
            "her",
            "their",
            "around",
            "under",
            "lkr",
            "rs",
            "years",
            "old",
          ].includes(tok)
      ),
  ];

  const interests = dedupeStrings(
    input.interests?.length ? input.interests : keywordPool.slice(0, 6),
    10
  );
  const searchKeywords = dedupeStrings([...interests, ...keywordPool], 15);

  const summaryBits: string[] = [];
  if (occasion) summaryBits.push(occasion);
  summaryBits.push("gift search");
  if (recipient) summaryBits.push(`for ${recipient}${age ? ` (${age})` : ""}`);
  if (interests.length > 0) summaryBits.push(`highlighting ${interests.slice(0, 3).join(", ")}`);
  if (budget) summaryBits.push(`under Rs. ${budget.toLocaleString("en-US")}`);

  return extractedGiftIntentSchema.parse({
    recipient,
    age,
    occasion,
    interests,
    budget,
    preferredDistrict,
    searchKeywords,
    summary: summaryBits.join(" ").slice(0, 300) || "Personalized GiftLK gift search",
  });
}

function mergeExplicitInputs(
  extracted: ExtractedGiftIntent,
  input: GiftRecommendationInput
): ExtractedGiftIntent {
  const mergedInterests = dedupeStrings([
    ...(input.interests ?? []),
    ...extracted.interests,
  ]);
  const mergedKeywords = dedupeStrings([
    ...(input.interests ?? []),
    ...extracted.interests,
    ...extracted.searchKeywords,
    ...(input.additionalNotes
      ? input.additionalNotes.split(/[\s,;]+/).filter((t) => t.length >= 3)
      : []),
  ], 18);

  return extractedGiftIntentSchema.parse({
    recipient: input.recipient ?? extracted.recipient,
    age: input.age ?? extracted.age,
    occasion: input.occasion ?? extracted.occasion,
    interests: mergedInterests,
    budget: input.budget ?? extracted.budget,
    preferredDistrict:
      normalizeDistrict(input.preferredDistrict) ??
      normalizeDistrict(extracted.preferredDistrict),
    searchKeywords: mergedKeywords,
    summary: extracted.summary,
  });
}

export interface IntentExtractionResult {
  intent: ExtractedGiftIntent;
  aiEngine: "gemini" | "fallback";
  model: string | null;
}

/**
 * Extracts structured gifting intent from natural language and/or form inputs
 * using Google Gemini with strict Zod validation and deterministic fallback.
 */
export async function extractGiftIntent(
  input: GiftRecommendationInput
): Promise<IntentExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const compactPrompt = buildCompactPrompt(input);

  if (!apiKey) {
    telemetry.fallbackCount += 1;
    return {
      intent: mergeExplicitInputs(extractIntentFallback(input), input),
      aiEngine: "fallback",
      model: null,
    };
  }

  const primaryModel =
    process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL;
  const fallbackModel =
    process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  const modelsToTry =
    primaryModel === fallbackModel
      ? [primaryModel]
      : [primaryModel, fallbackModel];

  const startedAt = Date.now();
  telemetry.geminiCalls += 1;

  for (const model of modelsToTry) {
    try {
      const result = await callGeminiModel(model, apiKey, compactPrompt);
      const parsedJson: unknown = JSON.parse(result.rawText);
      const validated = extractedGiftIntentSchema.parse(parsedJson);

      telemetry.geminiSuccesses += 1;
      telemetry.totalPromptTokens += result.promptTokens;
      telemetry.totalOutputTokens += result.outputTokens;
      telemetry.lastModelUsed = model;
      telemetry.lastLatencyMs = Date.now() - startedAt;

      return {
        intent: mergeExplicitInputs(validated, input),
        aiEngine: "gemini",
        model,
      };
    } catch (err) {
      telemetry.lastError =
        err instanceof Error ? err.message : "Gemini request failed";
      telemetry.lastErrorAt = new Date().toISOString();
    }
  }

  telemetry.geminiFailures += 1;
  telemetry.fallbackCount += 1;
  telemetry.lastLatencyMs = Date.now() - startedAt;

  return {
    intent: mergeExplicitInputs(extractIntentFallback(input), input),
    aiEngine: "fallback",
    model: null,
  };
}
