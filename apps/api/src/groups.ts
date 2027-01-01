import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { pool } from "@rowhop/db";
import type { Request, Response } from "express";
import { origin } from "./auth";
import { create, digest, edit, linkToken, lockPlan, mutate, owner, readPlan, valid } from "./plans";
import { user } from "./routes";

function sameOrigin(req: Request) {
  if (req.get("origin") !== origin) throw new ForbiddenException();
}
async function write(req: Request, action: string) {
  sameOrigin(req);
  const actor = await user(req);
  const version = req.get("if-match")?.match(/^"(\d+)"$/)?.[1];
  return mutate(
    actor,
    req.get("idempotency-key") ?? "",
    [action, req.params, req.body, version],
    async (db) => {
      if (action === "create") return create(db, actor, req.body);
      const p = await lockPlan(db, actor.id, String(req.params.id), Number(version));
      if (action === "vote") {
        const vote = req.body?.vote;
        if (!["going", "declined"].includes(vote)) throw new BadRequestException();
        const r = await db.query("update participant set vote=$2 where id=$1 and role='friend'", [
          p.viewerId,
          vote,
        ]);
        if (!r.rowCount) throw new ForbiddenException();
      } else {
        owner(p);
        if (action === "change") await edit(db, p, String(req.params.member), req.body);
        if (action === "cancel")
          await db.query("update plan set cancelled_at=now() where id=$1", [p.id]);
        if (action === "link") {
          if (typeof req.body?.rotate !== "boolean") throw new BadRequestException();
          if (!req.body.rotate) return p.id;
          const nonce = randomUUID();
          await db.query("update plan set link_nonce=$2,token_digest=$3 where id=$1", [
            p.id,
            nonce,
            digest(linkToken(nonce)),
          ]);
        }
      }
      await db.query("update plan set version=version+1 where id=$1", [p.id]);
      return p.id;
    },
  );
}
@Controller("api/v1")
export class Groups {
  @Get("me/plans") async list(@Req() req: Request) {
    const actor = await user(req);
    const result = await pool.query(
      `select p.id from plan p join participant m on m.plan_id=p.id where m.user_id=$1 and m.revoked_at is null and p.performance_id is not null and p.expires_at>now() and p.cancelled_at is null order by p.expires_at desc limit 50`,
      [actor.id],
    );
    return Promise.all(result.rows.map((r) => readPlan(actor.id, r.id)));
  }
  @Get("plans/:id") async read(@Req() req: Request, @Param("id") id: string) {
    return readPlan((await user(req)).id, id);
  }
  @Post("plans") start(@Req() req: Request) {
    return write(req, "create");
  }
  @Patch("plans/:id/vote") vote(@Req() req: Request) {
    return write(req, "vote");
  }
  @Patch("plans/:id/members/:member") change(@Req() req: Request) {
    return write(req, "change");
  }
  @Post("plans/:id/cancel") @HttpCode(200) cancel(@Req() req: Request) {
    return write(req, "cancel");
  }
  @Post("plans/:id/link") @HttpCode(200) async link(@Req() req: Request) {
    const p = await write(req, "link");
    owner(p);
    const row = (
      await pool.query(
        "select link_nonce from plan where id=$1 and cancelled_at is null and expires_at>now()",
        [p.id],
      )
    ).rows[0];
    if (!row) throw new NotFoundException();
    return { joinUrl: `${origin}/join#${linkToken(row.link_nonce)}`, expiresAt: p.expiresAt };
  }
  @Post("invitations/preview") @HttpCode(200) async preview(@Req() req: Request) {
    sameOrigin(req);
    if (typeof req.body?.token !== "string") throw new BadRequestException();
    const row = (
      await pool.query(
        `select e.title "eventTitle",case when e.kind='football' then 'Addis Arena' else 'Screen One' end "venueName",s.starts_at "startsAt",p.expires_at "expiresAt" from plan p join performance s on p.performance_id=s.id join event e on p.event_id=e.id where token_digest=$1 and cancelled_at is null and expires_at>now()`,
        [digest(req.body.token)],
      )
    ).rows[0];
    if (!row) throw new NotFoundException();
    return row;
  }
  @Get("plans/:id/stream") async watch(
    @Req() req: Request,
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    const actor = await user(req);
    await readPlan(actor.id, valid(id));
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    let last = "",
      timer: NodeJS.Timeout;
    res.on("close", () => clearTimeout(timer));
    async function tick() {
      try {
        const p = await readPlan((await user(req)).id, id);
        const next = JSON.stringify([p.version, p.state, p.members.map((m) => m.available)]);
        if (next !== last) {
          last = next;
          res.write(`event: plan\ndata: ${JSON.stringify({ revision: p.version })}\n\n`);
        } else res.write(": live\n\n");
        if (!res.destroyed) timer = setTimeout(tick, 1800);
      } catch {
        res.end("event: revoked\ndata: {}\n\n");
      }
    }
    await tick();
  }
}
