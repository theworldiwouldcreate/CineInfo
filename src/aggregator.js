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
      // Ignore write-limit errors
    }
  }

  return data;
}

async function safeFetchText(url, headers = {}, timeoutMs = 6500) {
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

async function safeFetchJson(url, headers = {}, timeoutMs = 6500) {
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

const TOP_10_BOX_OFFICE_2026 = [
  { q: "Spider-Man: Brand New Day", y: 2026, gross: "$2.54B WW", domestic: "$967.5M DOM" },
  { q: "The Odyssey", y: 2026, gross: "$1.81B WW", domestic: "$629.2M DOM" },
  { q: "Toy Story 5", y: 2026, gross: "$1.15B WW", domestic: "$480.3M DOM" },
  { q: "Michael", y: 2026, gross: "$1.02B WW", domestic: "$372.3M DOM" },
  { q: "The Super Mario Galaxy Movie", y: 2026, gross: "$1.01B WW", domestic: "$429.8M DOM" },
  { q: "The Devil Wears Prada 2", y: 2026, gross: "$693.5M WW", domestic: "$220.6M DOM" },
  { q: "Project Hail Mary", y: 2026, gross: "$688.2M WW", domestic: "$346.9M DOM" },
  { q: "Pegasus 3", y: 2026, gross: "$641.1M WW", domestic: "$1.4M DOM" },
  { q: "The Hunger Games: Sunrise on the Reaping", y: 2026, gross: "$563.2M WW", domestic: "$291.5M DOM" },
  { q: "Minions & Monsters", y: 2026, gross: "$531.2M WW", domestic: "$183.2M DOM" }
];

async function resolveBoxOfficeList(tmdbKey) {
  const resolved = await Promise.all(
    TOP_10_BOX_OFFICE_2026.map(async (entry, idx) => {
      let res = await safeFetchJson(tmdbUrl("/search/movie", tmdbKey, { query: entry.q, year: entry.y }));
      let hit = res?.results?.[0];
      if (!hit) {
        res = await safeFetchJson(tmdbUrl("/search/movie", tmdbKey, { query: entry.q }));
        hit = res?.results?.[0];
      }
      if (!hit) {
        return {
          id: 0,
          title: entry.q,
          release_date: `${entry.y}-01-01`, poster_path: "", vote_average: 0, boxOfficeRank: idx + 1, grossLabel: entry.gross, domesticLabel: entry.domestic }; } return { ...hit, media_type: "movie", boxOfficeRank: idx + 1, grossLabel: entry.gross, domesticLabel: entry.domestic }; }) ); return resolved; }  export async function getHomeFeed(req, env) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env);  return cachedJson(req, env, `${origin}/__cache/home`, 21600, async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [
      trendingMovies,
      trendingTv,
      nowPlaying,
      upcomingMovies,
      onTheAirTv,
      tvmazeSchedule,
      boxOfficeTop10,
      cinemaNews,
      tvNews
    ] = await Promise.all([
      safeFetchJson(tmdbUrl("/trending/movie/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/trending/tv/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/movie/now_playing", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/movie/upcoming", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/tv/on_the_air", tmdbKey, { page: 1 })),
      safeFetchJson(`${TVMAZE_BASE}/schedule?date=${today}`),
      resolveBoxOfficeList(tmdbKey),
      fetchGoogleNewsRSS("cinema OR movie OR box office OR film studio"),
      fetchGoogleNewsRSS("TV show OR television series OR streaming season")
    ]);

    let episodes = (Array.isArray(tvmazeSchedule) ? tvmazeSchedule : []).slice(0, 30).map((ep) => ({
      id: ep.id,
      showName: ep.show?.name || "Series",
      network: ep.show?.network?.name || ep.show?.webChannel?.name || "Network/Stream",
      season: ep.season,
      number: ep.number,
      episodeName: ep.name,
      airtime: ep.airtime || "TBA",
      airdate: ep.airdate || today,
      image: ep.show?.image?.medium || ep.show?.image?.original || "",
      summary: stripHtml(ep.summary || "")
    }));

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
        image: show.backdrop_path ? `https://image.tmdb.org/t/p/w500${show.backdrop_path}` : "", summary: show.overview \vert{}\vert{} "" })); }  const spotlightList = (trendingMovies?.results \vert{}\vert{} []).filter((m) => m.backdrop_path).slice(0, 5);  return { spotlightList, spotlight: spotlightList[0] \vert{}\vert{} null, top10Movies: (trendingMovies?.results \vert{}\vert{} []).slice(0, 10), top10Tv: (trendingTv?.results \vert{}\vert{} []).slice(0, 10), top10BoxOffice: boxOfficeTop10, inTheaters: (nowPlaying?.results \vert{}\vert{} []).slice(0, 12), upcomingMovies: (upcomingMovies?.results \vert{}\vert{} []).slice(0, 16), onTheAirTv: (onTheAirTv?.results \vert{}\vert{} []).slice(0, 16), todayEpisodes: episodes, news: mergeAndSortNews([...cinemaNews, ...tvNews]).slice(0, 32) }; }); }  export async function searchAll(req, env, query) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env);  const q = (query \vert{}\vert{} "").trim(); if (!q) { return { movies: [], tv: [], people: [], collections: [] }; }  return cachedJson( req, env, `${origin}/__cache/search?q=${encodeURIComponent(q.toLowerCase())}`, 3600, async () => { const [multi, cols] = await Promise.all([ safeFetchJson(tmdbUrl("/search/multi", tmdbKey, { query: q, include_adult: false })), safeFetchJson(tmdbUrl("/search/collection", tmdbKey, { query: q })) ]); const results = multi?.results \vert{}\vert{} []; return { movies: results.filter((r) => r.media_type === "movie").slice(0, 12), tv: results.filter((r) => r.media_type === "tv").slice(0, 12), people: results.filter((r) => r.media_type === "person").slice(0, 12), collections: (cols?.results \vert{}\vert{} []).slice(0, 8) }; } ); }  export async function getTitleDossier(req, env, mediaType, id) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env); const omdbKey = getOmdbKey(env);  const type = mediaType === "tv" ? "tv" : "movie"; return cachedJson(req, env, `${origin}/__cache/title/${type}/${id}`, 86400, async () => {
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
            `${OMDB_BASE}/?apikey=${encodeURIComponent(omdbKey)}&i=${encodeURIComponent(imdbId)}&plot=full` ) : null, type === "movie" && details.belongs_to_collection?.id ? safeFetchJson(tmdbUrl(`/collection/${details.belongs_to_collection.id}`, tmdbKey))
        : null,
      fetchWikipediaDossier(titleName, year, type),
      fetchGoogleNewsRSS(
        `"${titleName}" ${year} (${type === "tv" ? "TV OR series OR episode" : "movie OR film"})` ) ]);  const externalRatings = await fetchExternalRatings({ imdbId, title: titleName, year, tmdbScore: details.vote_average, tmdbVotes: details.vote_count, omdb });  const allYt = (details.videos?.results \vert{}\vert{} []).filter((v) => v.site === "YouTube"); const trailers = allYt .filter((v) => v.type === "Trailer" \vert{}\vert{} v.type === "Teaser") .slice(0, 8); const relatedVideos = allYt .filter((v) => v.type !== "Trailer" && v.type !== "Teaser") .slice(0, 8);  return { mediaType: type, details, imdbId, ratings: externalRatings, trailers, relatedVideos, videos: allYt.slice(0, 12), collection: collectionData, wiki: wikiSections, news: titleNews.slice(0, 16) }; }); }  export async function getSeasonDetails(req, env, tvId, seasonNumber) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env);  return cachedJson(req, env, `${origin}/__cache/tv/${tvId}/s/${seasonNumber}`, 86400, async () => {
    const [show, season] = await Promise.all([
      safeFetchJson(tmdbUrl(`/tv/${tvId}`, tmdbKey)), safeFetchJson(tmdbUrl(`/tv/${tvId}/season/${seasonNumber}`, tmdbKey)) ]); return { show, season }; }); }  export async function getEpisodeDossier(req, env, tvId, seasonNumber, episodeNumber) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env);  return cachedJson( req, env, `${origin}/__cache/tv/${tvId}/s/${seasonNumber}/e/${episodeNumber}`, 86400, async () => { const [show, episode] = await Promise.all([ safeFetchJson(tmdbUrl(`/tv/${tvId}`, tmdbKey)),
        safeFetchJson(
          tmdbUrl(`/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`, tmdbKey, { append_to_response: "credits,videos,images,external_ids" }) ) ]); const showName = show?.name \vert{}\vert{} ""; const epName = episode?.name \vert{}\vert{} `Episode ${episodeNumber}`;
      const [wiki, news] = await Promise.all([
        fetchWikipediaDossier(`${showName} "${epName}"`, "", "tv"),
        fetchGoogleNewsRSS(`${showName}${epName} OR Season ${seasonNumber} Episode${episodeNumber}`)
      ]);
      return { show, episode, wiki, news: news.slice(0, 12) };
    }
  );
}

