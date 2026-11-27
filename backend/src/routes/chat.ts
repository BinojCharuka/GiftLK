import { Router } from "express";
import { z } from "zod";
import { invalidateUserBootstrapCache } from "../lib/cache";
import { prisma } from "../lib/prisma";
import {
  requireActiveAccount,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const chatRouter = Router();

chatRouter.use(requireAuth, requireActiveAccount);

chatRouter.get(
  "/conversations",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.dbUser!;
      const conversations = await prisma.conversation.findMany({
        where:
          user.role === "SELLER"
            ? {
                OR: [{ userId: user.id }, { shop: { ownerId: user.id } }],
              }
            : { userId: user.id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
        orderBy: { updatedAt: "desc" },
      });
      res.json({ conversations });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post(
  "/conversations",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const { shopId, subject } = z
        .object({
          shopId: z.string().min(1),
          subject: z.string().optional(),
        })
        .parse(req.body);

      const existing = await prisma.conversation.findFirst({
        where: { shopId, userId },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
      if (existing) {
        res.json({ conversation: existing });
        return;
      }

      const shop = await prisma.shop.findUnique({ where: { id: shopId } });
      if (!shop || shop.status !== "ACTIVE") {
        res.status(404).json({ error: "Shop not found" });
        return;
      }

      const conversation = await prisma.conversation.create({
        data: {
          shopId: shop.id,
          userId,
          shopName: shop.name,
          shopInitials: shop.initials,
          shopPastelBg: shop.pastelBg,
          subject: subject || `${shop.name} Inquiry`,
          lastMessage: "Start a conversation",
          lastTime: "Now",
          unreadCount: 0,
          isOrderRelated: false,
        },
        include: { messages: true },
      });
      invalidateUserBootstrapCache(userId);
      res.status(201).json({ conversation });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.patch(
  "/conversations/:id/read",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const conv = await prisma.conversation.findUnique({
        where: { id: String(req.params.id) },
        include: { shop: true },
      });
      if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      const user = req.dbUser!;
      const isParticipant =
        conv.userId === user.id ||
        (user.role === "SELLER" && conv.shop.ownerId === user.id) ||
        user.role === "ADMIN";
      if (!isParticipant) {
        res.status(403).json({ error: "Forbidden: cannot access conversation" });
        return;
      }

      await prisma.conversation.update({
        where: { id: conv.id },
        data: { unreadCount: 0 },
      });
      invalidateUserBootstrapCache(user.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post(
  "/conversations/:id/messages",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { text } = z
        .object({
          text: z.string().trim().min(1).max(1500),
        })
        .parse(req.body);

      const conv = await prisma.conversation.findUnique({
        where: { id: String(req.params.id) },
        include: { shop: true },
      });
      if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      const user = req.dbUser!;
      const isShopOwner =
        user.role === "SELLER" && conv.shop.ownerId === user.id;
      const isBuyerOwner = conv.userId === user.id;

      if (!isShopOwner && !isBuyerOwner) {
        res.status(403).json({ error: "Forbidden: cannot post in this chat" });
        return;
      }

      const sender = isShopOwner && !isBuyerOwner ? "seller" : "buyer";

      const msg = await prisma.message.create({
        data: {
          conversationId: conv.id,
          sender,
          text,
          timestamp: "Now",
        },
      });

      await prisma.conversation.update({
        where: { id: conv.id },
        data: {
          lastMessage: text,
          lastTime: "Just now",
          unreadCount: 0,
        },
      });

      invalidateUserBootstrapCache();
      res.status(201).json({ message: msg });
    } catch (err) {
      next(err);
    }
  }
);
