import "@tanstack/react-start/server-only";

export type DataProvider = "sqlite" | "supabase";

export function getDataProvider(): DataProvider {
  const provider = process.env.DATA_PROVIDER ?? "sqlite";

  if (provider === "sqlite" || provider === "supabase") {
    return provider;
  }

  throw new Error(`Unsupported DATA_PROVIDER "${provider}". Expected "sqlite" or "supabase".`);
}
