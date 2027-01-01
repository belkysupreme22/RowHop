import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
} from "@nestjs/common";
import { pool, transaction } from "@rowhop/db";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";
import { origin, staff } from "../auth";
import { digest, valid } from "../plans";
import { user } from "../routes";

export type DB = Parameters<Parameters<typeof transaction>[0]>[0];
export function reason(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 60)
    throw new BadRequestException();
  return value.trim();
}
export async function operator(req: Request) {
  const session = await staff.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session?.user.twoFactorEnabled) throw new ForbiddenException();
  return session.user.id;
}
export async function scope(db: DB, actor: string, show: string, gate?: string) {
  const grant =
    gate === undefined
      ? await db.query(
          `select g.user_id from operator_grant g join cinema_layout l on l.venue=g.venue_id join performance p on p.layout_id=l.id where p.id=$1 and g.user_id=$2 for share of g`,
          [show, actor],
        )
      : await db.query(
          "select user_id from gate_grant where performance_id=$1 and user_id=$2 and gate=$3 for share",
          [show, actor, gate],
        );
  if (!grant.rowCount) throw new ForbiddenException();
}
type Audit = { show?: string; ticket?: string; gate?: string; device?: string; reason?: string };
export async function command(
  req: Request,
  action: string,
  run: (db: DB, actor: string, audit: Audit) => Promise<{ result: string; response: object }>,
  res?: Response,
) {
  let actor: string | undefined;
  const audit: Audit = {};
  try {
    if (req.get("origin") !== origin) throw new ForbiddenException();
    const identity = action === "cancel" ? (await user(req)).id : await operator(req);
    actor = identity;
    const key = valid(req.get("idempotency-key") ?? "");
    const fingerprint = digest(JSON.stringify([action, req.params, req.body]));
    return await transaction(async (db) => {
      await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [identity + key]);
      const previous = (
        await db.query("select * from venue_action where actor=$1 and key=$2", [identity, key])
      ).rows[0];
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new ConflictException("KEY_REUSED");
        if (action !== "cancel")
          await scope(db, identity, previous.performance_id, previous.gate ?? undefined);
        res?.set("Idempotent-Replay", "true");
        return previous.response;
      }
      const { result, response } = await run(db, identity, audit);
      await db.query(
        `insert into venue_action(actor,key,action,fingerprint,performance_id,ticket_id,device_id,gate,reason,result,response)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          identity,
          key,
          action,
          fingerprint,
          audit.show,
          audit.ticket,
          audit.device,
          audit.gate,
          audit.reason,
          result,
          response,
        ],
      );
      return response;
    });
  } catch (e) {
    if (e instanceof HttpException)
      await pool.query(
        "insert into venue_action(actor,action,performance_id,result) values($1,$2,$3,$4)",
        [actor, action, audit.show, `denied_${e.getStatus()}`],
      );
    throw e;
  }
}
