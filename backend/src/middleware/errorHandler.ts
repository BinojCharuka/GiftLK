import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "HTTP_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  void _next;
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation error",
      code: "VALIDATION_ERROR",
      issues: err.errors.map((e) => ({
        path: e.path.join("."),
        message: e.message,
      })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002"
  ) {
    const targets = Array.isArray(err.meta?.target)
      ? err.meta.target.map((t) => String(t).toLowerCase())
      : typeof err.meta?.target === "string"
      ? [err.meta.target.toLowerCase()]
      : [];

    if (targets.some((t) => t.includes("email"))) {
      res.status(409).json({
        error: "An account with this email address already exists.",
        code: "EMAIL_CONFLICT",
      });
      return;
    }
    if (targets.some((t) => t.includes("phone"))) {
      res.status(409).json({
        error: "This phone number is already registered with another account.",
        code: "PHONE_CONFLICT",
      });
      return;
    }
    if (targets.some((t) => t.includes("username"))) {
      res.status(409).json({
        error: "That username is already taken. Please choose another.",
        code: "USERNAME_TAKEN",
      });
      return;
    }
    if (targets.some((t) => t.includes("supabaseid"))) {
      res.status(409).json({
        error: "This sign-in identity is already linked to an account.",
        code: "IDENTITY_CONFLICT",
      });
      return;
    }
    res.status(409).json({
      error: "A record with this unique value already exists.",
      code: "UNIQUE_CONFLICT",
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    (err.code === "P1001" || err.code === "P1017")
  ) {
    res.status(503).json({
      error: "Database is waking up from idle sleep. Please retry.",
      code: "DB_RECONNECTING",
    });
    return;
  }

  console.error("API Error:", err);
  res.status(500).json({
    error: "Internal server error",
    code: "INTERNAL_ERROR",
  });
}
