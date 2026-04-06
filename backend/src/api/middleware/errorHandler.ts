import type { NextFunction, Request, Response } from "express";

/** Matches contract ErrorResponse: { error: { code, message } }. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function toClientMessage(err: unknown): { status: number; code: string; message: string } {
  if (err instanceof HttpError) {
    return { status: err.statusCode, code: err.code, message: err.message };
  }
  if (err instanceof Error) {
    return {
      status: 500,
      code: "internal_error",
      message: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
    };
  }
  return { status: 500, code: "internal_error", message: "Internal server error" };
}

/**
 * Express error middleware: maps thrown values to a consistent JSON body and HTTP status.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, code, message } = toClientMessage(err);
  const body: ApiErrorBody = { error: { code, message } };
  res.status(status).json(body);
}

export function notFoundHandler(_req: Request, res: Response): void {
  const body: ApiErrorBody = {
    error: { code: "not_found", message: "Resource not found" },
  };
  res.status(404).json(body);
}

/** Narrow helper for route handlers that catch and rethrow with HTTP semantics. */
export function getErrorPayload(err: unknown): ApiErrorBody {
  const { code, message } = toClientMessage(err);
  return { error: { code, message } };
}

export function isHttpError(err: unknown): err is HttpError {
  return err instanceof HttpError;
}
