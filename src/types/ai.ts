export interface GiftRecommendationRequest {
  prompt?: string;
  recipient?: string;
  age?: number | string;
  occasion?: string;
  interests?: string[] | string;
  budget?: number | string;
  preferredDistrict?: string;
  additionalNotes?: string;
}

export interface ExtractedGiftIntent {
  recipient: string | null;
  age: number | null;
  occasion: string | null;
  interests: string[];
  budget: number | null;
  preferredDistrict: string | null;
  searchKeywords: string[];
  summary: string;
}

export interface GiftRecommendationItem {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  pastelBg: string;
  district: string;
  seller: {
    id: string;
    name: string;
    slug: string;
    rating: number;
    verified: boolean;
    district: string;
  };
  productRating: number;
  reviewCount: number;
  categories: string[];
  codAvailable: boolean;
  summary: string;
  matchScore: number;
  reason: string;
}

export interface GiftRecommendationResponse {
  recommendations: GiftRecommendationItem[];
  intent: ExtractedGiftIntent;
  meta: {
    aiEngine: "gemini" | "fallback";
    model: string | null;
    cached: boolean;
    totalCatalogEvaluated: number;
    withinBudgetCount: number;
    sellersRepresented: number;
    lowestCatalogPrice: number | null;
    emptyMessage: string | null;
  };
}
