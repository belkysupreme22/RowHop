import createClient from "openapi-fetch";
import type { components, paths } from "./schema";
export type Model = components["schemas"];
export const client = (baseUrl = "/api/v1") => createClient<paths>({ baseUrl });
