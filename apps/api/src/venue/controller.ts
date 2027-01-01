import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { expireLocked, lockShow, pool, publishChange } from "@rowhop/db";
import type { Request, Response } from "express";
import { tickets } from "../orders";
import { valid } from "../plans";
import { user } from "../routes";
import { command, operator, reason, scope } from "./access";
import { credential, scan } from "./admission";
import { cancel, decide } from "./cancellations";

@Controller("api/v1")
export class Venue {
  @Get("tickets/:id") async read(@Req() req: Request, @Param("id") id: string) {
    const item = (await tickets((await user(req)).id)).find((t) => t.id === valid(id));
    if (!item) throw new NotFoundException();
    return item;
  }
  @Get("tickets/:id/credential") async pass(@Req() req: Request, @Param("id") id: string) {
    return credential((await user(req)).id, id);
  }
  @Post("gate/scans") @HttpCode(200) check(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return scan(req, res);
  }
  @Post("orders/:id/cancellations") @HttpCode(202) request(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    return cancel(req, id);
  }
  @Post("ops/refunds/:id/decision") @HttpCode(202) decision(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    return decide(req, id);
  }
  @Get("ops/refunds") async queue(@Req() req: Request) {
    const actor = await operator(req);
    return (
      await pool.query(
        `select c.id,c.order_id "orderId",case when c.state='approved' and r.state='requested' then 'approved' else coalesce(r.state,c.state) end state,o.total "amountMinor",c.reason,e.title "eventTitle",p.starts_at "startsAt"
 from cancellation c join booking_order o on o.id=c.order_id join seat_hold h on h.id=o.hold_id
 join performance p on p.id=h.performance_id join event e on e.id=p.event_id
 join cinema_layout l on p.layout_id=l.id join operator_grant g on g.venue_id=l.venue and g.user_id=$1
 left join refund_case r on r.id=c.id where c.state<>'denied' and coalesce(r.state,c.state)<>'succeeded' order by c.created_at`,
        [actor],
      )
    ).rows;
  }
  @Get("ops/assignments") async assignments(@Req() req: Request) {
    return (
      await pool.query(
        `select p.id,e.title,p.starts_at "startsAt",gg.gate,g.user_id is not null as manage
 from performance p join event e on e.id=p.event_id join cinema_layout l on l.id=p.layout_id
 left join operator_grant g on g.venue_id=l.venue and g.user_id=$1 left join gate_grant gg on gg.performance_id=p.id and gg.user_id=$1
 where (g.user_id is not null or gg.gate is not null) and p.starts_at>now()-interval '3 hours' order by p.starts_at,gg.gate`,
        [await operator(req)],
      )
    ).rows;
  }
  @Get("ops/audit") async audit(@Req() req: Request) {
    return (
      await pool.query(
        `select a.id,a.action,a.result,a.reason,a.gate,a.created_at "createdAt",p.id "performanceId"
 from venue_action a join performance p on p.id=a.performance_id join cinema_layout l on l.id=p.layout_id
 join operator_grant g on g.venue_id=l.venue and g.user_id=$1 order by a.created_at desc limit 80`,
        [await operator(req)],
      )
    ).rows;
  }
  @Post("ops/performances/:id/blocks") @HttpCode(200) block(
    @Req() req: Request,
    @Param("id") id: string,
  ) {
    return command(req, "block", async (db, actor, audit) => {
      audit.show = valid(id);
      await scope(db, actor, id);
      const { seatIds, blocked } = req.body ?? {};
      audit.reason = reason(req.body?.reason);
      if (
        !Array.isArray(seatIds) ||
        !seatIds.length ||
        seatIds.length > 100 ||
        typeof blocked !== "boolean"
      )
        throw new BadRequestException();
      const ids = seatIds.map(valid);
      const show = await lockShow(db, id);
      await expireLocked(db, id);
      const changed = await db.query(
        "update performance_seat set status=$3 where performance_id=$1 and id=any($2::uuid[]) and status=$4",
        [id, ids, blocked ? "blocked" : "available", blocked ? "available" : "blocked"],
      );
      if (changed.rowCount !== ids.length) throw new ConflictException();
      await publishChange(db, id);
      const revision = (await db.query("select revision from performance where id=$1", [show.id]))
        .rows[0].revision;
      return { result: blocked ? "blocked" : "unblocked", response: { revision } };
    });
  }
}
