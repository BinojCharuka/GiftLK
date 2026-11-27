import { prisma } from "../lib/prisma";
import {
  extractGiftIntent,
  getGeminiTelemetry,
} from "./gemini.service";
import type {
  ExtractedGiftIntent,
  GiftRecommendationInput,
  GiftRecommendationItem,
  GiftRecommendationResponse,
} from "../schemas/gift-recommendation.schema";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 150;
const MAX_RESULTS = 6;

interface CacheEntry {
  expiresAt: number;
  response: GiftRecommendationResponse;
}

const recommendationCache = new Map<string, CacheEntry>();

let totalRequests = 0;
let cacheHits = 0;

export function getRecommendationUsageStats() {
  return {
    totalRequests,
    cacheHits,
    cacheSize: recommendationCache.size,
    cacheTtlSeconds: Math.round(CACHE_TTL_MS / 1000),
    gemini: getGeminiTelemetry(),
  };
}

/**
 * Domain synonym map so user interests match curated Sri Lankan gift products
 * cleanly (e.g., "gardening"/"coffee" -> botanical/tea/spice/relaxing items)
 * while final reasons only reference genuine attributes of the DB product.
 */
const INTEREST_SYNONYMS: Record<string, string[]> = {
  coffee: ["tea", "brew", "ceylon", "spice", "mug", "ceramic", "truffle", "chocolate"],
  tea: ["ceylon", "botanical", "spice", "herbal", "infuser", "ceramic", "relax"],
  gardening: ["botanical", "floral", "flower", "petal", "nature", "herbal", "tea", "sage", "scented"],
  reading: ["candle", "tea", "coffee", "warm", "cozy", "classic", "relax", "frame"],
  chocolate: ["choco", "truffle", "cocoa", "sweet", "candy", "dessert", "hamper"],
  sweets: ["chocolate", "choco", "truffle", "sweetly", "snack", "cake"],
  spa: ["self-care", "bath", "candle", "scrub", "botanical", "relax", "luxe"],
  selfcare: ["self-care", "bath", "candle", "scrub", "relax", "pamper"],
  relax: ["candle", "tea", "botanical", "self-care", "sage", "aromatherapy"],
  romantic: ["rose", "valentine", "bracelet", "anniversary", "love", "keepsake"],
  jewelry: ["bracelet", "gold", "rose", "accessories", "charm"],
  jewellery: ["bracelet", "gold", "rose", "accessories", "charm"],
  kids: ["plush", "teddy", "toy", "fun", "playful", "puzzle", "game"],
  toys: ["plush", "teddy", "toy", "kids", "fun", "bear"],
  memories: ["photo", "frame", "keepsake", "card", "polaroid"],
  photography: ["photo", "frame", "keepsake"],
  decor: ["candle", "frame", "floral", "sage", "mini"],
};

interface CatalogProductRow {
  id: string;
  slug: string;
  title: string;
  type: string;
  price: number;
  shopId: string;
  shopName: string;
  district: string;
  rating: number;
  reviewCount: number;
  summary: string;
  description: string;
  categories: string[];
  image: string;
  pastelBg: string;
  codAvailable: boolean;
  shop: {
    id: string;
    slug: string;
    name: string;
    district: string;
    rating: number;
    verified: boolean;
    itemCount: number;
    tagline: string;
  };
}

function buildCacheKey(
  input: GiftRecommendationInput,
  catalogSignature: string
): string {
  const normalized = {
    p: (input.prompt ?? "").trim().toLowerCase().replace(/\s+/g, " "),
    r: (input.recipient ?? "").trim().toLowerCase(),
    a: input.age ?? null,
    o: (input.occasion ?? "").trim().toLowerCase(),
    i: (input.interests ?? []).map((s) => s.trim().toLowerCase()).sort(),
    b: input.budget ?? null,
    d: (input.preferredDistrict ?? "").trim().toLowerCase(),
    n: (input.additionalNotes ?? "").trim().toLowerCase().replace(/\s+/g, " "),
  };
  return `${catalogSignature}::${JSON.stringify(normalized)}`;
}

function setCacheEntry(key: string, response: GiftRecommendationResponse) {
  if (recommendationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = recommendationCache.keys().next().value;
    if (oldestKey) recommendationCache.delete(oldestKey);
  }
  recommendationCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    response,
  });
}

