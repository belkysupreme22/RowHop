import { client } from "@rowhop/contracts";
import { Details } from "../../../features/catalog";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: { id: string } }) {
  const { id } = await params;
  const api = client(process.env.INTERNAL_API ?? "http://127.0.0.1:4100/api/v1");
  const result = await api
    .GET("/events/{eventId}", {
      params: { path: { eventId: id } },
      signal: AbortSignal.timeout(3000),
    })
    .catch(() => null);
  return (
    <Details key={id} event={result?.data ?? null} missing={result?.response.status === 404} />
  );
}
