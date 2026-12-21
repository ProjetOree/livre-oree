import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Schéma typé (Zod 4 via Astro 7) de la collection éditoriale multi-volumes d’Orée (v0.23).
 * Le document interne Correspondance.md ne doit JAMAIS entrer dans ce dépôt ni dans cette collection.
 */
const livre = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/livre" }),
  schema: z.object({
    volume: z.enum([
      "manifeste",
      "livre-fondateur",
      "fonctionnement",
      "cahier-de-recherche",
    ]),
    ordreGlobal: z.number().int().positive(),
    numero: z.number().int().positive(),
    titre: z.string(),
    sousTitre: z.string(),
    resume: z.string(),
    tempsLectureMin: z.number().int().positive(),
    profils: z.array(z.enum(["artisan", "communaute", "scic", "technique"])),
    motsCles: z.array(z.string()).default([]),
    edition: z.string().default("v0.23"),
    dateMiseAJour: z.string(),
    statut: z
      .enum(["discussion", "prototype", "relecture", "publie"])
      .default("discussion"),
    scrolly: z.boolean().default(false),
  }),
});

export const collections = { livre };