function expandSearchTokens(intent: ExtractedGiftIntent): {
  directTerms: string[];
  expandedTerms: string[];
} {
  const rawTerms = [
    ...intent.interests,
    ...intent.searchKeywords,
  ]
    .flatMap((phrase) => phrase.toLowerCase().split(/[^a-z0-9-]+/))
    .filter((tok) => tok.length >= 3);

  const directSet = new Set(rawTerms);
  const expandedSet = new Set<string>();

  for (const term of directSet) {
    const cleaned = term.replace(/-/g, "");
    const syns = INTEREST_SYNONYMS[term] ?? INTEREST_SYNONYMS[cleaned];
    if (syns) {
      for (const s of syns) {
        if (!directSet.has(s)) expandedSet.add(s);
      }
    }
  }

  return {
    directTerms: Array.from(directSet),
    expandedTerms: Array.from(expandedSet),
  };
}

interface ScoredCandidate {
  product: CatalogProductRow;
  score: number;
  reason: string;
}

function scoreProduct(
  product: CatalogProductRow,
  intent: ExtractedGiftIntent,
  directTerms: string[],
  expandedTerms: string[]
): ScoredCandidate {
  let score = 0;
  const reasons: string[] = [];

  const titleLower = product.title.toLowerCase();
  const summaryLower = product.summary.toLowerCase();
  const descLower = product.description.toLowerCase();
  const categoriesLower = product.categories.map((c) => c.toLowerCase());
  const combinedHaystack = `${titleLower} ${summaryLower} ${descLower} ${product.shop.tagline.toLowerCase()} ${categoriesLower.join(" ")}`;

  // 1. Occasion match
  if (intent.occasion) {
    const occ = intent.occasion.toLowerCase();
    const catHit = categoriesLower.some(
      (c) => c === occ || occ.includes(c) || c.includes(occ)
    );
    const textHit =
      titleLower.includes(occ) ||
      summaryLower.includes(occ) ||
      descLower.includes(occ);

    if (catHit) {
      score += 24;
      reasons.push(`Curated for ${intent.occasion}`);
    } else if (textHit) {
      score += 14;
      reasons.push(`Fits ${intent.occasion} gifting`);
    }
  }

  // 2. Direct interest / keyword matches
  const matchedDirect: string[] = [];
  for (const term of directTerms) {
    if (titleLower.includes(term) || summaryLower.includes(term)) {
      score += 18;
      matchedDirect.push(term);
    } else if (combinedHaystack.includes(term)) {
      score += 10;
      matchedDirect.push(term);
    }
  }

  // 3. Expanded semantic matches (capped contribution so direct hits win)
  const matchedExpanded: string[] = [];
  let expandedPoints = 0;
  for (const term of expandedTerms) {
    if (combinedHaystack.includes(term)) {
      expandedPoints = Math.min(expandedPoints + 7, 22);
      if (matchedExpanded.length < 3) matchedExpanded.push(term);
    }
  }
  score += expandedPoints;

  if (matchedDirect.length > 0) {
    const shown = Array.from(new Set(matchedDirect)).slice(0, 3).join(", ");
    reasons.push(`Matches interests (${shown})`);
  } else if (matchedExpanded.length > 0) {
    const shown = Array.from(new Set(matchedExpanded)).slice(0, 3).join(", ");
    reasons.push(`Pairs well with ${shown} preferences`);
  }

  // 4. Recipient & age suitability adjustments
  const rec = `${intent.recipient ?? ""} ${intent.interests.join(" ")}`.toLowerCase();
  const isKidsProduct =
    categoriesLower.includes("kids") || /\bkids?\b|\btoy\b/.test(titleLower);
  const isRomanticProduct = categoriesLower.includes("valentine");
  const isFeminineJewelry = /\brose gold\b|\bbracelet\b|\bnecklace\b|\bjewelry\b|\bjewellery\b/.test(
    `${titleLower} ${summaryLower}`
  );
  const asksForKids = /\bkids?\b|\bchild|\btoy|\bplush/.test(rec);
  const isChildTarget =
    /\bkid\b|\bchild\b|\bson\b|\bdaughter\b/.test(rec) ||
    (intent.age !== null && intent.age <= 14);
  const isAdultTarget =
    !isChildTarget &&
    ((intent.age !== null && intent.age >= 16) ||
      /\bfather|dad|mother|mom|mum|wife|husband|girlfriend|boyfriend|partner|colleague|boss|teacher|parents|friend\b/.test(
        rec
      ));
  const isMasculineTarget = /\bfather|dad|husband|boyfriend|brother\b/.test(
    (intent.recipient ?? "").toLowerCase()
  );
  const isOlderFamilyTarget =
    /\bfather\b|\bdad\b|\bmother\b|\bmom\b|\bmum\b|\bparents\b|\bgrand/.test(rec) ||
    (intent.age !== null && intent.age >= 45);
  const isRomanticTarget =
    /\bwife\b|\bhusband\b|\bgirlfriend\b|\bboyfriend\b|\bpartner\b/.test(rec);

  if (isChildTarget) {
    if (isKidsProduct) {
      score += 20;
      reasons.push("Age-appropriate surprise");
    } else if (/plush|teddy|chocolate/.test(combinedHaystack)) {
      score += 10;
    }
  } else if (isKidsProduct && !asksForKids) {
    score -= isAdultTarget ? 60 : 28;
  }

  if (isMasculineTarget && isFeminineJewelry && !/\bjewel|\bbracelet/.test(rec)) {
    score -= 26;
  }

  if (isOlderFamilyTarget) {
    if (/tea|botanical|spice|classic|coffee|candle|frame|chocolate|truffle/.test(combinedHaystack)) {
      score += 12;
    }
    if (isRomanticProduct && !/birthday|anniversary/.test(categoriesLower.join(" "))) {
      score -= 8;
    }
  }

  if (isRomanticTarget && (isRomanticProduct || categoriesLower.includes("anniversary"))) {
    score += 14;
  }

  // 5. Preferred district match
  if (intent.preferredDistrict) {
    const pref = intent.preferredDistrict.toLowerCase();
    if (
      product.district.toLowerCase() === pref ||
      product.shop.district.toLowerCase() === pref
    ) {
      score += 12;
      reasons.push(`Ships locally from ${product.district}`);
    }
  }

  // 6. Budget utilization & value-for-money fit
  if (intent.budget !== null && intent.budget > 0) {
    const ratio = product.price / intent.budget;
    if (ratio >= 0.45 && ratio <= 0.98) {
      score += 10;
    } else if (ratio > 0.25) {
      score += 6;
    } else {
      score += 2;
    }
    reasons.push(`Rs. ${product.price.toLocaleString("en-US")} (within budget)`);
  }

  // 7. Seller quality + small-seller discovery boost
  const qualityScore = Math.round(product.rating * 2.5 + product.shop.rating * 1.5);
  const smallerSellerBoost = product.shop.itemCount <= 25 ? 4 : 0;
  score += qualityScore + smallerSellerBoost;

  if (reasons.length === 0) {
    reasons.push(
      `Highly rated (${product.rating.toFixed(1)}★) gift from ${product.shop.name}`
    );
  } else {
    reasons.push(`From ${product.shop.name} (${product.shop.district})`);
  }

  return {
    product,
    score: Math.max(0, Math.round(score)),
    reason: reasons.slice(0, 4).join(" • "),
  };
}

