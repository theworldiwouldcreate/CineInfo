const TMDB_BASE = "https://api.themoviedb.org/3";
const OMDB_BASE = "https://www.omdbapi.com";
const TVMAZE_BASE = "https://api.tvmaze.com";
const DEFAULT_TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const DEFAULT_OMDB_KEY = "714d4451";

function getTmdbKey(env) {
  return (env?.TMDB_API_KEY || env?.TMDB_KEY || DEFAULT_TMDB_KEY).trim();
}

function getOmdbKey(env) {
  return (env?.OMDB_API_KEY || env?.OMDB_KEY || DEFAULT_OMDB_KEY).trim();
}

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

  const edgeHit = await cache.match(cacheKey);
  if (edgeHit) {
    return edgeHit.json();
  }

  const kv = kvCache(env);
  const kvKey = `ci:v3:${keyUrl.replace(/^https?:\/\/[^/]+/, "")}`;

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
      // Ignore KV read errors
    }
  }

  const data = await fetcher();
  const bodyStr = JSON.stringify(data);

  const res = new Response(bodyStr, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${safeTtl}, s-maxage=${safeTtl}`
    }
  });
  await cache.put(cacheKey, res.clone());

  if (kv && bodyStr.length > 0 && bodyStr.length < 24_000_000) {
    try {
      await kv.put(kvKey, bodyStr, { expirationTtl: safeTtl });
    } catch {
      // Ignore KV write limits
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
        "User-Agent": "CineInfoBot/3.0 (Cloudflare Worker)",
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
  u.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      u.searchParams.set(k, String(v));
    }
  }
  return u.toString();
}

function formatMoney(num) {
  if (!num || num <= 0) return "";
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  return `$${num.toLocaleString()}`;
}

export async function getHomeFeed(req, env) {
  const origin = new URL(req.url).origin;
  const tmdbKey = getTmdbKey(env);
  const omdbKey = getOmdbKey(env);

  return cachedJson(req, env, `${origin}/__cache/home`, 21600, async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [
      trendingMovies,
      trendingTv,
      nowPlaying,
      topRated,
      upcomingMovies,
      onTheAirTv,
      tvmazeSchedule,
      cinemaNews,
      tvNews
    ] = await Promise.all([
      safeFetchJson(tmdbUrl("/trending/movie/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/trending/tv/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/movie/now_playing", tmdbKey, { region: "US", page: 1 })),
      safeFetchJson(tmdbUrl("/movie/top_rated", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/movie/upcoming", tmdbKey, { region: "US", page: 1 })),
      safeFetchJson(tmdbUrl("/tv/on_the_air", tmdbKey, { page: 1 })),
      safeFetchJson(`${TVMAZE_BASE}/schedule?country=US&date=${today}`),
      fetchGoogleNewsRSS("box office OR cinema OR Hollywood film release"),
      fetchGoogleNewsRSS("TV series OR streaming show renewal premiere")
    ]);

    // Enrich Top 10 Box Office from Now Playing + Trending with real revenue numbers
    const boxOfficeCandidates = (nowPlaying?.results || []).slice(0, 10);
    const boxOfficeEnriched = await Promise.all(
      boxOfficeCandidates.map(async (m, idx) => {
        const det = await safeFetchJson(tmdbUrl(`/movie/${m.id}`, tmdbKey, { append_to_response: "external_ids" }));
        const imdbId = det?.external_ids?.imdb_id;
        let omdbBox = "";
        if (imdbId && omdbKey) {
          const om = await safeFetchJson(`${OMDB_BASE}/?apikey=${encodeURIComponent(omdbKey)}&i=${encodeURIComponent(imdbId)}`);
          if (om?.BoxOffice && om.BoxOffice !== "N/A") omdbBox = om.BoxOffice;
        }
        const tmdbRev = formatMoney(det?.revenue);
        return {
          ...m,
          rank: idx + 1,
          boxOfficeDisplay: omdbBox || tmdbRev || "In Theatres",
          budgetDisplay: formatMoney(det?.budget)
        };
      })
    );

    let episodes = (Array.isArray(tvmazeSchedule) ? tvmazeSchedule : []).slice(0, 24).map((ep) => ({
      id: ep.id,
      showName: ep.show?.name || "Series",
      network: ep.show?.network?.name || ep.show?.webChannel?.name || "TV / Streaming",
      season: ep.season,
      number: ep.number,
      episodeName: ep.name,
      airtime: ep.airtime || "TBA",
      airdate: ep.airdate || today,
      image: ep.image?.medium || ep.show?.image?.medium || "",
      summary: stripHtml(ep.summary || ep.show?.summary || "")
    }));

    if (!episodes.length && Array.isArray(onTheAirTv?.results)) {
      episodes = onTheAirTv.results.slice(0, 12).map((show) => ({
        id: show.id,
        showName: show.name || "Series",
        network: "Streaming / TV",
        season: null,
        number: null,
        episodeName: "New Episode Airing",
        airtime: "Scheduled",
        airdate: show.first_air_date || today,
        image: show.backdrop_path ? `https://image.tmdb.org/t/p/w300${show.backdrop_path}` : "",
        summary: show.overview || ""
      }));
    }

    const cleanTrendingMovies = (trendingMovies?.results || []).filter((m) => m.overview);
    const spotlight = cleanTrendingMovies.find((m) => m.backdrop_path && m.original_language === "en") || cleanTrendingMovies[0] || null;

    const mergedNews = mergeAndSortNews([...cinemaNews, ...tvNews]).slice(0, 24);
    const newsWithImages = await enrichNewsImages(mergedNews);

    return {
      spotlight,
      boxOfficeTop10: boxOfficeEnriched,
      top10Movies: cleanTrendingMovies.slice(0, 10),
      top10Tv: (trendingTv?.results || []).filter((t) => t.overview).slice(0, 10),
      topRatedMovies: (topRated?.results || []).slice(0, 10),
      upcomingMovies: (upcomingMovies?.results || []).slice(0, 16),
      onTheAirTv: (onTheAirTv?.results || []).slice(0, 16),
      todayEpisodes: episodes,
      news: newsWithImages
    };
  });
}

