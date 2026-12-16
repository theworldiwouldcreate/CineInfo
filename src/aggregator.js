const TMDB_BASE = "https://api.themoviedb.org/3";
const OMDB_BASE = "https://www.omdbapi.com";
const TVMAZE_BASE = "https://api.tvmaze.com";

function edgeCache() {
  return caches.default;
}

function kvCache(env) {
  return env?.CINEINFO_CACHE || null;
}

async function cachedJson(req, env, keyUrl, ttlSeconds, fetcher) {
  const safeTtl = Math.max(60, Number(ttlSeconds) || 3600);
  const cache = edgeCache();
  const cacheKey = new Request(keyUrl, { method: "GET" });

  // 1. Edge PoP Cache
  const edgeHit = await cache.match(cacheKey);
  if (edgeHit) {
    return edgeHit.json();
  }

  // 2. Cloudflare Workers KV Cache
  const kv = kvCache(env);
  const kvKey = `ci:${keyUrl.replace(/^https?:\/\/[^/]+/, "")}`;

  if (kv) {
    try {
      const kvHit = await kv.get(kvKey, { type: "json" });
      if (kvHit && typeof kvHit === "object") {
        const warmRes = new Response(JSON.stringify(kvHit), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": `public, max-age=${safeTtl}, s-maxage=${safeTtl}`
          }
        });
        await cache.put(cacheKey, warmRes);
        return kvHit;
      }
    } catch {
      // Ignore KV read errors and fall back to upstream
    }
  }

  // 3. Upstream fetch
  const data = await fetcher();
  const bodyStr = JSON.stringify(data);

  const res = new Response(bodyStr, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${safeTtl}, s-maxage=${safeTtl}`
    }
  });
  await cache.put(cacheKey, res.clone());

  // Write to KV (staying well under 25 MiB limit and ignoring write-quota errors)
  if (kv && bodyStr.length > 0 && bodyStr.length < 24_000_000) {
    try {
      await kv.put(kvKey, bodyStr, { expirationTtl: safeTtl });
    } catch {
      // Ignore write quota or transient KV errors
    }
  }

  return data;
}

async function safeFetchText(url, headers = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "CineInfoBot/1.0 (Cloudflare Worker)",
        ...headers
      }
    });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function safeFetchJson(url, headers = {}, timeoutMs = 6000) {
  const txt = await safeFetchText(url, headers, timeoutMs);
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

function tmdbUrl(path, apiKey, params = {}) {
  const u = new URL(`${TMDB_BASE}${path}`);
  u.searchParams.set("api_key", apiKey);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      u.searchParams.set(k, String(v));
    }
  }
  return u.toString();
}

export async function getHomeFeed(req, env) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  return cachedJson(req, env, `${origin}/__cache/home`, 21600, async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [
      trendingMovies,
      trendingTv,
      topRatedMovies,
      upcomingMovies,
      onTheAirTv,
      tvmazeSchedule,
      cinemaNews,
      tvNews
    ] = await Promise.all([
      safeFetchJson(tmdbUrl("/trending/movie/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/trending/tv/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/movie/top_rated", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/movie/upcoming", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/tv/on_the_air", tmdbKey, { page: 1 })),
      safeFetchJson(`${TVMAZE_BASE}/schedule?date=${today}`),
      fetchGoogleNewsRSS("cinema OR movie OR box office OR film studio"),
      fetchGoogleNewsRSS("TV show OR television series OR streaming season")
    ]);

    let episodes = (Array.isArray(tvmazeSchedule) ? tvmazeSchedule : []).slice(0, 24).map((ep) => ({
      id: ep.id,
      showName: ep.show?.name || "Series",
      network: ep.show?.network?.name || ep.show?.webChannel?.name || "Network/Stream",
      season: ep.season,
      number: ep.number,
      episodeName: ep.name,
      airtime: ep.airtime || "TBA",
      airdate: ep.airdate || today,
      summary: stripHtml(ep.summary || "")
    }));

    // Fallback to TMDb on-the-air shows if TVmaze schedule is empty on a given day
    if (!episodes.length && Array.isArray(onTheAirTv?.results)) {
      episodes = onTheAirTv.results.slice(0, 12).map((show) => ({
        id: show.id,
        showName: show.name || "Series",
        network: "Streaming / TV",
        season: null,
        number: null,
        episodeName: "Latest / Upcoming Episode",
        airtime: "Scheduled",
        airdate: show.first_air_date || today,
        summary: show.overview || ""
      }));
    }

    return {
      top10Movies: (trendingMovies?.results || []).slice(0, 10),
      top10Tv: (trendingTv?.results || []).slice(0, 10),
      topRatedMovies: (topRatedMovies?.results || []).slice(0, 10),
      upcomingMovies: (upcomingMovies?.results || []).slice(0, 16),
      onTheAirTv: (onTheAirTv?.results || []).slice(0, 16),
      todayEpisodes: episodes,
      news: mergeAndSortNews([...cinemaNews, ...tvNews]).slice(0, 30)
    };
  });
}

export async function searchAll(req, env, query) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  const q = (query || "").trim();
  if (!q) {
    return { movies: [], tv: [], people: [], collections: [] };
  }

  return cachedJson(
    req,
    env,
    `${origin}/__cache/search?q=${encodeURIComponent(q.toLowerCase())}`,
    3600,
    async () => {
      const [multi, cols] = await Promise.all([
        safeFetchJson(tmdbUrl("/search/multi", tmdbKey, { query: q, include_adult: false })),
        safeFetchJson(tmdbUrl("/search/collection", tmdbKey, { query: q }))
      ]);
      const results = multi?.results || [];
      return {
        movies: results.filter((r) => r.media_type === "movie").slice(0, 12),
        tv: results.filter((r) => r.media_type === "tv").slice(0, 12),
        people: results.filter((r) => r.media_type === "person").slice(0, 12),
        collections: (cols?.results || []).slice(0, 8)
      };
    }
  );
}

export async function getTitleDossier(req, env, mediaType, id) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  const omdbKey = env?.OMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  const type = mediaType === "tv" ? "tv" : "movie";
  return cachedJson(req, env, `${origin}/__cache/title/${type}/${id}`, 86400, async () => {
    const append =
      type === "movie"
        ? "credits,videos,reviews,recommendations,external_ids,release_dates"
        : "credits,videos,reviews,recommendations,external_ids,content_ratings";

    const details = await safeFetchJson(tmdbUrl(`/${type}/${id}`, tmdbKey, { append_to_response: append }));
    if (!details || details.success === false) {
      return { error: "Title not found" };
    }

    const titleName = details.title || details.name || "";
    const year = (details.release_date || details.first_air_date || "").slice(0, 4);
    const imdbId = details.external_ids?.imdb_id || null;

    const [omdb, collectionData, wikiSections, titleNews] = await Promise.all([
      imdbId && omdbKey
        ? safeFetchJson(
            `${OMDB_BASE}/?apikey=${encodeURIComponent(omdbKey)}&i=${encodeURIComponent(imdbId)}&plot=full`
          )
        : null,
      type === "movie" && details.belongs_to_collection?.id
        ? safeFetchJson(tmdbUrl(`/collection/${details.belongs_to_collection.id}`, tmdbKey))
        : null,
      fetchWikipediaDossier(titleName, year, type),
      fetchGoogleNewsRSS(
        `"${titleName}" ${year} (${type === "tv" ? "TV OR series OR episode" : "movie OR film"})`
      )
    ]);

    const externalRatings = await fetchExternalRatings({
      imdbId,
      title: titleName,
      year,
      tmdbScore: details.vote_average,
      tmdbVotes: details.vote_count,
      omdb
    });

    const videos = (details.videos?.results || [])
      .filter((v) => v.site === "YouTube")
      .slice(0, 8);

    return {
      mediaType: type,
      details,
      imdbId,
      ratings: externalRatings,
      videos,
      collection: collectionData,
      wiki: wikiSections,
      news: titleNews.slice(0, 15)
    };
  });
}

export async function getSeasonDetails(req, env, tvId, seasonNumber) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  return cachedJson(req, env, `${origin}/__cache/tv/${tvId}/s/${seasonNumber}`, 86400, async () => {
    const [show, season] = await Promise.all([
      safeFetchJson(tmdbUrl(`/tv/${tvId}`, tmdbKey)),
      safeFetchJson(tmdbUrl(`/tv/${tvId}/season/${seasonNumber}`, tmdbKey))
    ]);
    return { show, season };
  });
}

export async function getEpisodeDossier(req, env, tvId, seasonNumber, episodeNumber) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  return cachedJson(
    req,
    env,
    `${origin}/__cache/tv/${tvId}/s/${seasonNumber}/e/${episodeNumber}`,
    86400,
    async () => {
      const [show, episode] = await Promise.all([
        safeFetchJson(tmdbUrl(`/tv/${tvId}`, tmdbKey)),
        safeFetchJson(
          tmdbUrl(`/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`, tmdbKey, {
            append_to_response: "credits,videos,external_ids"
          })
        )
      ]);
      const showName = show?.name || "";
      const epName = episode?.name || `Episode ${episodeNumber}`;
      const [wiki, news] = await Promise.all([
        fetchWikipediaDossier(`${showName} ${epName}`, "", "tv"),
        fetchGoogleNewsRSS(`"${showName}" "${epName}" OR "Season ${seasonNumber} Episode ${episodeNumber}"`)
      ]);
      return { show, episode, wiki, news: news.slice(0, 10) };
    }
  );
}

export async function getAwardsHub(req, env, circuit) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  const valid = ["oscars", "baftas", "golden-globes", "emmys", "grammys", "cannes"];
  const key = valid.includes(circuit) ? circuit : "oscars";

  const labels = {
    oscars: { name: "Academy Awards (Oscars)", query: "Oscars OR Academy Awards nominations winners" },
    baftas: { name: "BAFTA Film & TV Awards", query: "BAFTA awards film television winners" },
    "golden-globes": {
      name: "Golden Globe Awards",
      query: "Golden Globes winners nominees cinema TV"
    },
    emmys: { name: "Primetime Emmy Awards", query: "Emmy awards television series winners nominees" },
    grammys: {
      name: "Grammy Awards (Score & Soundtrack)",
      query: "Grammy awards soundtrack film score music"
    },
    cannes: {
      name: "Cannes Film Festival",
      query: "Cannes Film Festival Palme d'Or lineup winners"
    }
  };

  return cachedJson(req, env, `${origin}/__cache/awards/${key}`, 21600, async () => {
    const [news, topMovies, topTv] = await Promise.all([
      fetchGoogleNewsRSS(labels[key].query),
      safeFetchJson(tmdbUrl("/movie/top_rated", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/tv/top_rated", tmdbKey, { page: 1 }))
    ]);

    return {
      circuit: key,
      title: labels[key].name,
      news: news.slice(0, 20),
      featuredMovies: (topMovies?.results || []).slice(0, 10),
      featuredTv: (topTv?.results || []).slice(0, 10)
    };
  });
}

export async function getPersonDossier(req, env, personId) {
  const origin = new URL(req.url).origin;
  const tmdbKey = env?.TMDB_API_KEY;
  if (!tmdbKey) {
    throw new Error("Missing TMDB_API_KEY secret in Cloudflare Worker.");
  }

  return cachedJson(req, env, `${origin}/__cache/person/${personId}`, 86400, async () => {
    const person = await safeFetchJson(
      tmdbUrl(`/person/${personId}`, tmdbKey, { append_to_response: "combined_credits,external_ids" })
    );
    const name = person?.name || "";
    const [wiki, news] = await Promise.all([
      fetchWikipediaDossier(name, "", "person"),
      fetchGoogleNewsRSS(`"${name}" (movie OR film OR TV OR cast OR director)`)
    ]);
    return { person, wiki, news: news.slice(0, 12) };
  });
}

async function fetchExternalRatings({ imdbId, title, year, tmdbScore, tmdbVotes, omdb }) {
  const sources = [];

  if (typeof tmdbScore === "number" && tmdbScore > 0) {
    sources.push({
      source: "TMDb",
      score: `${tmdbScore.toFixed(1)} / 10`,
      extra: tmdbVotes ? `${tmdbVotes.toLocaleString()} votes` : ""
    });
  }

  if (omdb && omdb.Response !== "False") {
    if (omdb.imdbRating && omdb.imdbRating !== "N/A") {
      sources.push({
        source: "IMDb",
        score: `${omdb.imdbRating} / 10`,
        extra: omdb.imdbVotes && omdb.imdbVotes !== "N/A" ? `${omdb.imdbVotes} votes` : ""
      });
    }
    if (omdb.Metascore && omdb.Metascore !== "N/A") {
      sources.push({
        source: "Metacritic",
        score: `${omdb.Metascore} / 100`,
        extra: "Critic Metascore"
      });
    }
    if (Array.isArray(omdb.Ratings)) {
      for (const r of omdb.Ratings) {
        if (r.Source === "Rotten Tomatoes") {
          sources.push({
            source: "Rotten Tomatoes (Critics)",
            score: r.Value,
            extra: "Tomatometer"
          });
        }
      }
    }
  }

  if (imdbId) {
    const lbHtml = await safeFetchText(
      `https://letterboxd.com/imdb/${encodeURIComponent(imdbId)}/`,
      {},
      4500
    );
    if (lbHtml) {
      const m =
        lbHtml.match(/name="twitter:data2"[^>]*content="([^"]+)"/i) ||
        lbHtml.match(/Weighted average of ([\d.]+) out of 5/i);
      if (m && m[1]) {
        const val = m[1].includes("out of") ? `${m[1].split(" ")[0]} / 5` : m[1];
        sources.push({
          source: "Letterboxd",
          score: val,
          extra: "Community rating"
        });
      }
    }
  }

  if (title) {
    const slug = `${title} ${year}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const rtHtml = await safeFetchText(
      `https://www.rottentomatoes.com/m/${encodeURIComponent(slug)}`,
      {},
      4500
    );
    if (rtHtml) {
      const audMatch = rtHtml.match(/"audienceScore":\s*\{"score":"?(\d+)"?/i);
      if (audMatch && audMatch[1]) {
        sources.push({
          source: "Rotten Tomatoes (Audience)",
          score: `${audMatch[1]}%`,
          extra: "Audience score"
        });
      }
    }
  }

  return {
    sources,
    awardsSummary: omdb?.Awards && omdb.Awards !== "N/A" ? omdb.Awards : "",
    boxOffice: omdb?.BoxOffice && omdb.BoxOffice !== "N/A" ? omdb.BoxOffice : ""
  };
}

