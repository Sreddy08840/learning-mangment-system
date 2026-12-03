import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../utils/errors";
import { env } from "../config/env";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({
    success: false,
    message: "Endpoint not found",
  });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      ...(err.details ? { errors: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_root";
      fieldErrors[key] = fieldErrors[key] || [];
      fieldErrors[key].push(issue.message);
    }
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      errors: fieldErrors,
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A record with this unique value already exists",
        code: "UNIQUE_CONSTRAINT",
      });
    }
    if (err.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Requested record was not found",
        code: "RECORD_NOT_FOUND",
      });
    }
  }

  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Malformed JSON request body",
      code: "INVALID_JSON",
    });
  }

  if (!env.isTest) {
    console.error("Unhandled API Error:", err);
  }

  return res.status(500).json({
    success: false,
    message: env.isProduction ? "Internal server error" : (err as Error)?.message || "Internal server error",
    code: "INTERNAL_ERROR",
  });
}
