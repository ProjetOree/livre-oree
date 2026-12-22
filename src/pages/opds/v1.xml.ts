import type { APIRoute } from "astro";
import { SITE_CONFIG } from "../../config/site";
import { chargerVersions } from "../../lib/versions";

export const GET: APIRoute = () => {
  const { livre } = chargerVersions();
  const editionSlug = livre.edition.replace(/[^a-zA-Z0-9]/g, "");
  const epubUrl = `${SITE_CONFIG.siteUrl}/downloads/oree-livre-${editionSlug}.epub`;
  const selfUrl = `${SITE_CONFIG.siteUrl}/opds/v1.xml`;
  const updated = `${livre.dateEdition}T12:00:00Z`;

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/">
  <id>urn:oree:opds:v1</id>
  <title>Orée : Catalogue des éditions numériques</title>
  <updated>${updated}</updated>
  <author>
    <name>Projet Orée</name>
    <uri>${SITE_CONFIG.siteUrl}/</uri>
  </author>
  <link rel="self" href="${selfUrl}" type="application/atom+xml;profile=opds-catalog;kind=acquisition" />
  <link rel="start" href="${selfUrl}" type="application/atom+xml;profile=opds-catalog;kind=acquisition" />
  <entry>
    <id>urn:oree:edition:${livre.edition}</id>
    <title>Orée : Vivre de ce que l’on aime faire (${livre.edition})</title>
    <updated>${updated}</updated>
    <author>
      <name>Projet Orée</name>
    </author>
    <dc:language>fr</dc:language>
    <summary type="text">Les quatre volumes d’Orée : Manifeste, Le livre fondateur, Livre du fonctionnement et Cahier de recherche. Proposition ouverte à discussion.</summary>
    <link rel="http://opds-spec.org/acquisition" href="${epubUrl}" type="application/epub+zip" />
    <link rel="alternate" href="${SITE_CONFIG.siteUrl}/imprimer/" type="text/html" />
  </entry>
</feed>
`;

  return new Response(xml, {
    headers: { "Content-Type": "application/atom+xml;profile=opds-catalog;kind=acquisition; charset=utf-8" },
  });
};
