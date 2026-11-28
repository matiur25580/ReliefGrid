import type { ErrorRequestHandler, Request, Response } from "express";
import { ZodError } from "zod";
import { logger } from "../config/logger.js";
import { HttpError } from "../utils/http.js";

export const notFound = (_req: Request, res: Response) =>
  res.status(404).json({ error: { code: "ROUTE_NOT_FOUND", message: "The requested resource was not found." } });

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Some submitted fields are invalid.", details: error.flatten().fieldErrors } });
  }
  if (error instanceof HttpError) {
    if (error.status >= 500) logger.error({ err: error }, "Request failed");
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  logger.error({ err: error }, "Unhandled request error");
  return res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
};
