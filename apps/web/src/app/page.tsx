import { client } from "@rowhop/contracts";
import { Browser } from "../features/catalog";
export const dynamic = "force-dynamic";
export default async function Page() {
  const api = client(process.env.INTERNAL_API ?? "http://127.0.0.1:4100/api/v1");
  const result = await api.GET("/events", { signal: AbortSignal.timeout(3000) }).catch(() => null);
  return <Browser initial={result?.data?.items ?? null} />;
}
