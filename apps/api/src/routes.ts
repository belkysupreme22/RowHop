import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { pool } from "@rowhop/db";
import { uuid } from "@rowhop/domain";
import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import { customers, origin, staff } from "./auth";
import { claim } from "./invitations";

export async function user(req: Request) {
  const identity = await customers.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!identity?.user.emailVerified) throw new UnauthorizedException();
  return identity.user;
}
@Controller("api/v1")
export class Routes {
  @Get("ready")
  async ready() {
    const result = await pool.query(
      "select 1 from worker_heartbeat where name='sandbox' and seen_at>now()-interval '20 seconds'",
    );
    if (!result.rowCount) throw new ServiceUnavailableException();
    return { ready: true };
  }
  @Get("events")
  async events() {
    const { rows } = await pool.query<Model["Event"]>("select * from event order by id");
    return { items: rows.map((row) => ({ ...row, poster: new URL(row.poster, origin).href })) };
  }
  @Get("events/:id")
  async event(@Param("id") id: string) {
    const result = (await this.events()).items.find((e) => e.id === id);
    if (!result) throw new NotFoundException();
    return result;
  }
  @Get("me")
  async profile(@Req() req: Request): Promise<Model["Me"]> {
    const { id, email, name } = await user(req);
    return { userId: id, email, displayName: name || email.split("@")[0], roles: ["customer"] };
  }
  @Post("invitations/claim")
  @HttpCode(200)
  async accept(@Req() req: Request) {
    if (req.get("origin") !== origin) throw new ForbiddenException();
    return claim(await user(req), req.get("idempotency-key") ?? "", req.body?.token);
  }
  @Get("ops/venues/:id/access")
  async access(@Param("id") id: string, @Req() req: Request) {
    const session = await staff.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session?.user.twoFactorEnabled || !uuid.test(id)) throw new ForbiddenException();
    const grant = await pool.query(
      "select 1 from operator_grant where user_id=$1 and venue_id=$2",
      [session.user.id, id],
    );
    if (!grant.rowCount) throw new ForbiddenException();
    return { venueId: id, role: "operator" };
  }
}
