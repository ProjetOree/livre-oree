import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { construireIndexReperes } from "../lib/reperes-loader";

export const GET: APIRoute = async () => {
  const entries = (await getCollection("livre")).sort(
    (a, b) => a.data.ordreGlobal - b.data.ordreGlobal,
  );
  const index = construireIndexReperes(
    entries.map((e) => ({ slug: e.id, titre: e.data.titre, volume: e.data.volume })),
  );
  return new Response(JSON.stringify(index), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