/**
 * Selects top recommendations while ensuring fair representation across multiple sellers.
 */
function selectDiverseTopProducts(
  scored: ScoredCandidate[],
  limit: number
): ScoredCandidate[] {
  const sorted = [...scored]
    .filter((item) => item.score > 12)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.product.rating - a.product.rating;
    });

  const candidatePool =
    sorted.length > 0
      ? sorted
      : [...scored].sort((a, b) => b.score - a.score).slice(0, 3);

  const selected: ScoredCandidate[] = [];
  const usedIds = new Set<string>();
  const shopCounts = new Map<string, number>();

  // Pass 1: pick best match per distinct shop first so smaller sellers surface fairly
  for (const item of candidatePool) {
    if (selected.length >= limit) break;
    if ((shopCounts.get(item.product.shopId) ?? 0) === 0) {
      selected.push(item);
      usedIds.add(item.product.id);
      shopCounts.set(item.product.shopId, 1);
    }
  }

  // Pass 2: fill remaining slots by pure highest match score (up to 2 per seller unless pool is tiny)
  for (const maxPerShop of [2, 99]) {
    for (const item of candidatePool) {
      if (selected.length >= limit) break;
      if (usedIds.has(item.product.id)) continue;
      if ((shopCounts.get(item.product.shopId) ?? 0) < maxPerShop) {
        selected.push(item);
        usedIds.add(item.product.id);
        shopCounts.set(
          item.product.shopId,
          (shopCounts.get(item.product.shopId) ?? 0) + 1
        );
      }
    }
  }

  return selected.sort((a, b) => b.score - a.score);
}

