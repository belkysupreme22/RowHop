import { createHmac } from "node:crypto";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { pool, required } from "@rowhop/db";
import type { Request, Response } from "express";
import { digest, valid } from "../plans";
import { command, reason, scope } from "./access";

export async function credential(actor: string, ticketId: string) {
  const id = valid(ticketId);
  const code = createHmac("sha256", required("AUTH_SECRET"))
    .update(`rowhop-admit-v1:${id}`)
    .digest("base64url");
  const row = await pool.query(
    "update ticket set credential_digest=$3 where id=$1 and holder=$2 and state='valid' returning id",
    [id, actor, digest(code)],
  );
  if (!row.rowCount) {
    const own = await pool.query("select 1 from ticket where id=$1 and holder=$2", [id, actor]);
    if (!own.rowCount) throw new NotFoundException();
    throw new ConflictException();
  }
  return { credential: code };
}
export function scan(req: Request, res: Response) {
  return command(
    req,
    "scan",
    async (db, actor, audit) => {
      const body: Model["Scan"] = req.body;
      const show = valid(body?.performanceId);
      audit.show = show;
      const gate = reason(body.gate);
      audit.gate = gate;
      audit.device = valid(body.deviceId);
      await scope(db, actor, show, gate);
      if (
        typeof body.credential !== "string" ||
        body.credential.length < 24 ||
        body.credential.length > 512
      )
        throw new BadRequestException();
      // Independent tickets can be checked concurrently. Cancellation takes an exclusive show lock.
      await db.query("select id from performance where id=$1 for share", [show]);
      const t = (
        await db.query(
          "select id,state,performance_id from ticket where credential_digest=$1 for update",
          [digest(body.credential)],
        )
      ).rows[0];
      const clock = (
        await db.query(
          `select clock_timestamp() stamp,status in ('open','closed') and clock_timestamp() between starts_at-interval '2 hours' and starts_at+interval '3 hours' as allowed from performance where id=$1`,
          [show],
        )
      ).rows[0];
      let result: Model["ScanResult"]["result"];
      if (!t) result = "invalid";
      else if (t.performance_id !== show) result = "wrong_event";
      else {
        audit.ticket = t.id;
        if (t.state === "redeemed") result = "duplicate";
        else if (t.state !== "valid") result = t.state;
        else if (!clock.allowed) result = "outside_window";
        else {
          await db.query("update ticket set state='redeemed',redeemed_at=$2 where id=$1", [
            t.id,
            clock.stamp,
          ]);
          result = "admit";
        }
      }
      return { result, response: { result, scannedAt: clock.stamp } };
    },
    res,
  );
}
