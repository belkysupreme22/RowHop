type Environment = Record<string, string | undefined>;
export function socialProviders(origin: string, env: Environment) {
  function credentials(prefix: "GOOGLE" | "APPLE") {
    const clientId = env[`${prefix}_CLIENT_ID`]?.trim();
    const clientSecret = env[`${prefix}_CLIENT_SECRET`]?.trim();
    if (!clientId && !clientSecret) return;
    if (!clientId || !clientSecret) throw Error(`Incomplete ${prefix} sign-in credentials`);
    return { clientId, clientSecret };
  }
  const google = credentials("GOOGLE");
  const apple = credentials("APPLE");
  if (apple && new URL(origin).protocol !== "https:") throw Error("Apple requires an HTTPS origin");
  return { ...(google && { google }), ...(apple && { apple }) };
}