/**
 * Hybrid AI + Neon PostgreSQL Gift Finder:
 * 1) Extracts structured gifting requirements via Gemini (with fallback)
 * 2) Queries all active/approved shops & products from Neon PostgreSQL
 * 3) Filters strictly within budget & ranks across sellers with grounded reasons
 */
export async function recommendGifts(
  input: GiftRecommendationInput
): Promise<GiftRecommendationResponse> {
  totalRequests += 1;

  const [productAgg, shopAgg] = await Promise.all([
    prisma.product.aggregate({
      where: {
        isAvailable: true,
        stockQuantity: { gt: 0 },
        shop: { status: "ACTIVE" },
      },
      _count: true,
      _max: { createdAt: true, price: true },
      _min: { price: true },
      _sum: { price: true },
    }),
    prisma.shop.aggregate({
      where: { status: "ACTIVE" },
      _count: true,
      _max: { createdAt: true },
      _sum: { itemCount: true },
    }),
  ]);

  const catalogSignature = `${productAgg._count}-${
    productAgg._max?.createdAt?.getTime() ?? 0
  }-${productAgg._sum?.price ?? 0}-${shopAgg._count}-${
    shopAgg._max?.createdAt?.getTime() ?? 0
  }-${shopAgg._sum?.itemCount ?? 0}`;

  const cacheKey = buildCacheKey(input, catalogSignature);
  const cached = recommendationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    cacheHits += 1;
    return {
      ...cached.response,
      meta: {
        ...cached.response.meta,
        cached: true,
      },
    };
  }

  const extraction = await extractGiftIntent(input);
  const { intent } = extraction;

  const activeProducts = await prisma.product.findMany({
    where: {
      isAvailable: true,
      stockQuantity: { gt: 0 },
      shop: {
        status: "ACTIVE",
        OR: [{ ownerId: null }, { owner: { status: "ACTIVE" } }],
      },
      ...(intent.budget !== null ? { price: { lte: intent.budget } } : {}),
    },
    include: {
      shop: {
        select: {
          id: true,
          slug: true,
          name: true,
          district: true,
          rating: true,
          verified: true,
          itemCount: true,
          tagline: true,
        },
      },
    },
  });

  const { directTerms, expandedTerms } = expandSearchTokens(intent);

  const scored = activeProducts.map((product) =>
    scoreProduct(product, intent, directTerms, expandedTerms)
  );

  const chosen = selectDiverseTopProducts(scored, MAX_RESULTS);

  const recommendations: GiftRecommendationItem[] = chosen.map(
    ({ product, score, reason }) => ({
      productId: product.id,
      slug: product.slug,
      name: product.title,
      price: product.price,
      image: product.image,
      pastelBg: product.pastelBg,
      district: product.district,
      seller: {
        id: product.shop.id,
        name: product.shop.name,
        slug: product.shop.slug,
        rating: product.shop.rating,
        verified: product.shop.verified,
        district: product.shop.district,
      },
      productRating: product.rating,
      reviewCount: product.reviewCount,
      categories: product.categories,
      codAvailable: product.codAvailable,
      summary: product.summary,
      matchScore: score,
      reason,
    })
  );

  const sellersRepresented = new Set(
    recommendations.map((item) => item.seller.id)
  ).size;

  const lowestPrice = productAgg._min?.price ?? null;
  let emptyMessage: string | null = null;
  if (recommendations.length === 0) {
    emptyMessage =
      intent.budget !== null && lowestPrice !== null && intent.budget < lowestPrice
        ? `No active products are priced at or below Rs. ${intent.budget.toLocaleString(
            "en-US"
          )}. Our curated gifts currently start from Rs. ${lowestPrice.toLocaleString(
            "en-US"
          )}.`
        : "No matching gifts were found within your exact criteria. Try increasing your budget or broadening your interests.";
  }

  const response: GiftRecommendationResponse = {
    recommendations,
    intent,
    meta: {
      aiEngine: extraction.aiEngine,
      model: extraction.model,
      cached: false,
      totalCatalogEvaluated: productAgg._count,
      withinBudgetCount: activeProducts.length,
      sellersRepresented,
      lowestCatalogPrice: lowestPrice,
      emptyMessage,
    },
  };

  setCacheEntry(cacheKey, response);
  return response;
}
