import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface ChapterStat {
  slug: string;
  volume: string;
  mots: number;
  minutes: number;
}

const VITESSE_MOTS_PAR_MIN = 220;

export function compterMotsMdx(raw: string): number {
  const sansFrontmatter = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const sansImports = sansFrontmatter.replace(/^(import|export)\s.+$/gm, "");
  const sansBalises = sansImports.replace(/<[^>]+>/g, " ").replace(/[#|>*_`]/g, " ");
  return sansBalises.split(/\s+/).filter(Boolean).length;
}

export function calculerStatsChapitre(slug: string, volume: string): ChapterStat {
  const filePath = join(process.cwd(), "src", "content", "livre", `${slug}.mdx`);
  try {
    const raw = readFileSync(filePath, "utf-8");
    const mots = compterMotsMdx(raw);
    return {
      slug,
      volume,
      mots,
      minutes: Math.max(1, Math.round(mots / VITESSE_MOTS_PAR_MIN)),
    };
  } catch {
    return { slug, volume, mots: 0, minutes: 1 };
  }
}
