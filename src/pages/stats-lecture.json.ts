import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { chargerVolumes } from "../lib/data-loader";
import { calculerStatsChapitre } from "../lib/reading-stats";

export const GET: APIRoute = async () => {
  const volumes = chargerVolumes();
  const entries = (await getCollection("livre")).sort(
    (a, b) => a.data.ordreGlobal - b.data.ordreGlobal,
  );

  const chapitres = entries.map((e) => {
    const st = calculerStatsChapitre(e.id, e.data.volume);
    return {
      slug: e.id,
      volume: e.data.volume,
      numero: e.data.numero,
      titre: e.data.titre,
      mots: st.mots,
      minutes: st.minutes,
    };
  });

  const parVolume = volumes.map((v) => {
    const liste = chapitres.filter((c) => c.volume === v.id);
    return {
      id: v.id,
      titre: v.titre,
      chapitres: liste.length,
      mots: liste.reduce((a, c) => a + c.mots, 0),
      minutes: liste.reduce((a, c) => a + c.minutes, 0),
    };
  });

  const payload = {
    vitesseMotsParMin: 220,
    totalChapitres: chapitres.length,
    totalMots: chapitres.reduce((a, c) => a + c.mots, 0),
    totalMinutes: chapitres.reduce((a, c) => a + c.minutes, 0),
    volumes: parVolume,
    chapitres,
  };

  return new Response(JSON.stringify(payload), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
