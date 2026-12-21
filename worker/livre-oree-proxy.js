const TARGET_ORIGIN = "https://livre-oree.pages.dev";

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Normalise /livre -> /livre/ pour la cohérence des chemins et du base path Astro.
    if (url.pathname === "/livre") {
      url.pathname = "/livre/";
      return Response.redirect(url.toString(), 301);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const upstreamUrl = new URL(url.pathname + url.search, TARGET_ORIGIN);
    const forwardHeaders = new Headers();
    for (const h of ["accept", "accept-language", "if-none-match", "if-modified-since"]) {
      const v = request.headers.get(h);
      if (v) forwardHeaders.set(h, v);
    }

    const upstream = await fetch(upstreamUrl.toString(), {
      method: request.method,
      headers: forwardHeaders,
      redirect: "manual",
    });

    const respHeaders = new Headers(upstream.headers);
    const location = respHeaders.get("location");
    if (location && location.startsWith(TARGET_ORIGIN)) {
      respHeaders.set("location", location.replace(TARGET_ORIGIN, url.origin));
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders,
    });
  },
};
