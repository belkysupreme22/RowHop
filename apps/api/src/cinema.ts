import {
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { pool } from "@rowhop/db";
import { options, uuid } from "@rowhop/domain";
import type { Request } from "express";
import { origin } from "./auth";
import { activeHolds, getHold, quote, release, reserve } from "./holds";
import { user } from "./routes";

function valid(id: string) {
  if (typeof id !== "string" || !uuid.test(id)) throw new BadRequestException();
  return id.toLowerCase();
}
async function actor(req: Request) {
  if (req.get("origin") !== origin) throw new ForbiddenException();
  return [(await user(req)).id, valid(req.get("idempotency-key") ?? "")] as const;
}
const sectionId = "10000000-0000-4000-8000-000000000032";
@Controller("api/v1")
export class Cinema {
  @Get("events/:id/performances")
  async list(@Param("id") id: string, @Query("day") day?: string) {
    if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BadRequestException();
    return (
      await pool.query(
        `select p.id,p.event_id as "eventId",l.venue as "venueId",'Screen One' as "venueName",
p.layout_id as "layoutId",p.starts_at as "startsAt",p.sales_close as "salesClose",min(s.price) as "fromMinor",p.status
from performance p join cinema_layout l on p.layout_id=l.id join performance_seat s on s.performance_id=p.id
where event_id=$1 and p.status='open' and sales_close>now() and ($2::text is null or to_char(starts_at at time zone 'Africa/Addis_Ababa','YYYY-MM-DD')=$2)
group by p.id,l.venue order by starts_at`,
        [valid(id), day ?? null],
      )
    ).rows;
  }
  @Get("performances/:id/inventory")
  async inventory(
    @Param("id") id: string,
    @Query("sectionId") section?: string,
  ): Promise<Model["Snapshot"]> {
    if (section && section !== sectionId) throw new NotFoundException();
    const row = (
      await pool.query(
        `select p.layout_id,l.manifest,p.revision,now() as time,
json_agg(json_build_object('label',s.label,'id',s.id,'priceMinor',s.price,'status',s.status,'sectionId',$2::uuid) order by s.id) seats
from performance p join cinema_layout l on p.layout_id=l.id join performance_seat s on s.performance_id=p.id
where p.id=$1 and p.status='open' and p.sales_close>now() group by p.id,l.manifest`,
        [valid(id), sectionId],
      )
    ).rows[0];
    if (!row) throw new NotFoundException();
    const seats: Model["Seat"][] = row.seats;
    return {
      performanceId: id,
      layoutId: row.layout_id,
      manifestUrl: new URL(row.manifest, origin).href,
      revision: row.revision,
      serverTime: row.time,
      seats,
      sections: [
        {
          id: sectionId,
          label: "Screen One",
          available: seats.filter((s) => s.status === "available").length,
          fromMinor: Math.min(...seats.map((s) => s.priceMinor)),
        },
      ],
    };
  }
  @Get("performances/:id/recommendations")
  async suggestions(@Param("id") id: string, @Query() q: Record<string, string>) {
    if (!/^[1-6]$/.test(q.partySize)) throw new BadRequestException();
    const { seats } = await this.inventory(id, q.sectionId);
    return q.accessible === "true" ? [] : options(seats, Number(q.partySize));
  }
  @Post("quotes") async price(@Req() req: Request) {
    return quote(...(await actor(req)), req.body);
  }
  @Post("holds") async hold(@Req() req: Request) {
    return reserve(...(await actor(req)), valid(req.body?.quoteId));
  }
  @Get("holds/:id") async read(@Req() req: Request, @Param("id") id: string) {
    return getHold((await user(req)).id, valid(id));
  }
  @Get("me/holds") async mine(@Req() req: Request) {
    return activeHolds((await user(req)).id);
  }
  @Delete("holds/:id") @HttpCode(204) async free(@Req() req: Request, @Param("id") id: string) {
    return release(...(await actor(req)), valid(id));
  }
}
