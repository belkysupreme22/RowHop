import { createHash } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { transaction } from "@rowhop/db";
import { mayClaim, uuid } from "@rowhop/domain";

export async function claim(
  user: { id: string; email: string; emailVerified: boolean },
  key: string,
  token: unknown,
): Promise<Model["Claim"]> {
  if (!uuid.test(key) || typeof token !== "string" || token.length < 24 || token.length > 512)
    throw new BadRequestException();
  const digest = createHash("sha256").update(token).digest("hex");
  return transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [user.id + key]);
    const previous = await db.query(
      "select token_digest from claim_receipt where actor=$1 and key=$2",
      [user.id, key],
    );
    if (previous.rowCount && previous.rows[0].token_digest !== digest)
      throw new ConflictException("KEY_REUSED");
    const plan = (
      await db.query(
        `select id, expires_at <= now() expired, cancelled_at,
 exists(select 1 from seat_hold h join quote q on q.id=h.quote_id
 where q.plan_id=p.id and h.state='consumed') booked
 from plan p where token_digest=$1 for update`,
        [digest],
      )
    ).rows[0];
    if (!plan) throw new NotFoundException();

    const member = (
      await db.query(
        `select id,email,user_id as "userId",revoked_at as "revokedAt"
from participant where plan_id=$1 and email=$2 for update`,
        [plan.id, user.email.toLowerCase()],
      )
    ).rows[0];
    // Previously verified members can reopen the final booking status from a saved link.
    if (!(plan.booked && member?.userId === user.id)) {
      if (plan.cancelled_at) throw new NotFoundException();
      if (plan.expired) throw new GoneException();
    }
    if (!member || !mayClaim(member, user)) throw new ForbiddenException();
    if (!member.userId) {
      await db.query("update participant set user_id=$1 where id=$2", [user.id, member.id]);
      await db.query("update plan set version=version+1 where id=$1", [plan.id]);
    }
    if (!previous.rowCount)
      await db.query(
        "insert into claim_receipt(actor,key,token_digest,member_id) values ($1,$2,$3,$4)",
        [user.id, key, digest, member.id],
      );
    return { planId: plan.id, memberId: member.id };
  });
}
