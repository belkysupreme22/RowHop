import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { pool, required, settle } from "@rowhop/db";
import type { Request } from "express";
import { origin } from "./auth";
import { attempt, begin, createOrder, listOrders, order, tickets } from "./orders";
import { valid } from "./plans";
import { user } from "./routes";

async function writer(req: Request) {
  if (req.get("origin") !== origin) throw new ForbiddenException();
  return [(await user(req)).id, valid(req.get("idempotency-key") ?? "")] as const;
}
@Controller("api/v1")
export class Checkout {
  @Post("orders") async create(@Req() req: Request) {
    return createOrder(...(await writer(req)), req.body);
  }
  @Get("orders/:id") async get(@Req() req: Request, @Param("id") id: string) {
    return order((await user(req)).id, id);
  }
  @Get("me/orders") async history(@Req() req: Request) {
    return listOrders((await user(req)).id);
  }
  @Get("me/tickets") async wallet(@Req() req: Request) {
    return tickets((await user(req)).id);
  }
  @Post("orders/:id/attempts") @HttpCode(202) async pay(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    if (process.env.ROWHOP_ENV !== "sandbox") throw new NotFoundException();
    return begin(...(await writer(req)), id, req.body);
  }
  @Get("orders/:id/attempts/:attempt") async payment(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("attempt") ref: string,
  ) {
    return attempt((await user(req)).id, id, ref);
  }
  // This is the local provider fixture's protocol only.
  @Post("webhooks/sandbox") @HttpCode(200) async notify(@Req() req: Request) {
    if (process.env.ROWHOP_ENV !== "sandbox") throw new NotFoundException();
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException();
    const signature = req.get("x-sandbox-signature") ?? "";
    const expected = createHmac("sha256", required("AUTH_SECRET"))
      .update("rowhop-sandbox:")
      .update(req.body)
      .digest();
    if (
      !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(expected, Buffer.from(signature, "hex"))
    )
      throw new ForbiddenException();
    let event: { attemptId: string; eventId: string };
    try {
      event = JSON.parse(req.body.toString());
    } catch {
      throw new BadRequestException();
    }
    const ref = valid(event?.attemptId),
      id = valid(event?.eventId);
    const digest = createHash("sha256").update(req.body).digest("hex");
    const receipt = await pool.query(
      `insert into webhook_receipt(id,attempt_id,digest) select $1,id,$3 from payment_attempt where id=$2
 on conflict(id) do update set id=excluded.id where webhook_receipt.digest=excluded.digest returning id`,
      [id, ref, digest],
    );
    if (!receipt.rowCount) throw new ConflictException();
    const due = await pool.query(
      "select id from sandbox_result where attempt_id=$1 and processed_at is null and ready_at<=now()",
      [ref],
    );
    for (const row of due.rows) await settle(row.id);
    return { received: true };
  }
}
