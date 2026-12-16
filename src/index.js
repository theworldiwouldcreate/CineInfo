import {
  getAwardsHub,
  getEpisodeDossier,
  getHomeFeed,
  getPersonDossier,
  getSeasonDetails,
  getTitleDossier,
  searchAll
} from "./aggregator.js";
import { renderAppHtml } from "./ui.js";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    try {
      if (path === "/" || path === "/index.html") {
        return new Response(renderAppHtml(), {
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      }

      if (path === "/api/home") {
        return jsonResponse(await getHomeFeed(req, env));
      }

      if (path === "/api/search") {
        return jsonResponse(await searchAll(req, env, url.searchParams.get("q") || ""));
      }

      const titleMatch = path.match(/^\/api\/title\/(movie|tv)\/(\d+)$/);
      if (titleMatch) {
        return jsonResponse(await getTitleDossier(req, env, titleMatch[1], titleMatch[2]));
      }

      const seasonMatch = path.match(/^\/api\/tv\/(\d+)\/season\/(\d+)$/);
      if (seasonMatch) {
        return jsonResponse(await getSeasonDetails(req, env, seasonMatch[1], seasonMatch[2]));
      }

      const episodeMatch = path.match(/^\/api\/tv\/(\d+)\/season\/(\d+)\/episode\/(\d+)$/);
      if (episodeMatch) {
        return jsonResponse(
          await getEpisodeDossier(req, env, episodeMatch[1], episodeMatch[2], episodeMatch[3])
        );
      }

      const awardsMatch = path.match(/^\/api\/awards\/([a-z-]+)$/);
      if (awardsMatch) {
        const year = url.searchParams.get("year") || "2026";
        return jsonResponse(await getAwardsHub(req, env, awardsMatch[1], year));
      }

      const personMatch = path.match(/^\/api\/person\/(\d+)$/);
      if (personMatch) {
        return jsonResponse(await getPersonDossier(req, env, personMatch[1]));
      }

      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      return jsonResponse({ error: err?.message || "Internal error" }, 500);
    }
  }
};
