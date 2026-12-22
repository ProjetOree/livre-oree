/**
 * Plugin Rehype minimal attribuant un identifiant déterministe (`data-b`) à chaque
 * bloc éditorial (p, h2, h3, blockquote, table) afin d'ancrer la reprise exacte
 * de lecture et la pile de retour au paragraphe près, indépendamment de la taille
 * de texte ou de l'orientation de l'écran.
 */
const BLOCK_TAGS = new Set(["p", "h2", "h3", "blockquote", "table"]);

export default function rehypeBlockIds() {
  return (tree) => {
    const counts = new Map();

    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.type === "element" && BLOCK_TAGS.has(node.tagName)) {
        node.properties = node.properties || {};
        if (!node.properties["data-b"]) {
          const tag = node.tagName;
          const next = (counts.get(tag) || 0) + 1;
          counts.set(tag, next);
          node.properties["data-b"] = `${tag}-${next}`;
        }
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) visit(child);
      }
    };

    visit(tree);
  };
}
