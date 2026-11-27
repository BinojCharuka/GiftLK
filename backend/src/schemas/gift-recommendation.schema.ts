import { z } from "zod";

export const VALID_DISTRICTS = [
  "Colombo",
  "Kandy",
  "Galle",
  "Gampaha",
  "Kurunegala",
  "Negombo",
] as const;

export const VALID_OCCASIONS = [
  "Birthday",
  "Anniversary",
  "Valentine",
  "Kids",
  "Wedding",
] as const;

function parseOptionalInt(raw: unknown): number | undefined {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9]/g, "");
    if (!cleaned) return undefined;
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function parseInterestsInput(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) {
    const items = raw
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0);
    return items.length > 0 ? items.slice(0, 12) : undefined;
  }
  if (typeof raw === "string") {
    const items = raw
      .split(/[,;\n]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length > 0 ? items.slice(0, 12) : undefined;
  }
  return undefined;
}

export const giftRecommendationRawBodySchema = z.object({
  prompt: z.string().max(600).optional(),
  recipient: z.string().max(80).optional(),
  age: z.union([z.number(), z.string().max(16)]).optional(),
  occasion: z.string().max(80).optional(),
  interests: z.union([z.array(z.string().max(60)).max(12), z.string().max(300)]).optional(),
  budget: z.union([z.number(), z.string().max(32)]).optional(),
  preferredDistrict: z.string().max(60).optional(),
  additionalNotes: z.string().max(400).optional(),
});

export const giftRecommendationRequestSchema = z
  .object({
    prompt: z.string().trim().max(600).optional(),
    recipient: z.string().trim().max(80).optional(),
    age: z.number().int().min(1).max(120).optional(),
    occasion: z.string().trim().max(80).optional(),
    interests: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
    budget: z.number().int().min(100).max(5_000_000).optional(),
    preferredDistrict: z.string().trim().max(60).optional(),
    additionalNotes: z.string().trim().max(400).optional(),
  })
  .superRefine((val, ctx) => {
    const hasPrompt = Boolean(val.prompt && val.prompt.length >= 3);
    const hasStructured = Boolean(
      val.recipient ||
        val.occasion ||
        (val.interests && val.interests.length > 0) ||
        val.budget ||
        val.preferredDistrict ||
        val.additionalNotes
    );
    if (!hasPrompt && !hasStructured) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Please describe who the gift is for or enter at least one preference.",
      });
    }
  });

export type GiftRecommendationInput = z.infer<typeof giftRecommendationRequestSchema>;

export function parseGiftRecommendationInput(
  body: unknown
): GiftRecommendationInput {
  const raw = giftRecommendationRawBodySchema.parse(body ?? {});
  const normalized = {
    prompt: raw.prompt?.trim() || undefined,
    recipient: raw.recipient?.trim() || undefined,
    age: parseOptionalInt(raw.age),
    occasion: raw.occasion?.trim() || undefined,
    interests: parseInterestsInput(raw.interests),
    budget: parseOptionalInt(raw.budget),
    preferredDistrict: raw.preferredDistrict?.trim() || undefined,
    additionalNotes: raw.additionalNotes?.trim() || undefined,
  };
  return giftRecommendationRequestSchema.parse(normalized);
}

export const extractedGiftIntentSchema = z.object({
  recipient: z.string().trim().min(1).max(80).nullable().default(null),
  age: z.number().int().min(1).max(120).nullable().default(null),
  occasion: z.string().trim().min(1).max(80).nullable().default(null),
  interests: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
  budget: z.number().int().min(100).max(5_000_000).nullable().default(null),
  preferredDistrict: z.string().trim().min(1).max(60).nullable().default(null),
  searchKeywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  summary: z.string().trim().min(1).max(320),
});

export type ExtractedGiftIntent = z.infer<typeof extractedGiftIntentSchema>;

export const giftRecommendationItemSchema = z.object({
  productId: z.string(),
  slug: z.string(),
  name: z.string(),
  price: z.number().int(),
  image: z.string(),
  pastelBg: z.string(),
  district: z.string(),
  seller: z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    rating: z.number(),
    verified: z.boolean(),
    district: z.string(),
  }),
  productRating: z.number(),
  reviewCount: z.number().int(),
  categories: z.array(z.string()),
  codAvailable: z.boolean(),
  summary: z.string(),
  matchScore: z.number(),
  reason: z.string(),
});

export type GiftRecommendationItem = z.infer<typeof giftRecommendationItemSchema>;

export const giftRecommendationResponseSchema = z.object({
  recommendations: z.array(giftRecommendationItemSchema),
  intent: extractedGiftIntentSchema,
  meta: z.object({
    aiEngine: z.enum(["gemini", "fallback"]),
    model: z.string().nullable(),
    cached: z.boolean(),
    totalCatalogEvaluated: z.number().int(),
    withinBudgetCount: z.number().int(),
    sellersRepresented: z.number().int(),
    lowestCatalogPrice: z.number().int().nullable(),
    emptyMessage: z.string().nullable(),
  }),
});

export type GiftRecommendationResponse = z.infer<
  typeof giftRecommendationResponseSchema
>;
