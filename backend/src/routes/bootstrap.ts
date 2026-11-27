import { Router } from "express";
import {
  getCachedPublicCatalog,
  getCachedUserBootstrap,
} from "../lib/cache";
import {
  resolvePublicBuilderItems,
  serializeProduct,
} from "../lib/catalogHelpers";
import { prisma } from "../lib/prisma";
import {
  computeUserPermissions,
  optionalAuth,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const bootstrapRouter = Router();

interface RawOrderRow {
  id: string;
  orderNumber: string;
  title: string;
  subtitle: string;
  shopId: string;
  shopName: string;
  userId: string | null;
  customerName: string;
  district: string;
  deliveryAddress: string;
  paymentMethod: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  image: string;
  pastelBg: string;
  createdAt: string;
}

interface RawCustomBoxRow {
  id: string;
  shopId: string;
  shopName: string;
  sizeId: string;
  itemIds: string[];
  ribbonColor: string;
  cardMessage: string;
  createdAt: string;
}

interface RawCartRow {
  id: string;
  kind: string;
  productId: string | null;
  title: string;
  subtitle: string;
  shopId: string;
  shopName: string;
  price: number;
  quantity: number;
  image: string;
  pastelBg: string;
  variantLabel: string | null;
  cardMessage: string | null;
  customBoxJson: unknown;
}

interface RawUserBundle {
  orders: RawOrderRow[];
  conversations: Array<Record<string, unknown>>;
  savedAddresses: Array<Record<string, unknown>>;
  savedBoxes: RawCustomBoxRow[];
  wishlist: string[];
  followedShops: string[];
  cart: RawCartRow[];
  ownedShop: Record<string, unknown> | null;
  latestSellerApplication: Record<string, unknown> | null;
}

function toIsoUtc(raw: string): string {
  if (!raw) return new Date().toISOString();
  if (raw.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(raw)) return raw;
  const parsed = new Date(`${raw.replace(" ", "T")}Z`);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString();
}

export async function loadPublicCatalog() {
  return getCachedPublicCatalog(async () => {
    const [shops, products, boxSizes, builderItemRows, stories] =
      await Promise.all([
        prisma.shop.findMany({
          where: { status: "ACTIVE" },
          orderBy: { name: "asc" },
        }),
        prisma.product.findMany({
          where: { isAvailable: true, shop: { status: "ACTIVE" } },
          include: { reviews: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.builderBoxSize.findMany({ orderBy: { price: "asc" } }),
        prisma.builderItem.findMany({
          include: {
            shop: { select: { status: true } },
            product: {
              select: {
                id: true,
                shopId: true,
                title: true,
                type: true,
                price: true,
                image: true,
                pastelBg: true,
                stockQuantity: true,
                isAvailable: true,
                builderCategory: true,
                categories: true,
              },
            },
          },
        }),
        prisma.shopStory.findMany({
          where: { shop: { status: "ACTIVE" } },
          include: { slides: { orderBy: { createdAt: "desc" } } },
        }),
      ]);
    const builderItems = resolvePublicBuilderItems(builderItemRows);
    return {
      shops,
      products: products.map(serializeProduct),
      boxSizes,
      builderItems,
      rawBuilderItems: builderItemRows,
      stories,
    };
  });
}

async function fetchUserBundleSingleRoundtrip(
  userId: string,
  userRole: string
): Promise<RawUserBundle> {
  const rows = await prisma.$queryRaw<Array<{ data: RawUserBundle }>>`
    SELECT json_build_object(
      'orders', COALESCE((
        SELECT json_agg(row_data)
        FROM (
          SELECT o.* FROM "Order" o
          WHERE o."userId" = ${userId}
          ORDER BY o."createdAt" DESC
        ) row_data
      ), '[]'::json),
      'conversations', COALESCE((
        SELECT json_agg(conv_row)
        FROM (
          SELECT c.*,
            COALESCE((
              SELECT json_agg(m ORDER BY m."createdAt" ASC)
              FROM "Message" m
              WHERE m."conversationId" = c."id"
            ), '[]'::json) AS messages
          FROM "Conversation" c
          LEFT JOIN "Shop" s ON s."id" = c."shopId"
          WHERE c."userId" = ${userId}
            OR (${userRole} = 'SELLER' AND s."ownerId" = ${userId})
          ORDER BY c."updatedAt" DESC
        ) conv_row
      ), '[]'::json),
      'savedAddresses', COALESCE((
        SELECT json_agg(a) FROM "SavedAddress" a WHERE a."userId" = ${userId}
      ), '[]'::json),
      'savedBoxes', COALESCE((
        SELECT json_agg(b) FROM "CustomBox" b WHERE b."userId" = ${userId}
      ), '[]'::json),
      'wishlist', COALESCE((
        SELECT json_agg(w."productId") FROM "WishlistItem" w WHERE w."userId" = ${userId}
      ), '[]'::json),
      'followedShops', COALESCE((
        SELECT json_agg(f."shopId") FROM "ShopFollow" f WHERE f."userId" = ${userId}
      ), '[]'::json),
      'cart', COALESCE((
        SELECT json_agg(ci ORDER BY ci."createdAt" ASC) FROM "CartItem" ci WHERE ci."userId" = ${userId}
      ), '[]'::json),
      'ownedShop', CASE WHEN ${userRole} = 'SELLER' THEN (
        SELECT row_to_json(sh) FROM "Shop" sh WHERE sh."ownerId" = ${userId} LIMIT 1
      ) ELSE NULL END,
      'latestSellerApplication', (
        SELECT row_to_json(sa) FROM "SellerApplication" sa
        WHERE sa."userId" = ${userId}
        ORDER BY sa."createdAt" DESC
        LIMIT 1
      )
    ) AS data
  `;

  return (
    rows[0]?.data ?? {
      orders: [],
      conversations: [],
      savedAddresses: [],
      savedBoxes: [],
      wishlist: [],
      followedShops: [],
      cart: [],
      ownedShop: null,
      latestSellerApplication: null,
    }
  );
}

bootstrapRouter.get("/health", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: "connected" });
  } catch (err) {
    next(err);
  }
});

