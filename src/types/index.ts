export type District =
  | "Colombo"
  | "Kandy"
  | "Galle"
  | "Gampaha"
  | "Kurunegala"
  | "Negombo";

export type CategorySlug =
  | "Birthday"
  | "Anniversary"
  | "Valentine"
  | "Kids"
  | "Wedding";

export type BuilderCategory = "Chocolates" | "Toys" | "Watches" | "Cards";

export type UserRole = "CUSTOMER" | "SELLER" | "ADMIN" | "GUEST";

export type AccountStatus = "ACTIVE" | "PENDING" | "SUSPENDED";

export type SellerApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface UserPermissions {
  canBuy: boolean;
  canAccessSeller: boolean;
  canAccessAdmin: boolean;
  isSuspended: boolean;
}

export interface UserProfile {
  id: string;
  username?: string;
  name: string;
  initials: string;
  phone: string; // digits after +94, e.g. "77 123 4567"
  email?: string;
  role: UserRole;
  status: AccountStatus;
  avatarBg: string;
  language: "English" | "සිංහල" | "தமிழ்";
}

export interface Shop {
  id: string;
  slug: string;
  ownerId?: string | null;
  name: string;
  initials: string;
  pastelBg: string;
  district: District;
  address?: string | null;
  businessContact?: string | null;
  businessRegNo?: string | null;
  logoUrl?: string | null;
  rating: number;
  reviewCount: number;
  itemCount: number;
  verified: boolean;
  status?: AccountStatus;
  followersCount: number;
  tagline: string;
  deliveryFee: number;
  codAvailable: boolean;
  owner?: {
    id: string;
    name: string;
    email?: string | null;
  } | null;
}

export interface ProductVariant {
  id: string;
  label: string;
  image: string;
  swatchHex: string;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  type: "box" | "item";
  price: number;
  stockQuantity?: number;
  isAvailable?: boolean;
  inStock?: boolean;
  builderCategory?: BuilderCategory | null;
  shopId: string;
  shopName: string;
  district: District;
  rating: number;
  reviewCount: number;
  summary: string;
  description: string;
  categories: CategorySlug[];
  image: string;
  gallery: string[];
  pastelBg: string;
  variants?: ProductVariant[];
  deliveryFee: number;
  codAvailable: boolean;
  isNewArrival?: boolean;
  reviews: ProductReview[];
}

export interface BuilderBoxSize {
  id: "small" | "medium" | "large";
  name: string;
  shortLabel: string;
  maxItems: number;
  price: number;
  dimensions: string;
}

export interface BuilderItem {
  id: string;
  productId?: string | null;
  shopId: string;
  name: string;
  price: number;
  category: BuilderCategory;
  image: string;
  pastelBg: string;
  stockQuantity?: number;
  isAvailable?: boolean;
}

export interface CustomBoxConfig {
  id: string;
  shopId: string;
  shopName: string;
  sizeId: BuilderBoxSize["id"];
  items: BuilderItem[];
  ribbonColor: "Crimson" | "Blush" | "Gold" | "Sage";
  cardMessage: string;
  createdAt: string;
}

export interface CartItem {
  id: string;
  kind: "product" | "custom-box";
  productId?: string;
  title: string;
  subtitle: string;
  shopId: string;
  shopName: string;
  price: number;
  quantity: number;
  image: string;
  pastelBg: string;
  variantLabel?: string;
  cardMessage?: string;
  customBox?: CustomBoxConfig;
}

export type OrderStatus = "Pending" | "Packed" | "Shipped" | "Delivered";

export type PaymentMethod = "cod" | "card" | "bank";

export interface Order {
  id: string;
  orderNumber: string;
  title: string;
  subtitle: string;
  shopId: string;
  shopName: string;
  customerName: string;
  district: District;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  total: number;
  image: string;
  pastelBg: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sender: "buyer" | "seller";
  text: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  shopId: string;
  shopName: string;
  shopInitials: string;
  shopPastelBg: string;
  subject: string;
  lastMessage: string;
  lastTime: string;
  unreadCount: number;
  isOrderRelated: boolean;
  messages: ChatMessage[];
}

export interface StorySlide {
  id: string;
  image: string;
  caption: string;
  ctaLabel: string;
  ctaHref: string;
  postedAt: string;
}

export interface ShopStory {
  id: string;
  shopId: string;
  shopName: string;
  initials: string;
  pastelBg: string;
  viewed: boolean;
  slides: StorySlide[];
}

export interface SavedAddress {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  street: string;
  city: string;
  district: District;
  isDefault: boolean;
}

export interface SellerApplication {
  id: string;
  userId?: string | null;
  shopId?: string | null;
  shopName: string;
  shopDescription?: string;
  ownerName: string;
  district: District;
  shopAddress?: string;
  businessContact?: string;
  businessRegNo?: string | null;
  shopLogo?: string | null;
  additionalInfo?: string | null;
  phone: string;
  category: string;
  submittedAt: string;
  status: SellerApplicationStatus;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  user?: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    role: UserRole;
    status: AccountStatus;
  } | null;
  shop?: {
    id: string;
    name: string;
    slug: string;
    verified: boolean;
    status: AccountStatus;
  } | null;
  reviewedBy?: {
    id: string;
    name: string;
    email?: string | null;
  } | null;
}

export interface AdminUserRecord {
  id: string;
  supabaseId?: string | null;
  username?: string | null;
  name: string;
  initials: string;
  phone?: string | null;
  email?: string | null;
  role: UserRole;
  status: AccountStatus;
  avatarBg: string;
  createdAt: string;
  _count?: {
    orders: number;
    shops: number;
  };
}

export interface AdminAuditLogRecord {
  id: string;
  actorId: string;
  actor?: {
    id: string;
    name: string;
    email?: string | null;
  };
  action: string;
  targetType: string;
  targetId: string;
  detailsJson?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface SellerOverviewData {
  shop: Shop;
  products: Product[];
  orders: Order[];
  story: ShopStory | null;
  conversations: Conversation[];
  stats: {
    totalRevenue: number;
    totalOrders: number;
    pendingOrdersCount: number;
    productCount: number;
    activeProductCount?: number;
    outOfStockCount?: number;
    followersCount: number;
  };
}

export interface AdminOverviewData {
  stats: {
    totalGmv: number;
    totalOrders: number;
    totalUsers: number;
    customerCount?: number;
    sellerCount?: number;
    activeShops: number;
    pendingApplications: number;
    liveListings: number;
    totalReviews?: number;
    districtBreakdown?: Array<{ district: string; revenue: number }>;
  };
  users: AdminUserRecord[];
  sellerApplications: SellerApplication[];
  shops: Shop[];
  products: Product[];
  orders: Order[];
  auditLogs?: AdminAuditLogRecord[];
}
