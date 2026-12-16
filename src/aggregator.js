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
  const kvKey = `ci:v2:${keyUrl.replace(/^https?:\/\/[^/]+/, "")}`;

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

async function safeFetchText(url, headers = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "CineInfoBot/2.0 (Cloudflare Worker)",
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
  const tmdbKey = getTmdbKey(env);

  return cachedJson(req, env, `${origin}/__cache/home`, 21600, async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [
      trendingMovies,
      trendingTv,
      nowPlaying,
      upcomingMovies,
      onTheAirTv,
      tvmazeSchedule,
      cinemaNews,
      tvNews
    ] = await Promise.all([
      safeFetchJson(tmdbUrl("/trending/movie/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/trending/tv/day", tmdbKey)),
      safeFetchJson(tmdbUrl("/movie/now_playing", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/movie/upcoming", tmdbKey, { page: 1 })),
      safeFetchJson(tmdbUrl("/tv/on_the_air", tmdbKey, { page: 1 })),
      safeFetchJson(`${TVMAZE_BASE}/schedule?date=${today}`),
      fetchGoogleNewsRSS("cinema OR movie OR box office OR film festival"),
      fetchGoogleNewsRSS("TV series OR streaming show OR season premiere")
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
      image: ep.show?.image?.medium || "",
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
        image: "",
        summary: show.overview || ""
      }));
    }

    const spotlight = (trendingMovies?.results || []).find((m) => m.backdrop_path) || null;

    return {
      spotlight,
      top10Movies: (trendingMovies?.results || []).slice(0, 10),
      top10Tv: (trendingTv?.results || []).slice(0, 10),
      inTheaters: (nowPlaying?.results || []).slice(0, 12),
      upcomingMovies: (upcomingMovies?.results || []).slice(0, 16),
      onTheAirTv: (onTheAirTv?.results || []).slice(0, 16),
      todayEpisodes: episodes,
      news: mergeAndSortNews([...cinemaNews, ...tvNews]).slice(0, 32)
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

const AWARDS_CATALOG = {
  oscars: {
    name: "Academy Awards (Oscars)",
    badge: "98th Ceremony · Dolby Theatre",
    accent: "#d4af37",
    tagline: "Motion Picture Arts & Sciences — Best Picture, Directing, Acting & Craft",
    query: "Oscars OR Academy Awards Best Picture winners nominees",
    years: {
      "2026": {
        highlights: [
          { category: "Best Picture & Director", winner: "One Battle After Another (Paul Thomas Anderson)", status: "Winner · 6 Oscars" },
          { category: "Most Nominated (16 Noms)", winner: "Sinners (Ryan Coogler)", status: "Best Original Screenplay & Score" },
          { category: "Best Actress", winner: "Jessie Buckley — Hamnet", status: "Winner" },
          { category: "Best Costume & Makeup", winner: "Frankenstein (Guillermo del Toro)", status: "2 Wins" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Picture Winner" },
          { q: "Sinners", y: 2025, type: "movie", award: "16 Nominations · Best Score" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Best Actress Winner" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "9 Nominations · 2 Wins" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "9 Nominations" },
          { q: "Bugonia", y: 2025, type: "movie", award: "Best Picture Nominee" },
          { q: "Train Dreams", y: 2025, type: "movie", award: "Best Picture Nominee" },
          { q: "F1", y: 2025, type: "movie", award: "4 Nominations" },
          { q: "The Secret Agent", y: 2025, type: "movie", award: "Best Picture Nominee" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Picture & Director", winner: "Anora (Sean Baker)", status: "Winner · 5 Oscars" },
          { category: "Best Actor & Cinematography", winner: "Adrien Brody — The Brutalist", status: "3 Wins" },
          { category: "Best Adapted Screenplay", winner: "Conclave", status: "Winner" },
          { category: "Best International Feature", winner: "I'm Still Here", status: "Winner" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Best Picture Winner" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "3 Oscars · Best Actor" },
          { q: "Conclave", y: 2024, type: "movie", award: "Best Adapted Screenplay" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Best Visual Effects & Sound" },
          { q: "Wicked", y: 2024, type: "movie", award: "Best Costume & Production Design" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Makeup & Hairstyling" },
          { q: "A Complete Unknown", y: 2024, type: "movie", award: "8 Nominations" },
          { q: "Emilia Pérez", y: 2024, type: "movie", award: "13 Nominations" }
        ]
      }
    }
  },
  baftas: {
    name: "BAFTA Film & TV Awards",
    badge: "79th EE BAFTA Film Awards · Royal Festival Hall",
    accent: "#c59b27",
    tagline: "British Academy of Film and Television Arts — British & International Excellence",
    query: "BAFTA awards film television winners nominees",
    years: {
      "2026": {
        highlights: [
          { category: "Best Film & Director", winner: "One Battle After Another (Paul Thomas Anderson)", status: "6 BAFTA Wins" },
          { category: "Outstanding British Film", winner: "Hamnet (Chloé Zhao)", status: "Winner" },
          { category: "Best Leading Actor", winner: "Robert Aramayo — I Swear", status: "Winner" },
          { category: "Best Animated Film", winner: "Zootopia 2", status: "Winner" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Best Film · 6 Wins" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Outstanding British Film" },
          { q: "Sinners", y: 2025, type: "movie", award: "13 Nominations · Best Score" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "11 Nominations" },
          { q: "Frankenstein", y: 2025, type: "movie", award: "8 Nominations · 3 Craft Wins" },
          { q: "Sentimental Value", y: 2025, type: "movie", award: "Best Film Not in English" },
          { q: "Bugonia", y: 2025, type: "movie", award: "5 Nominations" },
          { q: "Zootopia 2", y: 2025, type: "movie", award: "Best Animated Film" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Film & British Film", winner: "Conclave", status: "4 BAFTA Wins" },
          { category: "Best Director & Actor", winner: "Brady Corbet & Adrien Brody — The Brutalist", status: "4 BAFTA Wins" },
          { category: "Best Actress", winner: "Mikey Madison — Anora", status: "Winner" },
          { category: "Best Animated Film", winner: "Wallace & Gromit: Vengeance Most Fowl", status: "Winner" }
        ],
        titles: [
          { q: "Conclave", y: 2024, type: "movie", award: "Best Film Winner" },
          { q: "The Brutalist", y: 2024, type: "movie", award: "4 BAFTAs" },
          { q: "Anora", y: 2024, type: "movie", award: "Best Actress Winner" },
          { q: "Kneecap", y: 2024, type: "movie", award: "Outstanding Debut" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Sound & VFX Winner" },
          { q: "All We Imagine as Light", y: 2024, type: "movie", award: "Nominee" }
        ]
      }
    }
  },
  "golden-globes": {
    name: "Golden Globe Awards",
    badge: "83rd Annual Ceremony · Beverly Hilton",
    accent: "#e2b857",
    tagline: "Hollywood Foreign Press — Motion Picture Drama, Musical/Comedy & Television",
    query: "Golden Globes winners nominees motion picture television",
    years: {
      "2026": {
        highlights: [
          { category: "Motion Picture — Drama", winner: "Hamnet / Sinners Contenders", status: "Drama Slate" },
          { category: "Motion Picture — Musical or Comedy", winner: "One Battle After Another / Marty Supreme", status: "Comedy/Musical Slate" },
          { category: "Television — Drama Series", winner: "Severance / The Pitt / The White Lotus", status: "TV Drama" },
          { category: "Television — Musical or Comedy", winner: "The Bear / Hacks / The Studio", status: "TV Comedy" }
        ],
        titles: [
          { q: "One Battle After Another", y: 2025, type: "movie", award: "Musical/Comedy Frontrunner" },
          { q: "Sinners", y: 2025, type: "movie", award: "Drama Contender" },
          { q: "Hamnet", y: 2025, type: "movie", award: "Drama Contender" },
          { q: "Marty Supreme", y: 2025, type: "movie", award: "Musical/Comedy" },
          { q: "The Studio", y: 2025, type: "tv", award: "TV Comedy Contender" },
          { q: "Severance", y: 2022, type: "tv", award: "TV Drama Contender" },
          { q: "The White Lotus", y: 2021, type: "tv", award: "TV Drama Contender" },
          { q: "Hacks", y: 2021, type: "tv", award: "TV Comedy Winner" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Motion Picture — Drama", winner: "The Brutalist", status: "Winner" },
          { category: "Best Motion Picture — Musical/Comedy", winner: "Emilia Pérez", status: "Winner" },
          { category: "Best TV Series — Drama", winner: "Shōgun", status: "4 Globe Wins" },
          { category: "Best TV Series — Musical/Comedy", winner: "Hacks", status: "Winner" }
        ],
        titles: [
          { q: "The Brutalist", y: 2024, type: "movie", award: "Best Drama Picture" },
          { q: "Shōgun", y: 2024, type: "tv", award: "Best TV Drama" },
          { q: "Hacks", y: 2021, type: "tv", award: "Best TV Comedy" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Best Limited Series" },
          { q: "Flow", y: 2024, type: "movie", award: "Best Animated Film" },
          { q: "Challengers", y: 2024, type: "movie", award: "Best Original Score" }
        ]
      }
    }
  },
  emmys: {
    name: "Primetime Emmy Awards",
    badge: "Television Academy · Peacock Theater",
    accent: "#d99b26",
    tagline: "Primetime Television Excellence — Drama, Comedy, Limited Series & Craft",
    query: "Emmy awards outstanding drama comedy limited series winners",
    years: {
      "2026": {
        highlights: [
          { category: "Outstanding Comedy Series", winner: "The Bear / Hacks / Abbott Elementary / Nobody Wants This", status: "2026 Nominees" },
          { category: "Outstanding Drama Series", winner: "Severance / The Last of Us / The White Lotus", status: "2026 Contenders" },
          { category: "Outstanding Limited Series", winner: "Adolescence / Monsters", status: "2026 Contenders" },
          { category: "Comedy Standout", winner: "Only Murders in the Building / Margo's Got Money Troubles", status: "2026 Slate" }
        ],
        titles: [
          { q: "The Bear", y: 2022, type: "tv", award: "Outstanding Comedy Nominee" },
          { q: "Hacks", y: 2021, type: "tv", award: "Outstanding Comedy Nominee" },
          { q: "Abbott Elementary", y: 2021, type: "tv", award: "Outstanding Comedy Nominee" },
          { q: "Nobody Wants This", y: 2024, type: "tv", award: "Outstanding Comedy Nominee" },
          { q: "Only Murders in the Building", y: 2021, type: "tv", award: "Outstanding Comedy Nominee" },
          { q: "Severance", y: 2022, type: "tv", award: "Drama Contender" },
          { q: "The Studio", y: 2025, type: "tv", award: "Comedy Contender" },
          { q: "The Pitt", y: 2025, type: "tv", award: "Drama Contender" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Outstanding Drama Series", winner: "Shōgun", status: "18 Emmy Wins (Record)" },
          { category: "Outstanding Comedy Series", winner: "Hacks", status: "Winner" },
          { category: "Outstanding Limited Series", winner: "Baby Reindeer", status: "Winner" },
          { category: "Lead Actor in a Comedy", winner: "Jeremy Allen White — The Bear", status: "Winner" }
        ],
        titles: [
          { q: "Shōgun", y: 2024, type: "tv", award: "Outstanding Drama Series" },
          { q: "Hacks", y: 2021, type: "tv", award: "Outstanding Comedy Series" },
          { q: "Baby Reindeer", y: 2024, type: "tv", award: "Outstanding Limited Series" },
          { q: "The Bear", y: 2022, type: "tv", award: "11 Emmy Wins" },
          { q: "Fallout", y: 2024, type: "tv", award: "16 Nominations" },
          { q: "Ripley", y: 2024, type: "tv", award: "Best Directing Limited Series" }
        ]
      }
    }
  },
  grammys: {
    name: "Grammy Awards — Visual Media & Score",
    badge: "Recording Academy · Soundtracks, Scores & Music Films",
    accent: "#c9963b",
    tagline: "Best Score Soundtrack for Visual Media, Compilation Soundtrack & Music Film",
    query: "Grammy awards score soundtrack visual media film music winners",
    years: {
      "2026": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Sinners (Ludwig Göransson) / Dune: Part Two (Hans Zimmer)", status: "Score Spotlight" },
          { category: "Best Compilation Soundtrack", winner: "Wicked / A Complete Unknown / F1", status: "Soundtrack Spotlight" },
          { category: "Best Song Written for Visual Media", winner: "Original Film & Series Anthems", status: "Visual Media" },
          { category: "Best Music Film", winner: "Concert & Documentary Features", status: "Music Film" }
        ],
        titles: [
          { q: "Sinners", y: 2025, type: "movie", award: "Ludwig Göransson Score" },
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Hans Zimmer Score" },
          { q: "Wicked", y: 2024, type: "movie", award: "Soundtrack Phenomenon" },
          { q: "A Complete Unknown", y: 2024, type: "movie", award: "Compilation Soundtrack" },
          { q: "Challengers", y: 2024, type: "movie", award: "Trent Reznor & Atticus Ross" },
          { q: "The Wild Robot", y: 2024, type: "movie", award: "Kris Bowers Score" }
        ]
      },
      "2025": {
        highlights: [
          { category: "Best Score Soundtrack (Visual Media)", winner: "Dune: Part Two — Hans Zimmer", status: "Winner" },
          { category: "Best Compilation Soundtrack", winner: "Maestro — Bradley Cooper & Yannick Nézet-Séguin", status: "Winner" },
          { category: "Best Song Written for Visual Media", winner: "It Never Went Away — American Symphony", status: "Winner" },
          { category: "Best Music Film", winner: "American Symphony", status: "Winner" }
        ],
        titles: [
          { q: "Dune: Part Two", y: 2024, type: "movie", award: "Best Score Soundtrack" },
          { q: "Maestro", y: 2023, type: "movie", award: "Best Compilation Soundtrack" },
          { q: "American Symphony", y: 2023, type: "movie", award: "Best Music Film" },
          { q: "Oppenheimer", y: 2023, type: "movie", award: "Ludwig Göransson Score" },
          { q: "Barbie", y: 2023, type: "movie", award: "Grammy Winning Soundtrack" }
        ]
      }
    }
  },
  cannes: {
    name: "Cannes Film Festival",
    badge: "Festival de Cannes · Palais des Festivals",
    accent: "#b84a4a",
    tagline: "Palme d'Or, Grand Prix, Jury Prize & Un Certain Regard World Premieres",
    query: "Cannes Film Festival Palme d'Or Grand Prix winners lineup",
    years: {
      "2026": {
        highlights: [
          { category: "Palme d'Or Winner", winner: "It Was Just an Accident (Jafar Panahi)", status: "Palme d'Or" },
          { category: "Grand Prix", winner: "Sentimental Value (Joachim Trier)", status: "Grand Prix" },
          { category: "Best Director & Actor", winner: "The Secret Agent (Kleber Mendonça Filho & Wagner Moura)", status: "Double Winner" },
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
          { category: "Jury Prize", winner: "Emilia Pérez (Jacques Audiard)", status: "Jury Prize" },
          { category: "Best Director", winner: "Miguel Gomes — Grand Tour", status: "Best Director" }
        ],
        titles: [
          { q: "Anora", y: 2024, type: "movie", award: "Palme d'Or Winner" },
          { q: "All We Imagine as Light", y: 2024, type: "movie", award: "Grand Prix Winner" },
          { q: "Emilia Pérez", y: 2024, type: "movie", award: "Jury Prize & Ensemble" },
          { q: "The Substance", y: 2024, type: "movie", award: "Best Screenplay" },
          { q: "The Seed of the Sacred Fig", y: 2024, type: "movie", award: "Special Jury Prize" },
          { q: "Parthenope", y: 2024, type: "movie", award: "In Competition" }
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
    const [news, resolvedRaw] = await Promise.all([
      fetchGoogleNewsRSS(cfg.query),
      Promise.all(yearData.titles.map((t) => resolveAwardEntry(t, tmdbKey)))
    ]);

    const resolvedTitles = resolvedRaw.filter(Boolean);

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
      news: news.slice(0, 18)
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
