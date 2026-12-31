import { BadRequestException, Controller, Get, Param, Req, Res } from "@nestjs/common";
import { pool } from "@rowhop/db";
import { streamCursor, uuid } from "@rowhop/domain";
import type { Request, Response } from "express";
@Controller("api/v1/performances")
export class Streams {
  @Get(":id/stream")
  async inventory(@Param("id") id: string, @Req() req: Request, @Res() res: Response) {
    let cursor = streamCursor(req.get("last-event-id"), String(req.query.after ?? "0"));
    if (!uuid.test(id) || cursor === null) throw new BadRequestException();
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const heartbeat = setInterval(() => res.write(": live\n\n"), 15000);
    let timer: NodeJS.Timeout;
    res.on("close", () => {
      clearTimeout(timer);
      clearInterval(heartbeat);
    });
    const poll = async () => {
      try {
        const { rows } = await pool.query(
          `select revision,payload,created_at from outbox_event where topic='inventory' and resource_id=$1 and revision>$2 order by revision limit 100`,
          [id, cursor],
        );
        for (const row of rows) {
          const data = {
            ...row.payload,
            stream: "inventory",
            resourceId: id,
            revision: row.revision,
            occurredAt: row.created_at,
          };
          if (row.revision !== Number(cursor) + 1) data.kind = "reset";
          if (
            !res.write(`id: ${row.revision}\nevent: inventory\ndata: ${JSON.stringify(data)}\n\n`)
          )
            return res.end();
          cursor = row.revision;
        }
        if (!res.destroyed) timer = setTimeout(poll, 1500);
      } catch {
        res.end();
      }
    };
    await poll();
  }
}
