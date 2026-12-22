import type { APIRoute } from "astro";
import { SITE_CONFIG } from "../../config/site";
import { chargerVersions } from "../../lib/versions";

export const GET: APIRoute = () => {
  const { livre } = chargerVersions();
  const editionSlug = livre.edition.replace(/[^a-zA-Z0-9]/g, "");
  const epubUrl = `${SITE_CONFIG.siteUrl}/downloads/oree-livre-${editionSlug}.epub`;
  const selfUrl = `${SITE_CONFIG.siteUrl}/opds/v2.json`;

  const feed = {
    metadata: {
      title: "Orée : Catalogue des éditions numériques",
      identifier: "urn:oree:opds:v2",
      modified: `${livre.dateEdition}T12:00:00Z`,
    },
    links: [
      { rel: "self", href: selfUrl, type: "application/opds+json" },
      { rel: "start", href: selfUrl, type: "application/opds+json" },
    ],
    publications: [
      {
        metadata: {
          "@type": "http://schema.org/Book",
          title: `Orée : Vivre de ce que l’on aime faire (${livre.edition})`,
          identifier: `urn:oree:edition:${livre.edition}`,
          language: "fr",
          modified: `${livre.dateEdition}T12:00:00Z`,
          author: { name: "Projet Orée" },
          description:
            "Les quatre volumes d’Orée : Manifeste, Le livre fondateur, Livre du fonctionnement et Cahier de recherche.",
        },
        links: [
          {
            rel: "http://opds-spec.org/acquisition",
            href: epubUrl,
            type: "application/epub+zip",
            title: `EPUB ${livre.edition}`,
          },
          {
            rel: "alternate",
            href: `${SITE_CONFIG.siteUrl}/liseuse/`,
            type: "text/html",
            title: "Page liseuses",
          },
        ],
        images: [
          {
            href: `${SITE_CONFIG.siteUrl}/icon-512.png`,
            type: "image/png",
            width: 512,
            height: 512,
          },
        ],
      },
    ],
  };

  return new Response(JSON.stringify(feed, null, 2), {
    headers: { "Content-Type": "application/opds+json; charset=utf-8" },
  });
};
