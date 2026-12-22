import type { APIRoute } from "astro";
import { execSync } from "node:child_process";

interface ComparaisonChapitre {
  slug: string;
  statut: "ajoute" | "modifie" | "retire";
  ajouts: number;
  retraits: number;
}

interface ComparaisonEditions {
  de: string;
  vers: string;
  chapitres: ComparaisonChapitre[];
}

function listerTagsEdition(): string[] {
  try {
    const out = execSync('git tag -l "livre-v*" --sort=version:refname', {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function calculerDiff(tagA: string, tagB: string): ComparaisonChapitre[] {
  try {
    const out = execSync(`git diff --numstat ${tagA} ${tagB} -- src/content/livre`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const outStatus = execSync(`git diff --name-status ${tagA} ${tagB} -- src/content/livre`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const statusMap = new Map<string, "ajoute" | "modifie" | "retire">();
    for (const line of outStatus.split(/\r?\n/).filter(Boolean)) {
      const [code, file] = line.split("\t");
      if (!file) continue;
      if (code.startsWith("A")) statusMap.set(file, "ajoute");
      else if (code.startsWith("D")) statusMap.set(file, "retire");
      else statusMap.set(file, "modifie");
    }
    const items: ComparaisonChapitre[] = [];
    for (const line of out.split(/\r?\n/).filter(Boolean)) {
      const [a, r, file] = line.split("\t");
      if (!file || !file.endsWith(".mdx")) continue;
      const slug = file.replace(/^src\/content\/livre\//, "").replace(/\.mdx$/, "");
      items.push({
        slug,
        statut: statusMap.get(file) ?? "modifie",
        ajouts: Number(a) || 0,
        retraits: Number(r) || 0,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export const GET: APIRoute = async () => {
  const tags = listerTagsEdition();
  const comparaisons: ComparaisonEditions[] = [];
  for (let i = 0; i + 1 < tags.length; i++) {
    comparaisons.push({
      de: tags[i].replace(/^livre-/, ""),
      vers: tags[i + 1].replace(/^livre-/, ""),
      chapitres: calculerDiff(tags[i], tags[i + 1]),
    });
  }
  const payload = {
    editionsDisponibles: tags.map((t) => t.replace(/^livre-/, "")),
    comparaisons,
  };
  return new Response(JSON.stringify(payload), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
