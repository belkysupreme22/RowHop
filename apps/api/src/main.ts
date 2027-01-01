import { Booking } from "./booking";
import { Checkout } from "./checkout";
import { Groups } from "./groups";
import { Venue } from "./venue/controller";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { HttpException, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { toNodeHandler } from "better-auth/node";
import { json, type NextFunction, type Request, type Response, raw } from "express";
import { customers, providers, staff } from "./auth";
import { Routes } from "./routes";
import { Streams } from "./streams";

@Module({ controllers: [Routes, Streams, Booking, Groups, Checkout, Venue] })
class Api {}
const app = await NestFactory.create(Api, { bodyParser: false });
const customerHandler = toNodeHandler(customers);
const staffHandler = toNodeHandler(staff);
const publicPaths = new Set([
  "/api/auth/email-otp/send-verification-otp",
  "/api/auth/sign-in/email-otp",
  "/api/auth/sign-out",
  "/api/auth/sign-in/social",
]);
const staffPaths = new Set([
  "/api/staff-auth/sign-in/email",
  "/api/staff-auth/sign-out",
  "/api/staff-auth/two-factor/verify-totp",
  "/api/staff-auth/sign-out",
]);
app.use((req: Request, res: Response, next: NextFunction) => {
  res.set({
    "X-Request-Id": randomUUID(),
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  });
  if (req.method === "GET" && req.path === "/api/auth/providers")
    return res.json(Object.keys(providers));
  if (
    (req.method === "GET" || req.method === "POST") &&
    Object.keys(providers).some((provider) => req.path === `/api/auth/callback/${provider}`)
  )
    return customerHandler(req, res);
  if (req.method === "POST" && publicPaths.has(req.path)) return customerHandler(req, res);
  if (req.method === "POST" && staffPaths.has(req.path)) return staffHandler(req, res);
  next();
});
app.use("/api/v1/webhooks/sandbox", raw({ type: "application/json", limit: "16kb" }));
app.use(json({ limit: "16kb" }));
app.useGlobalFilters({
  catch(error, host) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const detail = error instanceof HttpException ? error.getResponse() : null;
    const requestId = response.get("X-Request-Id");
    if (status >= 500) console.error(JSON.stringify({ requestId, status }));
    response.status(status).json({
      requestId,
      ...(typeof detail === "object" && detail && "conflicts" in detail ? detail : {}),
      code:
        detail && typeof detail === "object" && "conflicts" in detail
          ? "SEAT_CONFLICT"
          : error instanceof HttpException && error.message === "KEY_REUSED"
            ? "KEY_REUSED"
            : `HTTP_${status}`,
      message: status === 403 ? "Access denied" : "Request could not be completed",
      retryable: status >= 500,
    });
  },
});
await app.listen(4100, "0.0.0.0");