bootstrapRouter.get(
  "/bootstrap",
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const authUser = req.dbUser;

      // Run cached public catalog + cached single-roundtrip user bundle concurrently
      const [publicCatalog, userBundle] = await Promise.all([
        loadPublicCatalog(),
        authUser && authUser.status === "ACTIVE"
          ? getCachedUserBootstrap(authUser.id, () =>
            fetchUserBundleSingleRoundtrip(authUser.id, authUser.role)
          )
          : authUser
            ? getCachedUserBootstrap(`${authUser.id}:suspended`, async () => {
              const latest = await prisma.sellerApplication.findFirst({
                where: { userId: authUser.id },
                orderBy: { createdAt: "desc" },
              });
              return {
                orders: [],
                conversations: [],
                savedAddresses: [],
                savedBoxes: [],
                wishlist: [],
                followedShops: [],
                cart: [],
                ownedShop: null,
                latestSellerApplication: latest as unknown as Record<
                  string,
                  unknown
                > | null,
              } satisfies RawUserBundle;
            })
            : Promise.resolve(null),
      ]);

      const {
        shops,
        products,
        boxSizes,
        builderItems,
        rawBuilderItems,
        stories,
      } = publicCatalog;
      const itemMap = new Map(
        (rawBuilderItems ?? builderItems).map((i) => [
          i.id,
          {
            id: i.id,
            shopId: i.shopId,
            name: i.name,
            price: i.price,
            category: i.category,
            image: i.image,
            pastelBg: i.pastelBg,
          },
        ])
      );

      const bundle: RawUserBundle = userBundle ?? {
        orders: [],
        conversations: [],
        savedAddresses: [],
        savedBoxes: [],
        wishlist: [],
        followedShops: [],
        cart: [],
        ownedShop: null,
        latestSellerApplication: null,
      };

      const savedBoxes = bundle.savedBoxes.map((box) => ({
        id: box.id,
        shopId: box.shopId,
        shopName: box.shopName,
        sizeId: box.sizeId,
        items: (box.itemIds ?? [])
          .map((id) => itemMap.get(id))
          .filter((x): x is NonNullable<typeof x> => Boolean(x)),
        ribbonColor: box.ribbonColor,
        cardMessage: box.cardMessage,
        createdAt: box.createdAt,
      }));

      res.json({
        user: authUser
          ? {
            id: authUser.id,
            username: authUser.username ?? undefined,
            name: authUser.name,
            initials: authUser.initials,
            phone: authUser.phone ?? "",
            email: authUser.email ?? undefined,
            role: authUser.role,
            status: authUser.status,
            avatarBg: authUser.avatarBg,
            language: authUser.language,
          }
          : null,
        permissions: authUser ? computeUserPermissions(authUser) : null,
        ownedShop: bundle.ownedShop,
        latestSellerApplication: bundle.latestSellerApplication,
        shops,
        products,
        boxSizes,
        builderItems,
        orders: bundle.orders.map((o) => ({
          ...o,
          createdAt: toIsoUtc(o.createdAt),
        })),
        conversations: bundle.conversations,
        stories,
        savedAddresses: bundle.savedAddresses,
        savedBoxes,
        cart: bundle.cart.map((i) => ({
          id: i.id,
          kind: i.kind,
          productId: i.productId ?? undefined,
          title: i.title,
          subtitle: i.subtitle,
          shopId: i.shopId,
          shopName: i.shopName,
          price: i.price,
          quantity: i.quantity,
          image: i.image,
          pastelBg: i.pastelBg,
          variantLabel: i.variantLabel ?? undefined,
          cardMessage: i.cardMessage ?? undefined,
          customBox: i.customBoxJson ?? undefined,
        })),
        wishlist: bundle.wishlist,
        followedShops: bundle.followedShops,
      });
    } catch (err) {
      next(err);
    }
  }
);