async function fetchWikipediaDossier(title, year, kind) {
  if (!title) {
    return { summary: "", production: "", reception: "", controversies: "", url: "" };
  }
  const suffix = kind === "movie" ? ` (${year} film)` : kind === "tv" ? " (TV series)" : "";
  const candidates = suffix ? [`${title}${suffix}`, title] : [title];

  for (const candidate of candidates) {
    const apiUrl = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
      candidate
    )}&prop=text|sections&format=json&origin=*`;
    const data = await safeFetchJson(apiUrl, {}, 5000);
    const html = data?.parse?.text?.["*"];
    if (html) {
      const cleanText = stripHtml(html);
      const lower = cleanText.toLowerCase();
      return {
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(candidate.replace(/ /g, "_"))}`,
        summary: cleanText.slice(0, 1200),
        production: extractTopicWindow(cleanText, lower, [
          "production",
          "filming",
          "development",
          "casting"
        ]),
        controversies: extractTopicWindow(cleanText, lower, [
          "controversy",
          "controversies",
          "scandal",
          "criticism",
          "backlash"
        ]),
        reception: extractTopicWindow(cleanText, lower, [
          "reception",
          "critical response",
          "box office",
          "accolades"
        ])
      };
    }
  }
  return { summary: "", production: "", reception: "", controversies: "", url: "" };
}

function extractTopicWindow(fullText, lowerText, keywords) {
  for (const kw of keywords) {
    const idx = lowerText.indexOf(kw);
    if (idx !== -1) {
      const start = Math.max(0, idx - 80);
      return fullText.slice(start, start + 950).trim();
    }
  }
  return "";
}

async function fetchGoogleNewsRSS(query) {
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    query
  )}&hl=en-US&gl=US&ceid=US:en`;
  const xml = await safeFetchText(rssUrl, {}, 5000);
  if (!xml) return [];
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 20) {
    const block = match[1];
    const title = decodeEntities(extractTag(block, "title"));
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const source = decodeEntities(extractTag(block, "source"));
    if (title && link) {
      items.push({ title, link, pubDate, source: source || "Entertainment Wire" });
    }
  }
  return items;
}

function mergeAndSortNews(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item.title.toLowerCase().slice(0, 60);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out.sort((a, b) => Date.parse(b.pubDate || 0) - Date.parse(a.pubDate || 0));
}

function extractTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
}

function stripHtml(html) {
  return decodeEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\[\d+\]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function decodeEntities(str) {
  return (str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