export async function searchAll(req, env, query) {
  const origin = new URL(req.url).origin;
  const tmdbKey = getTmdbKey(env);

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
  const tmdbKey = getTmdbKey(env);
  const omdbKey = getOmdbKey(env);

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

    const [omdb, collectionData, wikiSections, titleNewsRaw] = await Promise.all([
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

    const allYt = (details.videos?.results || []).filter((v) => v.site === "YouTube");
    const trailers = allYt.filter((v) => v.type === "Trailer" || v.type === "Teaser").slice(0, 8);
    const relatedVideos = allYt.filter((v) => v.type !== "Trailer" && v.type !== "Teaser").slice(0, 8);

    const newsWithImages = await enrichNewsImages(titleNewsRaw.slice(0, 12));

    return {
      mediaType: type,
      details,
      imdbId,
      ratings: externalRatings,
      trailers,
      relatedVideos,
      collection: collectionData,
      wiki: wikiSections,
      news: newsWithImages
    };
  });
}

export async function getSeasonDetails(req, env, tvId, seasonNumber) {
  const origin = new URL(req.url).origin;
  const tmdbKey = getTmdbKey(env);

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
  const tmdbKey = getTmdbKey(env);
  const omdbKey = getOmdbKey(env);

  return cachedJson(
    req,
    env,
    `${origin}/__cache/tv/${tvId}/s/${seasonNumber}/e/${episodeNumber}`,
    86400,
    async () => {
      const [show, episode] = await Promise.all([
        safeFetchJson(tmdbUrl(`/tv/${tvId}`, tmdbKey, { append_to_response: "external_ids" })),
        safeFetchJson(
          tmdbUrl(`/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`, tmdbKey, {
            append_to_response: "credits,videos,external_ids"
          })
        )
      ]);
      const showName = show?.name || "";
      const epName = episode?.name || `Episode ${episodeNumber}`;
      const seriesImdb = show?.external_ids?.imdb_id || "";

      const [omdbEp, wiki, newsRaw] = await Promise.all([
        seriesImdb && omdbKey
          ? safeFetchJson(
              `${OMDB_BASE}/?apikey=${encodeURIComponent(omdbKey)}&i=${encodeURIComponent(seriesImdb)}&Season=${seasonNumber}&Episode=${episodeNumber}&plot=full`
            )
          : null,
        fetchWikipediaDossier(`${showName} ${epName}`, "", "tv"),
        fetchGoogleNewsRSS(`"${showName}" "${epName}" OR "Season ${seasonNumber} Episode ${episodeNumber}"`)
      ]);

      const news = await enrichNewsImages(newsRaw.slice(0, 8));
      return { show, episode, omdbEp, wiki, news };
    }
  );
}

