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
import { arenaBlocks, options, stadiumLayout, uuid } from "@rowhop/domain";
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
const cinemaSection = "10000000-0000-4000-8000-000000000032";
@Controller("api/v1")
export class Booking {
  @Get("events/:id/performances")
  async list(@Param("id") id: string, @Query("day") day?: string) {
    if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new BadRequestException();
    return (
      await pool.query(
        `select p.id,p.event_id as "eventId",l.venue as "venueId",case when p.layout_id=$3 then 'Addis Arena' else 'Screen One' end as "venueName",
p.layout_id as "layoutId",p.starts_at as "startsAt",p.sales_close as "salesClose",min(s.price) as "fromMinor",p.status
from performance p join cinema_layout l on p.layout_id=l.id join performance_seat s on s.performance_id=p.id
where event_id=$1 and p.status='open' and sales_close>now() and ($2::text is null or to_char(starts_at at time zone 'Africa/Addis_Ababa','YYYY-MM-DD')=$2)
group by p.id,l.venue order by starts_at`,
        [valid(id), day ?? null, stadiumLayout],
      )
    ).rows;
  }
  @Get("performances/:id/inventory")
  async inventory(
    @Param("id") id: string,
    @Query("sectionId") section?: string,
  ): Promise<Model["Snapshot"]> {
    // A single statement binds the section counts, seat list and SSE cursor to one revision.
    const row = (
      await pool.query(
        `
select p.layout_id,l.manifest,p.revision,now() as time,
(select json_agg(summary order by summary.id) from (
 select section_id id,count(*) filter(where status='available')::int available,min(price) "fromMinor"
 from performance_seat where performance_id=p.id group by section_id
) summary) sections,
(select json_agg(json_build_object('label',s.label,'id',s.id,'priceMinor',s.price,'status',s.status,'sectionId',s.section_id) order by s.id)
 from performance_seat s where s.performance_id=p.id and s.section_id=coalesce($2::uuid,case when p.layout_id<>$3 then $4::uuid end)) seats
from performance p join cinema_layout l on p.layout_id=l.id
where p.id=$1 and p.status='open' and p.sales_close>now()`,
        [valid(id), section ? valid(section) : null, stadiumLayout, cinemaSection],
      )
    ).rows[0];
    if (!row?.sections || (section && !row.seats)) throw new NotFoundException();
    const sections = row.sections.map((summary: Model["Section"]) => {
      const block = arenaBlocks.find((b) => b.id === summary.id);
      return { ...summary, label: block ? String(block.block) : "Screen One" };
    });
    return {
      performanceId: id,
      layoutId: row.layout_id,
      manifestUrl: new URL(row.manifest, origin).href,
      revision: row.revision,
      serverTime: row.time,
      seats: row.seats ?? [],
      sections,
    };
  }
  @Get("performances/:id/recommendations")
  async suggestions(@Param("id") id: string, @Query() q: Record<string, string>) {
    if (!/^[1-6]$/.test(q.partySize)) throw new BadRequestException();
    const section = q.sectionId ? valid(q.sectionId) : cinemaSection;
    const { rows } = await pool.query<Model["Seat"]>(
      `select s.id,s.label,s.price as "priceMinor",s.status
    from performance_seat s join performance p on s.performance_id=p.id
    where p.id=$1 and s.section_id=$2 and p.sales_close>now() and p.status='open' order by s.id`,
      [valid(id), section],
    );
    if (!rows.length) throw new NotFoundException();
    return q.accessible === "true" ? [] : options(rows, Number(q.partySize));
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