const AWARDS_CATALOG = {
  oscars: {
    name: "Academy Awards (Oscars)",
    badge: "Academy of Motion Picture Arts & Sciences",
    accent: "#d4af37",
    tagline: "Best Picture, Directing, Acting, Screenplay, Score & Technical Craft",
    query: "Oscars OR Academy Awards nominations winners",
    years: {
      "2026": {
        highlights: [
          { category: "Best Picture & Director", winner: "One Battle After Another · Paul Thomas Anderson", status: "Winner (6 Wins)" },
          { category: "Best Actress", winner: "Jessie Buckley · Hamnet", status: "Winner" },
          { category: "Most Nominated (16 Noms)", winner: "Sinners · Ryan Coogler", status: "Original Screenplay & Score" },
          { category: "Craft & Ensemble", winner: "Frankenstein · Marty Supreme · Sentimental Value", status: "Nominees & Winners" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Picture & Director" },
          { q: "Sinners", y: 2025, type: "movie", award: "16 Noms · Score & Script" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Best Actress Winner" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Bugonia", y: 2025, type: "movie", award: "Best Picture Nominee" },
          { q: "Train Dreams", y: 2025, type: "movie", award: "Best Picture Nominee" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Picture & Director", winner: "Anora · Sean Baker", status: "Winner (5 Oscars)" },
          { category: "Best Actor", winner: "Adrien Brody · The Brutalist", status: "Winner" },
          { category: "Best Adapted Screenplay", winner: "Conclave", status: "Winner" },
          { category: "Best International Feature", winner: "I'm Still Here", status: "Winner" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Best Picture (5 Wins)" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Actor · 3 Wins" },
          { q: "Conclave", y: 2024, type: "movie", award: "Adapted Screenplay" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Sound & Visual Effects" },
          { q: "Wicked", y: 2024, type: "movie", award: "Costume & Production" },
          { q: "The Substance", y: 2024, type: "movie", award: "Makeup & Hairstyling" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Picture & Director", winner: "Oppenheimer · Christopher Nolan", status: "Winner (7 Oscars)" },
          { category: "Best Actor & Supporting Actor", winner: "Cillian Murphy & Robert Downey Jr.", status: "Winners" },
          { category: "Best Actress", winner: "Emma Stone · Poor Things", status: "Winner" },
          { category: "Best International Feature", winner: "The Zone of Interest", status: "Winner" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Picture (7 Wins)" },
          { q: "Poor Things", y: 2023, type: "movie", award: "Best Actress (4 Wins)" },
          { q: "The Zone of Interest", y: 2023, type: "movie", award: "International Feature" },
          { q: "Anatomy of a Fall", y: 2023, type: "movie", award: "Original Screenplay" },
          { q: "Barbie", y: 2023, type: "movie", award: "Original Song" }
        ]
      }
    }
  },
  baftas: {
    name: "BAFTA Film & TV Awards",
    badge: "79th EE BAFTA Film Awards · London",
    accent: "#c59b27",
    tagline: "Best Film, Outstanding British Film, Lead & Supporting Performances & Craft",
    query: "BAFTA awards film television winners nominees",
    years: {
      "2026": {
        highlights: [
          { category: "Best Film & Director", winner: "One Battle After Another · Paul Thomas Anderson", status: "6 Wins · 14 Noms" },
          { category: "Outstanding British Film", winner: "Hamnet · Chloé Zhao", status: "Winner" },
          { category: "Lead Actor & Actress", winner: "Robert Aramayo (I Swear) & Jessie Buckley (Hamnet)", status: "Winners" },
          { category: "Supporting Actor & Actress", winner: "Sean Penn (One Battle After Another) & Wunmi Mosaku (Sinners)", status: "Winners" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Film · 6 BAFTAs" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Outstanding British Film" },
          { q: "I Swear", y: 2025, type: "movie", award: "Best Actor · Casting" },
          { q: "Sinners", y: 2025, type: "movie", award: "13 Noms · Score & Script" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "11 Nominations" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "8 Noms · Design & Hair" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "Film Not in English" },
          { q: "Zootopia 2", y: 2025, type: "movie", award: "Best Animated Film" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Film & British Film", winner: "Conclave", status: "4 BAFTA Wins" },
          { category: "Best Director & Actor", winner: "Brady Corbet & Adrien Brody · The Brutalist", status: "4 BAFTA Wins" },
          { category: "Best Actress", winner: "Mikey Madison · Anora", status: "Winner" },
          { category: "Animated Film", winner: "Wallace & Gromit: Vengeance Most Fowl", status: "Winner" }
        ],
        titles: [
          { q: "Conclave", y: 2024, type: "movie", award: "Best Film Winner" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Director & Actor" },
          { q: "Anora", y: 2024, type: "movie", award: "Best Actress Winner" },
          { q: "Kneecap", y: 2024, type: "movie", award: "Outstanding Debut" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Sound & VFX Winner" }
        ]
      },
      "2024": {
        highlights: [
          { category: "Best Film & Director", winner: "Oppenheimer · Christopher Nolan", status: "7 BAFTA Wins" },
          { category: "Best Actress", winner: "Emma Stone · Poor Things", status: "Winner" },
          { category: "Supporting Actor & Actress", winner: "Robert Downey Jr. & Da'Vine Joy Randolph", status: "Winners" }
        ],
        titles: [
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Best Film (7 Wins)" },
          { q: "Poor Things", y: 2023, type: "movie", award: "Best Actress (5 Wins)" },
          { q: "The Zone of Interest", y: 2023, type: "movie", award: "Outstanding British Film" },
          { q: "The Holdovers", y: 2023, type: "movie", award: "Supporting Actress" }
        ]
      }
    }
  },
  "golden-globes": {
    name: "Golden Globe Awards",
    badge: "Motion Picture & Television Honors",
    accent: "#e2b857",
    tagline: "Drama, Musical/Comedy, Television Series, Limited Series & Score",
    query: "Golden Globes winners nominees motion picture television",
    years: {
      "2026": {
        highlights: [
          { category: "Drama & Comedy Slate", winner: "Hamnet · Sinners · One Battle After Another · Marty Supreme", status: "Film Contenders" },
          { category: "TV Drama Contenders", winner: "Severance · The Pitt · The White Lotus", status: "Series Slate" },
          { category: "TV Comedy Contenders", winner: "The Bear · Hacks · The Studio", status: "Series Slate" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Musical/Comedy Slate" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Drama Slate" },
          { q: "Sinners", y: 2025, type: "movie", award: "Drama Slate" },
          { q: "The Studio", y: 2025, type: "tv", award: "TV Comedy Contender" },
          { q: "Severance", y: 2022, type: "tv", award: "TV Drama Contender" },
          { q: "Hacks", y: 2021, type: "tv", award: "TV Comedy Contender" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Motion Picture — Drama", winner: "The Brutalist", status: "Winner" },
          { category: "Best Motion Picture — Musical/Comedy", winner: "Emilia Pérez", status: "Winner" },
          { category: "Best TV Series — Drama & Comedy", winner: "Shōgun & Hacks", status: "Winners" }
        ],
        titles: [
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Drama Film" },
          { q: "Shōgun", y: 2024, type: "tv", award: "Best TV Drama" },
          { q: "Hacks", y: 2021, type: "tv", award: "Best TV Comedy" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Best Limited Series" }
        ]
      }
    }
  },
  emmys: {
    name: "Primetime Emmy Awards",
    badge: "Television Academy Honors",
    accent: "#d99b26",
    tagline: "Drama Series, Comedy Series, Limited Series & Television Craft",
    query: "Emmy awards outstanding drama comedy limited series winners",
    years: {
      "2026": {
        highlights: [
          { category: "Comedy Series Contenders", winner: "The Bear · Hacks · Abbott Elementary · The Studio", status: "2026 Contenders" },
          { category: "Drama Series Contenders", winner: "Severance · The Pitt · The White Lotus", status: "2026 Contenders" },
          { category: "Limited Series Contenders", winner: "Adolescence · Monsters", status: "2026 Contenders" }
        ],
        titles: [
          { q: "The Bear", y: 2022, type: "tv", award: "Comedy Contender" },
          { q: "Hacks", y: 2021, type: "tv", award: "Comedy Contender" },
          { q: "Severance", y: 2022, type: "tv", award: "Drama Contender" },
          { q: "The Studio", y: 2025, type: "tv", award: "Comedy Contender" },
          { q: "The Pitt", y: 2025, type: "tv", award: "Drama Contender" },
          { q: "Abbott Elementary", y: 2021, type: "tv", award: "Comedy Contender" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Drama Series", winner: "Shōgun", status: "18 Emmy Wins" },
          { category: "Comedy Series", winner: "Hacks", status: "Winner" },
          { category: "Limited Series", winner: "Baby Reindeer", status: "Winner" }
        ],
        titles: [
          { q: "Shōgun", y: 2024, type: "tv", award: "Outstanding Drama" },
          { q: "Hacks", y: 2021, type: "tv", award: "Outstanding Comedy" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Outstanding Limited" },
          { q: "The Bear", y: 2022, type: "tv", award: "11 Emmy Wins" }
        ]
      }
    }
  },
  grammys: {
    name: "Grammy Awards — Visual Media & Score",
    badge: "Recording Academy · Film Scores & Soundtracks",
    accent: "#c9963b",
    tagline: "Best Score Soundtrack for Visual Media, Compilation Soundtrack & Music Film",
    query: "Grammy awards score soundtrack visual media film music winners",
    years: {
      "2026": {
        highlights: [
          { category: "Score & Soundtrack Slate", winner: "Sinners · Dune: Part Two · Wicked · A Complete Unknown", status: "Featured Scores" },
          { category: "Film & Series Music", winner: "Ludwig Göransson · Hans Zimmer · Trent Reznor & Atticus Ross", status: "Composers" }
        ],
        titles: [
          { q: "Sinners", y: 2025, type: "movie", award: "Score & Soundtrack" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Hans Zimmer Score" },
          { q: "Wicked", y: 2024, type: "movie", award: "Soundtrack Slate" },
          { q: "A Complete Unknown", y: 2024, type: "movie", award: "Compilation Soundtrack" },
          { q: "Challengers", y: 2024, type: "movie", award: "Original Score" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Score Soundtrack", winner: "Dune: Part Two · Hans Zimmer", status: "Winner" },
          { category: "Best Compilation Soundtrack", winner: "Maestro", status: "Winner" },
          { category: "Best Music Film", winner: "American Symphony", status: "Winner" }
        ],
        titles: [
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Score Winner" },
          { q: "Maestro", y: 2023, type: "movie", award: "Compilation Winner" },
          { q: "American Symphony", y: 2023, type: "movie", award: "Music Film Winner" }
        ]
      }
    }
  },
  cannes: {
    name: "Cannes Film Festival",
    badge: "Palais des Festivals · World Cinema",
    accent: "#c85252",
    tagline: "Palme d'Or, Grand Prix, Jury Prize, Best Director & Competition Lineup",
    query: "Cannes Film Festival Palme d'Or Grand Prix winners lineup",
    years: {
      "2026": {
        highlights: [
          { category: "Palme d'Or", winner: "Fjord · Cristian Mungiu", status: "2026 Palme d'Or" },
          { category: "Recent Competition & Prizewinners", winner: "It Was Just an Accident · Sentimental Value · The Secret Agent", status: "Cannes Slate" }
        ],
        titles: [
          { q: "It Was Just an Accident", y: 2025, type: "movie", award: "Palme d'Or Winner" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "Grand Prix Winner" },
          { q: "The Secret Agent", y: 2025, type: "movie", award: "Director & Actor" },
          { q: "Sirāt", y: 2025, type: "movie", award: "Jury Prize" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Palme d'Or", winner: "Anora · Sean Baker", status: "Winner" },
          { category: "Grand Prix", winner: "All We Imagine as Light · Payal Kapadia", status: "Winner" },
          { category: "Jury Prize", winner: "Emilia Pérez · Jacques Audiard", status: "Winner" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Palme d'Or Winner" },
          { q: "All We Imagine as Light", y: 2024, type: "movie", award: "Grand Prix Winner" },
          { q: "Emilia Pérez", y: 2024, type: "movie", award: "Jury Prize" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Screenplay" }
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

  return cachedJson(req, env, `${origin}/__cache/awards/${key}/${year}`, 43200, async () => { const yearData = cfg.years[year]; const [news, resolvedRaw] = await Promise.all([ fetchGoogleNewsRSS(cfg.query), Promise.all(yearData.titles.map((t) => resolveAwardEntry(t, tmdbKey))) ]);  return { circuit: key, title: cfg.name, badge: cfg.badge, accent: cfg.accent, tagline: cfg.tagline, year, availableYears, highlights: yearData.highlights, featuredTitles: resolvedRaw.filter(Boolean), news: news.slice(0, 18) }; }); }  export async function getPersonDossier(req, env, personId) { const origin = new URL(req.url).origin; const tmdbKey = getTmdbKey(env);  return cachedJson(req, env, `${origin}/__cache/person/${personId}`, 86400, async () => { const person = await safeFetchJson( tmdbUrl(`/person/${personId}`, tmdbKey, { append_to_response: "combined_credits,external_ids" })
    );
    const name = person?.name || "";
    const [wiki, news] = await Promise.all([
      fetchWikipediaDossier(name, "", "person"),
      fetchGoogleNewsRSS(`"${name}" (movie OR film OR TV OR cast OR director)`) ]); return { person, wiki, news: news.slice(0, 12) }; }); }  async function fetchExternalRatings({ imdbId, title, year, tmdbScore, tmdbVotes, omdb }) { const sources = [];  if (typeof tmdbScore === "number" && tmdbScore > 0) { sources.push({ source: "TMDb", tag: "TMDB", color: "#01b4e4", score: `${tmdbScore.toFixed(1)} / 10`,
      extra: tmdbVotes ? `${tmdbVotes.toLocaleString()} votes` : "" }); }  if (omdb && omdb.Response !== "False") { if (omdb.imdbRating && omdb.imdbRating !== "N/A") { sources.push({ source: "IMDb", tag: "IMDb", color: "#f5c518", score: `${omdb.imdbRating} / 10`,
        extra: omdb.imdbVotes && omdb.imdbVotes !== "N/A" ? `${omdb.imdbVotes} votes` : "" }); } if (omdb.Metascore && omdb.Metascore !== "N/A") { sources.push({ source: "Metacritic", tag: "METACRITIC", color: "#66cc33", score: `${omdb.Metascore} / 100`,
        extra: "Critic Metascore"
      });
    }
    if (Array.isArray(omdb.Ratings)) {
      for (const r of omdb.Ratings) {
        if (r.Source === "Rotten Tomatoes") {
          sources.push({
            source: "Rotten Tomatoes (Critics)",
            tag: "RT CRITICS",
            color: "#fa320a",
            score: r.Value,
            extra: "Tomatometer"
          });
        }
      }
    }
  }

  if (imdbId) {
    const lbHtml = await safeFetchText(
      `https://letterboxd.com/imdb/${encodeURIComponent(imdbId)}/`, {}, 4500 ); if (lbHtml) { const m = lbHtml.match(/name="twitter:data2"[^>]*content="([^"]+)"/i) \vert{}\vert{} lbHtml.match(/Weighted average of ([\d.]+) out of 5/i); if (m && m[1]) { const val = m[1].includes("out of") ? `${m[1].split(" ")[0]} / 5` : m[1];
        sources.push({
          source: "Letterboxd",
          tag: "LETTERBOXD",
          color: "#00e054",
          score: val,
          extra: "Cinephile Rating"
        });
      }
    }
  }

  if (title) {
    const slug = `${title}${year}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const rtHtml = await safeFetchText(
      `https://www.rottentomatoes.com/m/${encodeURIComponent(slug)}`, {}, 4500 ); if (rtHtml) { const audMatch = rtHtml.match(/"audienceScore":\s*\{"score":"?(\d+)"?/i); if (audMatch && audMatch[1]) { sources.push({ source: "Rotten Tomatoes (Audience)", tag: "RT AUDIENCE", color: "#ff8c24", score: `${audMatch[1]}%`,
          extra: "Audience Score"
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
  const suffix = kind === "movie" ? ` (${year} film)` : kind === "tv" ? " (TV series)" : ""; const candidates = suffix ? [`${title}${suffix}`, title] : [title];  for (const candidate of candidates) { const apiUrl = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
      candidate
    )}&prop=text&format=json&origin=*`;
    const data = await safeFetchJson(apiUrl, {}, 5000);
    const html = data?.parse?.text?.["*"];
    if (html) {
      const cleanText = stripHtml(html);
      const lower = cleanText.toLowerCase();
      return {
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(candidate.replace(/ /g, "_"))}`, summary: cleanText.slice(0, 1200), production: extractTopicWindow(cleanText, lower, [ "production", "filming", "development", "casting" ]), controversies: extractTopicWindow(cleanText, lower, [ "controversy", "controversies", "scandal", "criticism", "backlash" ]), reception: extractTopicWindow(cleanText, lower, [ "reception", "critical response", "box office", "accolades" ]) }; } } return { summary: "", production: "", reception: "", controversies: "", url: "" }; }  function extractTopicWindow(fullText, lowerText, keywords) { for (const kw of keywords) { const idx = lowerText.indexOf(kw); if (idx !== -1) { const start = Math.max(0, idx - 80); return fullText.slice(start, start + 950).trim(); } } return ""; }  async function fetchGoogleNewsRSS(query) { const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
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
      .replace(/<table[\s\S]*?<\/table>/gi, " ")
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
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