const AWARDS_CATALOG = {
  oscars: {
    name: "Academy Awards (Oscars)",
    badge: "Academy of Motion Picture Arts & Sciences · Dolby Theatre",
    accent: "#d4af37",
    tagline: "Best Picture, Directing, Acting, Screenplay & Technical Craft Honors",
    query: "Oscars OR Academy Awards Best Picture Best Actor Best Actress winners",
    years: {
      "2026": {
        highlights: [
          { category: "Best Picture & Best Director", winner: "One Battle After Another (Paul Thomas Anderson)", status: "Winner · 6 Oscars" },
          { category: "Best Original Screenplay & Score (16 Noms)", winner: "Sinners (Ryan Coogler · Ludwig Göransson)", status: "2 Wins · 16 Nominations" },
          { category: "Best Actress in a Leading Role", winner: "Jessie Buckley — Hamnet", status: "Winner" },
          { category: "Best Actor & Supporting Nominees", winner: "Timothée Chalamet (Marty Supreme) · Michael B. Jordan (Sinners)", status: "Lead Actor Slate" },
          { category: "Best Supporting Actress & Actor", winner: "Amy Madigan (Weapons) · Sean Penn (One Battle After Another)", status: "Supporting Slate" },
          { category: "Best Costume & Makeup", winner: "Frankenstein (Guillermo del Toro)", status: "2 Craft Wins" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Picture & Director" },
          { q: "Sinners", y: 2025, type: "movie", award: "16 Noms · Best Score" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Best Actress Winner" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "Best Actor Nominee" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "9 Noms · 2 Craft Wins" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Bugonia", y: 2025, type: "movie", award: "Best Picture Nominee" },
          { q: "Train Dreams", y: 2025, type: "movie", award: "Best Picture Nominee" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Picture & Best Director", winner: "Anora (Sean Baker)", status: "Winner · 5 Oscars" },
          { category: "Best Actor in a Leading Role", winner: "Adrien Brody — The Brutalist", status: "Winner · 3 Oscars" },
          { category: "Best Actress in a Leading Role", winner: "Mikey Madison — Anora", status: "Winner" },
          { category: "Best Supporting Actor & Actress", winner: "Kieran Culkin (A Real Pain) · Zoe Saldaña (Emilia Pérez)", status: "Winners" },
          { category: "Best Adapted Screenplay", winner: "Conclave (Peter Straughan)", status: "Winner" },
          { category: "Best International Feature", winner: "I'm Still Here (Walter Salles)", status: "Winner" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Best Picture & Actress" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Actor · 3 Oscars" },
          { q: "Conclave", y: 2024, type: "movie", award: "Best Adapted Screenplay" },
          { q: "A Real Pain", y: 2024, type: "movie", award: "Best Supporting Actor" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Best VFX & Sound" },
          { q: "Wicked", y: 2024, type: "movie", award: "Costume & Production Design" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Makeup & Hairstyling" },
          { q: "A Complete Unknown", y: 2024, type: "movie", award: "8 Nominations" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Picture & Best Director", winner: "Oppenheimer (Christopher Nolan)", status: "Winner · 7 Oscars" },
          { category: "Best Actor & Supporting Actor", winner: "Cillian Murphy & Robert Downey Jr. — Oppenheimer", status: "Winners" },
          { category: "Best Actress in a Leading Role", winner: "Emma Stone — Poor Things", status: "Winner · 4 Oscars" },
          { category: "Best Supporting Actress", winner: "Da'Vine Joy Randolph — The Holdovers", status: "Winner" },
          { category: "Best Original Screenplay", winner: "Anatomy of a Fall (Justine Triet)", status: "Winner" },
          { category: "Best International Feature", winner: "The Zone of Interest", status: "Winner · 2 Oscars" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Picture · 7 Oscars" },
          { q: "Poor Things", y: 2023, type: "movie", award: "Best Actress · 4 Oscars" },
          { q: "The Holdovers", y: 2023, type: "movie", award: "Best Supporting Actress" },
          { q: "Anatomy of a Fall", y: 2023, type: "movie", award: "Best Original Screenplay" },
          { q: "The Zone of Interest", y: 2023, type: "movie", award: "Best International Film" },
          { q: "Killers of the Flower Moon", y: 2023, type: "movie", award: "10 Nominations" },
          { q: "Barbie", y: 2023, type: "movie", award: "8 Nominations · Best Song" },
          { q: "American Fiction", y: 2023, type: "movie", award: "Best Adapted Screenplay" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Best Picture & Best Director", winner: "Everything Everywhere All at Once (Daniels)", status: "Winner · 7 Oscars" },
          { category: "Best Actress & Supporting", winner: "Michelle Yeoh, Ke Huy Quan & Jamie Lee Curtis", status: "Acting Sweep" },
          { category: "Best Actor in a Leading Role", winner: "Brendan Fraser — The Whale", status: "Winner" },
          { category: "Best International Feature", winner: "All Quiet on the Western Front", status: "Winner · 4 Oscars" }
        ],
        titles: [
          { q: "Everything Everywhere All at Once", y: 2022, type: "movie", award: "Best Picture · 7 Oscars" },
          { q: "The Whale", y: 2022, type: "movie", award: "Best Actor Winner" },
          { q: "All Quiet on the Western Front", y: 2022, type: "movie", award: "4 Oscars" },
          { q: "The Banshees of Inisherin", y: 2022, type: "movie", award: "9 Nominations" },
          { q: "Tár", y: 2022, type: "movie", award: "6 Nominations" },
          { q: "Top Gun: Maverick", y: 2022, type: "movie", award: "Best Sound · 6 Noms" }
        ]
      }
    }
  },
  baftas: {
    name: "BAFTA Film & TV Awards",
    badge: "British Academy of Film and Television Arts · Royal Festival Hall",
    accent: "#c59b27",
    tagline: "Best Film, Outstanding British Film, Acting, Directing & Craft Honors",
    query: "BAFTA awards winners nominees Best Film British Film",
    years: {
      "2026": {
        highlights: [
          { category: "Best Film & Best Director", winner: "One Battle After Another (Paul Thomas Anderson)", status: "6 BAFTA Wins" },
          { category: "Outstanding British Film", winner: "Hamnet (Chloé Zhao)", status: "Winner" },
          { category: "Best Leading Actor", winner: "Robert Aramayo — I Swear", status: "Winner" },
          { category: "Best Leading Actress", winner: "Jessie Buckley — Hamnet", status: "Winner" },
          { category: "Best Supporting Actor & Actress", winner: "Sean Penn (One Battle After Another) · Wunmi Mosaku (Sinners)", status: "Winners" },
          { category: "Best Film Not in the English Language", winner: "Sentimental Value (Joachim Trier)", status: "Winner" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Film · 6 BAFTAs" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Outstanding British Film" },
          { q: "Sinners", y: 2025, type: "movie", award: "13 Noms · Supporting Actress" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "11 Nominations" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "8 Noms · 3 Craft Wins" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "Best Non-English Film" },
          { q: "Bugonia", y: 2025, type: "movie", award: "5 Nominations" },
          { q: "Zootopia 2", y: 2025, type: "movie", award: "Best Animated Film" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Film & Outstanding British Film", winner: "Conclave (Edward Berger)", status: "4 BAFTA Wins" },
          { category: "Best Director & Leading Actor", winner: "Brady Corbet & Adrien Brody — The Brutalist", status: "4 BAFTA Wins" },
          { category: "Best Leading Actress", winner: "Mikey Madison — Anora", status: "Winner" },
          { category: "Best Supporting Actor & Actress", winner: "Kieran Culkin (A Real Pain) · Zoe Saldaña (Emilia Pérez)", status: "Winners" }
        ],
        titles: [
          { q: "Conclave", y: 2024, type: "movie", award: "Best Film · 4 BAFTAs" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Actor & Director" },
          { q: "Anora", y: 2024, type: "movie", award: "Best Actress Winner" },
          { q: "A Real Pain", y: 2024, type: "movie", award: "Best Supporting Actor" },
          { q: "Kneecap", y: 2024, type: "movie", award: "Outstanding Debut" },
          { q: "All We Imagine as Light", y: 2024, type: "movie", award: "BAFTA Nominee" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Film, Director & Actor", winner: "Oppenheimer (Christopher Nolan · Cillian Murphy)", status: "7 BAFTA Wins" },
          { category: "Best Leading Actress", winner: "Emma Stone — Poor Things", status: "5 BAFTA Wins" },
          { category: "Outstanding British Film", winner: "The Zone of Interest (Jonathan Glazer)", status: "3 BAFTA Wins" },
          { category: "Best Supporting Actor & Actress", winner: "Robert Downey Jr. & Da'Vine Joy Randolph", status: "Winners" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Film · 7 BAFTAs" },
          { q: "Poor Things", y: 2023, type: "movie", award: "Best Actress · 5 BAFTAs" },
          { q: "The Zone of Interest", y: 2023, type: "movie", award: "Outstanding British Film" },
          { q: "The Holdovers", y: 2023, type: "movie", award: "Supporting Actress Winner" },
          { q: "Anatomy of a Fall", y: 2023, type: "movie", award: "Original Screenplay Winner" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Best Film & Best Director", winner: "All Quiet on the Western Front (Edward Berger)", status: "7 BAFTA Wins" },
          { category: "Outstanding British Film", winner: "The Banshees of Inisherin (Martin McDonagh)", status: "4 BAFTA Wins" },
          { category: "Best Leading Actor & Actress", winner: "Austin Butler (Elvis) · Cate Blanchett (Tár)", status: "Winners" }
        ],
        titles: [
          { q: "All Quiet on the Western Front", y: 2022, type: "movie", award: "Best Film · 7 BAFTAs" },
          { q: "The Banshees of Inisherin", y: 2022, type: "movie", award: "Outstanding British Film" },
          { q: "Elvis", y: 2022, type: "movie", award: "Best Leading Actor" },
          { q: "Tár", y: 2022, type: "movie", award: "Best Leading Actress" }
        ]
      }
    }
  },
  "golden-globes": {
    name: "Golden Globe Awards",
    badge: "83rd Annual Ceremony · The Beverly Hilton",
    accent: "#e2b857",
    tagline: "Motion Picture Drama, Musical/Comedy & Television Series Honors",
    query: "Golden Globes winners nominees Drama Musical Comedy Television",
    years: {
      "2026": {
        highlights: [
          { category: "Best Motion Picture — Drama", winner: "Hamnet / Sinners / Sentimental Value", status: "Drama Slate" },
          { category: "Best Motion Picture — Musical/Comedy", winner: "One Battle After Another / Marty Supreme / Bugonia", status: "Musical/Comedy Slate" },
          { category: "Best Television Series — Drama", winner: "Severance / The Pitt / The White Lotus", status: "TV Drama Slate" },
          { category: "Best Television Series — Comedy", winner: "The Bear / Hacks / The Studio", status: "TV Comedy Slate" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Musical/Comedy Contender" },
          { q: "Sinners", y: 2025, type: "movie", award: "Drama Contender" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Drama Contender" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "Musical/Comedy Contender" },
          { q: "The Studio", y: 2025, type: "tv", award: "TV Comedy Contender" },
          { q: "Severance", y: 2022, type: "tv", award: "TV Drama Contender" },
          { q: "The Pitt", y: 2025, type: "tv", award: "TV Drama Contender" },
          { q: "Hacks", y: 2021, type: "tv", award: "TV Comedy Contender" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Motion Picture — Drama", winner: "The Brutalist (Brady Corbet · Adrien Brody)", status: "3 Golden Globes" },
          { category: "Best Motion Picture — Musical/Comedy", winner: "Emilia Pérez", status: "4 Golden Globes" },
          { category: "Best Actress — Drama & Musical/Comedy", winner: "Fernanda Torres (I'm Still Here) · Demi Moore (The Substance)", status: "Winners" },
          { category: "Best Television Series — Drama & Comedy", winner: "Shōgun (4 Wins) · Hacks (2 Wins)", status: "TV Winners" }
        ],
        titles: [
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Drama Picture" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Actress Musical/Comedy" },
          { q: "I'm Still Here", y: 2024, type: "movie", award: "Best Actress Drama" },
          { q: "Shōgun", y: 2024, type: "tv", award: "Best TV Drama · 4 Globes" },
          { q: "Hacks", y: 2021, type: "tv", award: "Best TV Comedy" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Best Limited Series" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Motion Picture — Drama", winner: "Oppenheimer (5 Golden Globes)", status: "Winner" },
          { category: "Best Motion Picture — Musical/Comedy", winner: "Poor Things (Emma Stone)", status: "Winner" },
          { category: "Best Television Series — Drama & Comedy", winner: "Succession (4 Wins) · The Bear (3 Wins)", status: "TV Winners" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Drama · 5 Globes" },
          { q: "Poor Things", y: 2023, type: "movie", award: "Best Musical/Comedy" },
          { q: "Succession", y: 2018, type: "tv", award: "Best TV Drama" },
          { q: "The Bear", y: 2022, type: "tv", award: "Best TV Comedy" },
          { q: "Beef", y: 2023, type: "tv", award: "Best Limited Series" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Best Motion Picture — Drama & Comedy", winner: "The Fabelmans · The Banshees of Inisherin", status: "Winners" },
          { category: "Best Television Series — Drama & Comedy", winner: "House of the Dragon · Abbott Elementary", status: "Winners" }
        ],
        titles: [
          { q: "The Fabelmans", y: 2022, type: "movie", award: "Best Drama Picture" },
          { q: "The Banshees of Inisherin", y: 2022, type: "movie", award: "Best Musical/Comedy" },
          { q: "House of the Dragon", y: 2022, type: "tv", award: "Best TV Drama" },
          { q: "Abbott Elementary", y: 2021, type: "tv", award: "Best TV Comedy" }
        ]
      }
    }
  },
  emmys: {
    name: "Primetime Emmy Awards",
    badge: "Television Academy · Peacock Theater",
    accent: "#d99b26",
    tagline: "Outstanding Drama, Comedy, Limited Series, Directing & Lead Performances",
    query: "Emmy awards outstanding drama comedy limited series lead actor actress",
    years: {
      "2026": {
        highlights: [
          { category: "Outstanding Comedy Series", winner: "The Bear / Hacks / Abbott Elementary / Nobody Wants This", status: "2026 Nominees" },
          { category: "Outstanding Drama Series", winner: "Severance / The Pitt / The Last of Us / The White Lotus", status: "2026 Contenders" },
          { category: "Outstanding Limited Series", winner: "Adolescence / Monsters", status: "2026 Contenders" },
          { category: "Comedy Standouts", winner: "Only Murders in the Building · Shrinking · The Studio", status: "2026 Slate" }
        ],
        titles: [
          { q: "Severance", y: 2022, type: "tv", award: "Drama Frontrunner" },
          { q: "The Pitt", y: 2025, type: "tv", award: "Drama Contender" },
          { q: "The Bear", y: 2022, type: "tv", award: "Comedy Nominee" },
          { q: "Hacks", y: 2021, type: "tv", award: "Comedy Nominee" },
          { q: "Abbott Elementary", y: 2021, type: "tv", award: "Comedy Nominee" },
          { q: "Nobody Wants This", y: 2024, type: "tv", award: "Comedy Nominee" },
          { q: "The Studio", y: 2025, type: "tv", award: "Comedy Contender" },
          { q: "Adolescence", y: 2025, type: "tv", award: "Limited Series Contender" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Outstanding Drama Series", winner: "Shōgun (Hiroyuki Sanada · Anna Sawai)", status: "18 Emmy Wins (Record)" },
          { category: "Outstanding Comedy Series", winner: "Hacks (Jean Smart)", status: "Winner" },
          { category: "Outstanding Limited Series", winner: "Baby Reindeer (Richard Gadd · Jessica Gunning)", status: "4 Emmy Wins" },
          { category: "Comedy Acting", winner: "Jeremy Allen White & Ebon Moss-Bachrach — The Bear", status: "11 Emmy Wins" }
        ],
        titles: [
          { q: "Shōgun", y: 2024, type: "tv", award: "18 Emmy Wins" },
          { q: "Hacks", y: 2021, type: "tv", award: "Best Comedy Series" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Best Limited Series" },
          { q: "The Bear", y: 2022, type: "tv", award: "11 Emmy Wins" },
          { q: "Fallout", y: 2024, type: "tv", award: "16 Nominations" },
          { q: "Ripley", y: 2024, type: "tv", award: "Best Directing Limited" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Outstanding Drama Series", winner: "Succession (Kieran Culkin · Sarah Snook · Matthew Macfadyen)", status: "6 Emmy Wins" },
          { category: "Outstanding Comedy Series", winner: "The Bear (Season 1)", status: "10 Emmy Wins" },
          { category: "Outstanding Limited Series", winner: "Beef (Steven Yeun · Ali Wong)", status: "8 Emmy Wins" }
        ],
        titles: [
          { q: "Succession", y: 2018, type: "tv", award: "Best Drama Series" },
          { q: "The Bear", y: 2022, type: "tv", award: "Best Comedy · 10 Emmys" },
          { q: "Beef", y: 2023, type: "tv", award: "Best Limited Series" },
          { q: "The Last of Us", y: 2023, type: "tv", award: "8 Creative Arts Emmys" },
          { q: "The White Lotus", y: 2021, type: "tv", award: "5 Emmy Wins" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Outstanding Drama & Comedy", winner: "Succession · Ted Lasso", status: "Winners" },
          { category: "Outstanding Limited Series", winner: "The White Lotus (Season 1)", status: "10 Emmy Wins" }
        ],
        titles: [
          { q: "Ted Lasso", y: 2020, type: "tv", award: "Best Comedy Series" },
          { q: "Succession", y: 2018, type: "tv", award: "Best Drama Series" },
          { q: "The White Lotus", y: 2021, type: "tv", award: "10 Emmy Wins" },
          { q: "Squid Game", y: 2021, type: "tv", award: "6 Emmy Wins" }
        ]
      }
    }
  },
  grammys: {
    name: "Grammy Awards — Visual Media & Score",
    badge: "Recording Academy · Soundtracks, Original Scores & Music Films",
    accent: "#c9963b",
    tagline: "Best Score Soundtrack for Visual Media, Compilation Soundtrack & Music Film",
    query: "Grammy awards Best Score Soundtrack Visual Media film music winners",
    years: {
      "2026": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Sinners (Ludwig Göransson) / The Brutalist (Daniel Blumberg)", status: "Score Spotlight" },
          { category: "Best Compilation Soundtrack", winner: "Wicked / A Complete Unknown / F1", status: "Soundtrack Spotlight" },
          { category: "Best Music Film", winner: "Music by John Williams / Concert Documentaries", status: "Visual Media" }
        ],
        titles: [
          { q: "Sinners", y: 2025, type: "movie", award: "Ludwig Göransson Score" },
          { q: "Wicked", y: 2024, type: "movie", award: "Compilation Soundtrack" },
          { q: "A Complete Unknown", y: 2024, type: "movie", award: "Compilation Soundtrack" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "Daniel Blumberg Score" },
          { q: "Challengers", y: 2024, type: "movie", award: "Reznor & Ross Score" },
          { q: "The Wild Robot", y: 2024, type: "movie", award: "Kris Bowers Score" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Dune: Part Two — Hans Zimmer", status: "Grammy Winner" },
          { category: "Best Compilation Soundtrack", winner: "Maestro — Bradley Cooper & Yannick Nézet-Séguin", status: "Grammy Winner" },
          { category: "Best Music Film", winner: "American Symphony (Jon Batiste)", status: "Grammy Winner" }
        ],
        titles: [
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Best Score Soundtrack" },
          { q: "Maestro", y: 2023, type: "movie", award: "Best Compilation Soundtrack" },
          { q: "American Symphony", y: 2023, type: "movie", award: "Best Music Film" },
          { q: "The Color Purple", y: 2023, type: "movie", award: "Soundtrack Nominee" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Oppenheimer — Ludwig Göransson", status: "Grammy Winner" },
          { category: "Best Compilation & Best Song", winner: "Barbie — Billie Eilish ('What Was I Made For?')", status: "3 Grammy Wins" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Score Soundtrack" },
          { q: "Barbie", y: 2023, type: "movie", award: "Best Compilation & Song" },
          { q: "Spider-Man: Across the Spider-Verse", y: 2023, type: "movie", award: "Daniel Pemberton Score" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Encanto — Germaine Franco", status: "3 Grammy Wins" },
          { category: "Best Score Soundtrack (Video Games)", winner: "Assassin's Creed Valhalla: Dawn of Ragnarök", status: "Inaugural Winner" }
        ],
        titles: [
          { q: "Encanto", y: 2021, type: "movie", award: "3 Grammy Wins" },
          { q: "Dune", y: 2021, type: "movie", award: "Hans Zimmer Score" },
          { q: "No Time to Die", y: 2021, type: "movie", award: "Hans Zimmer Nominee" }
        ]
      }
    }
  },
  cannes: {
    name: "Cannes Film Festival",
    badge: "Festival de Cannes · Palais des Festivals et des Congrès",
    accent: "#c85252",
    tagline: "Palme d'Or, Grand Prix, Jury Prize, Best Director & Acting Awards",
    query: "Cannes Film Festival Palme d'Or Grand Prix Jury Prize winners",
    years: {
      "2026": {
        highlights: [
          { category: "Palme d'Or Winner", winner: "It Was Just an Accident (Jafar Panahi)", status: "Palme d'Or" },
          { category: "Grand Prix", winner: "Sentimental Value (Joachim Trier)", status: "Grand Prix" },
          { category: "Best Director & Best Actor", winner: "The Secret Agent (Kleber Mendonça Filho & Wagner Moura)", status: "Double Winner" },
          { category: "Jury Prize", winner: "Sirāt (Oliver Laxe)", status: "Jury Prize" }
        ],
        titles: [
          { q: "It Was Just an Accident", y: 2025, type: "movie", award: "Palme d'Or Winner" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "Grand Prix Winner" },
          { q: "The Secret Agent", y: 2025, type: "movie", award: "Best Director & Actor" },
          { q: "Sirāt", y: 2025, type: "movie", award: "Jury Prize" },
          { q: "Die, My Love", y: 2025, type: "movie", award: "In Competition" },
          { q: "The Phoenician Scheme", y: 2025, type: "movie", award: "In Competition" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Palme d'Or Winner", winner: "Anora (Sean Baker)", status: "Palme d'Or" },
          { category: "Grand Prix", winner: "All We Imagine as Light (Payal Kapadia)", status: "Grand Prix" },
          { category: "Jury Prize & Best Actress Ensemble", winner: "Emilia Pérez (Zoe Saldaña · Karla Sofía Gascón · Selena Gomez)", status: "Double Winner" },
          { category: "Best Director", winner: "Miguel Gomes — Grand Tour", status: "Best Director" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Palme d'Or Winner" },
          { q: "All We Imagine as Light", y: 2024, type: "movie", award: "Grand Prix Winner" },
          { q: "Emilia Pérez", y: 2024, type: "movie", award: "Jury Prize & Ensemble" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Screenplay" },
          { q: "The Seed of the Sacred Fig", y: 2024, type: "movie", award: "Special Jury Prize" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Palme d'Or Winner", winner: "Anatomy of a Fall (Justine Triet)", status: "Palme d'Or" },
          { category: "Grand Prix", winner: "The Zone of Interest (Jonathan Glazer)", status: "Grand Prix" },
          { category: "Best Actor & Best Actress", winner: "Kōji Yakusho (Perfect Days) · Merve Dizdar (About Dry Grasses)", status: "Winners" }
        ],
        titles: [
          { q: "Anatomy of a Fall", y: 2023, type: "movie", award: "Palme d'Or Winner" },
          { q: "The Zone of Interest", y: 2023, type: "movie", award: "Grand Prix Winner" },
          { q: "Perfect Days", y: 2023, type: "movie", award: "Best Actor Winner" },
          { q: "Fallen Leaves", y: 2023, type: "movie", award: "Jury Prize Winner" }
        ]
      },
      "2023": {
        highlights: [
          { category: "Palme d'Or Winner", winner: "Triangle of Sadness (Ruben Östlund)", status: "Palme d'Or" },
          { category: "Grand Prix (Tie)", winner: "Close (Lukas Dhont) · Stars at Noon (Claire Denis)", status: "Grand Prix" },
          { category: "Best Director & Best Actor", winner: "Park Chan-wook (Decision to Leave) · Song Kang-ho (Broker)", status: "Winners" }
        ],
        titles: [
          { q: "Triangle of Sadness", y: 2022, type: "movie", award: "Palme d'Or Winner" },
          { q: "Close", y: 2022, type: "movie", award: "Grand Prix Winner" },
          { q: "Decision to Leave", y: 2022, type: "movie", award: "Best Director" },
          { q: "Broker", y: 2022, type: "movie", award: "Best Actor" }
        ]
      }
    }
  }
};

async function resolveAwardEntry(entry, tmdbKey) {
  const endpoint = entry.type === "tv" ? "/search/tv" : "/search/movie";
  const params = { query: entry.q };
  if (entry.y) {
    if (entry.type === "tv") params.first_air_date_year = entry.y;
    else params.year = entry.y;
  }
  let res = await safeFetchJson(tmdbUrl(endpoint, tmdbKey, params));
  let hit = res?.results?.[0];
  if (!hit && entry.y) {
    res = await safeFetchJson(tmdbUrl(endpoint, tmdbKey, { query: entry.q }));
    hit = res?.results?.[0];
  }
  if (!hit) return null;
  return {
    ...hit,
    media_type: entry.type,
    awardBadge: entry.award
  };
}

export async function getAwardsHub(req, env, circuit, yearParam = "2026") {
  const origin = new URL(req.url).origin;
  const tmdbKey = getTmdbKey(env);

  const key = AWARDS_CATALOG[circuit] ? circuit : "oscars";
  const cfg = AWARDS_CATALOG[key];
  const availableYears = Object.keys(cfg.years).sort((a, b) => Number(b) - Number(a));
  const year = availableYears.includes(yearParam) ? yearParam : availableYears[0];

  return cachedJson(req, env, `${origin}/__cache/awards/${key}/${year}`, 43200, async () => {
    const yearData = cfg.years[year];
    const [newsRaw, resolvedRaw] = await Promise.all([
      fetchGoogleNewsRSS(cfg.query),
      Promise.all(yearData.titles.map((t) => resolveAwardEntry(t, tmdbKey)))
    ]);

    const resolvedTitles = resolvedRaw.filter(Boolean);
    const news = await enrichNewsImages(newsRaw.slice(0, 12));

    return {
      circuit: key,
      title: cfg.name,
      badge: cfg.badge,
      accent: cfg.accent,
      tagline: cfg.tagline,
      year,
      availableYears,
      highlights: yearData.highlights,
      featuredTitles: resolvedTitles,
      news
    };
  });
}

export async function getPersonDossier(req, env, personId) {
  const origin = new URL(req.url).origin;
  const tmdbKey = getTmdbKey(env);

  return cachedJson(req, env, `${origin}/__cache/person/${personId}`, 86400, async () => {
    const person = await safeFetchJson(
      tmdbUrl(`/person/${personId}`, tmdbKey, { append_to_response: "combined_credits,external_ids" })
    );
    const name = person?.name || "";
    const [wiki, newsRaw] = await Promise.all([
      fetchWikipediaDossier(name, "", "person"),
      fetchGoogleNewsRSS(`"${name}" (movie OR film OR TV OR cast OR director)`)
    ]);
    const news = await enrichNewsImages(newsRaw.slice(0, 10));
    return { person, wiki, news };
  });
}

async function fetchExternalRatings({ imdbId, title, year, tmdbScore, tmdbVotes, omdb }) {
  const sources = [];

  if (typeof tmdbScore === "number" && tmdbScore > 0) {
    sources.push({
      source: "TMDb",
      tag: "TMDB",
      color: "#01b4e4",
      score: `${tmdbScore.toFixed(1)} / 10`,
      extra: tmdbVotes ? `${tmdbVotes.toLocaleString()} votes` : ""
    });
  }

  if (omdb && omdb.Response !== "False") {
    if (omdb.imdbRating && omdb.imdbRating !== "N/A") {
      sources.push({
        source: "IMDb",
        tag: "IMDb",
        color: "#f5c518",
        score: `${omdb.imdbRating} / 10`,
        extra: omdb.imdbVotes && omdb.imdbVotes !== "N/A" ? `${omdb.imdbVotes} votes` : ""
      });
    }
    if (omdb.Metascore && omdb.Metascore !== "N/A") {
      sources.push({
        source: "Metacritic",
        tag: "META",
        color: "#66cc33",
        score: `${omdb.Metascore} / 100`,
        extra: "Critic Metascore"
      });
    }
    if (Array.isArray(omdb.Ratings)) {
      for (const r of omdb.Ratings) {
        if (r.Source === "Rotten Tomatoes") {
          sources.push({
            source: "Rotten Tomatoes (Critics)",
            tag: "TOMATOMETER",
            color: "#fa320a",
            score: r.Value,
            extra: "Critic Consensus"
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
          tag: "LBXD",
          color: "#00e054",
          score: val,
          extra: "Cinephile Average"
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
          tag: "POPCORN",
          color: "#ff8c24",
          score: `${audMatch[1]}%`,
          extra: "Verified Audience"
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
    const mediaMatch = block.match(/url="(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
    if (title && link) {
      items.push({
        title,
        link,
        pubDate,
        source: source || "Entertainment Wire",
        image: mediaMatch ? mediaMatch[1] : ""
      });
    }
  }
  return items;
}

async function enrichNewsImages(items) {
  return Promise.all(
    items.map(async (item, idx) => {
      if (item.image || idx >= 8) return item;
      const html = await safeFetchText(item.link, {}, 2500);
      if (html) {
        const og =
          html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ||
          html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
        if (og && og[1] && og[1].startsWith("http") && !og[1].includes("googleusercontent")) {
          return { ...item, image: og[1] };
        }
      }
      return item;
    })
  );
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
