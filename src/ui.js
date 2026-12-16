export function renderAppHtml() {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CineInfo — Movies, TV Schedules, Ratings, Awards & Dossiers</title>
  <style>
    :root, [data-theme="dark"] {
      --bg: #0f1115;
      --surface: #171a21;
      --surface-2: #1f242e;
      --text: #e8ecf2;
      --muted: #9aa3b2;
      --border: #2a303d;
      --accent: #5b8def;
      --accent-soft: rgba(91, 141, 239, 0.14);
      --err: #e05252;
    }
    [data-theme="light"] {
      --bg: #f5f6f8;
      --surface: #ffffff;
      --surface-2: #eef0f4;
      --text: #161920;
      --muted: #555e6e;
      --border: #d9dee7;
      --accent: #2c5cc5;
      --accent-soft: rgba(44, 92, 197, 0.1);
      --err: #c93434;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    button, input, select { font: inherit; color: inherit; }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 10px 16px;
    }
    .topbar-inner {
      max-width: 1320px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .brand {
      font-weight: 700;
      font-size: 1.15rem;
      letter-spacing: -0.02em;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--accent);
      display: inline-block;
    }
    .search-wrap { flex: 1 1 260px; position: relative; }
    .search-input {
      width: 100%;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      outline: none;
    }
    .search-input:focus { border-color: var(--accent); }
    .search-dropdown {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      max-height: 420px;
      overflow-y: auto;
      z-index: 60;
      display: none;
    }
    .search-dropdown.open { display: block; }
    .search-cat {
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      padding: 8px 12px 4px;
      background: var(--surface-2);
    }
    .search-item {
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .search-item:hover { background: var(--accent-soft); }
    .nav-row { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
    .nav-btn {
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 0.9rem;
      color: var(--muted);
      white-space: nowrap;
    }
    .nav-btn.active, .nav-btn:hover {
      color: var(--text);
      background: var(--surface-2);
      border-color: var(--border);
    }
    .theme-btn {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 0.85rem;
    }
    .container { max-width: 1320px; margin: 0 auto; padding: 20px 16px 56px; }
    h2 { font-size: 1.15rem; margin: 24px 0 12px; letter-spacing: -0.01em; }
    h2:first-child { margin-top: 0; }
    .rail {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(150px, 175px);
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 6px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 14px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      transition: border-color 0.15s ease;
    }
    .card:hover { border-color: var(--accent); }
    .poster {
      width: 100%;
      aspect-ratio: 2 / 3;
      object-fit: cover;
      background: var(--surface-2);
      display: block;
    }
    .card-body { padding: 9px 10px; }
    .card-title { font-weight: 600; font-size: 0.92rem; line-height: 1.3; }
    .card-sub { color: var(--muted); font-size: 0.78rem; margin-top: 3px; }
    .pill-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 16px; }
    .pill {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 13px;
      font-size: 0.85rem;
      cursor: pointer;
    }
    .pill.active, .pill:hover {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--text);
    }
    .ratings-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 10px;
      margin: 14px 0;
    }
    .rating-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .rating-src { font-size: 0.76rem; color: var(--muted); }
    .rating-val { font-size: 1.05rem; font-weight: 700; margin-top: 2px; }
    .dossier-section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
      margin-top: 14px;
    }
    .news-item {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 10px;
    }
    .news-meta { font-size: 0.76rem; color: var(--muted); margin-top: 4px; }
    .hero-detail {
      display: grid;
      grid-template-columns: 220px 1fr;
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 720px) {
      .hero-detail { grid-template-columns: 1fr; }
      .hero-detail .poster { max-width: 220px; }
    }
    .video-box {
      position: relative;
      padding-bottom: 56.25%;
      height: 0;
      border-radius: 10px;
      overflow: hidden;
      background: #000;
      margin-top: 10px;
    }
    .video-box iframe {
      position: absolute;
      top: 0; left: 0; width: 100%; height: 100%; border: 0;
    }
    .ep-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 10px;
      cursor: pointer;
    }
    .ep-card:hover { border-color: var(--accent); }
    .muted { color: var(--muted); }
    .status-msg { padding: 24px 0; color: var(--muted); }
    .err-box {
      background: var(--surface);
      border: 1px solid var(--err);
      color: var(--err);
      padding: 14px 16px;
      border-radius: 10px;
      margin: 16px 0;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand" onclick="navigate('home')"><span class="brand-dot"></span>CineInfo</div>
      <nav class="nav-row" id="mainNav">
        <button class="nav-btn active" data-tab="home" onclick="navigate('home')">Home</button>
        <button class="nav-btn" data-tab="schedule" onclick="navigate('schedule')">Schedule</button>
        <button class="nav-btn" data-tab="awards" onclick="navigate('awards')">Awards</button>
        <button class="nav-btn" data-tab="saved" onclick="navigate('saved')">Saved</button>
      </nav>
      <div class="search-wrap">
        <input id="globalSearch" class="search-input" type="search" placeholder="Search movies, TV shows, cast, directors, collections..." autocomplete="off" />
        <div id="searchDropdown" class="search-dropdown"></div>
      </div>
      <button class="theme-btn" id="themeToggle" onclick="toggleTheme()">Light Mode</button>
    </div>
  </header>

  <main class="container" id="appRoot">
    <div class="status-msg">Loading CineInfo...</div>
  </main>

  <script>
    const IMG = "https://image.tmdb.org/t/p/w342";
    const IMG_LG = "https://image.tmdb.org/t/p/w780";
    const state = {
      tab: "home",
      homeData: null,
      awardCircuit: "oscars",
      saved: JSON.parse(localStorage.getItem("cineinfo_saved") || "[]")
    };

    function setTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem("cineinfo_theme", theme);
      document.getElementById("themeToggle").textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
    }

    function toggleTheme() {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      setTheme(cur === "dark" ? "light" : "dark");
    }

    setTheme(localStorage.getItem("cineinfo_theme") || "dark");

    function setActiveNav(tab) {
      document.querySelectorAll("#mainNav .nav-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === tab);
      });
    }

    function saveItem(item) {
      const exists = state.saved.some((x) => x.key === item.key);
      if (!exists) {
        state.saved.unshift(item);
        localStorage.setItem("cineinfo_saved", JSON.stringify(state.saved));
      }
    }

    function removeSaved(key) {
      state.saved = state.saved.filter((x) => x.key !== key);
      localStorage.setItem("cineinfo_saved", JSON.stringify(state.saved));
      if (state.tab === "saved") renderSaved();
    }

    async function api(path) {
      const r = await fetch(path);
      const data = await r.json();
      if (!r.ok || data?.error) {
        throw new Error(data?.error || "HTTP " + r.status);
      }
      return data;
    }

    function showErr(err) {
      document.getElementById("appRoot").innerHTML = \`
        <div class="err-box">
          <strong>API Error:</strong> \${esc(err?.message || String(err))}
        </div>
      \`;
    }

    function navigate(tab) {
      state.tab = tab;
      setActiveNav(tab);
      if (tab === "home") renderHome();
      else if (tab === "schedule") renderSchedule();
      else if (tab === "awards") renderAwards(state.awardCircuit);
      else if (tab === "saved") renderSaved();
    }

    function mediaCard(item, forcedType) {
      const type = forcedType || item.media_type || (item.title ? "movie" : "tv");
      const title = item.title || item.name || "Untitled";
      const date = (item.release_date || item.first_air_date || "").slice(0, 4);
      const score = item.vote_average ? "TMDb " + item.vote_average.toFixed(1) : "";
      const img = item.poster_path ? IMG + item.poster_path : "";
      return \`
        <div class="card" onclick="openTitle('\${type}', \${item.id})">
          \${img ? \`<img class="poster" loading="lazy" src="\${img}" alt="\${esc(title)}" />\` : \`<div class="poster"></div>\`}
          <div class="card-body">
            <div class="card-title">\${esc(title)}</div>
            <div class="card-sub">\${[date, score].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      \`;
    }

    function renderNewsList(items) {
      if (!items || !items.length) return \`<p class="muted">No recent wire items available.</p>\`;
      return items.map((n) => \`
        <div class="news-item">
          <a href="\${esc(n.link)}" target="_blank" rel="noopener noreferrer"><strong>\${esc(n.title)}</strong></a>
          <div class="news-meta">\${esc(n.source || "")}\${n.pubDate ? " · " + esc(n.pubDate) : ""}</div>
        </div>
      \`).join("");
    }

    async function renderHome() {
      const root = document.getElementById("appRoot");
      try {
        if (!state.homeData) {
          root.innerHTML = \`<div class="status-msg">Fetching charts, schedules, and cinema/TV news...</div>\`;
          state.homeData = await api("/api/home");
        }
        const d = state.homeData;
        const circuits = [
          ["oscars", "Oscars"],
          ["baftas", "BAFTAs"],
          ["golden-globes", "Golden Globes"],
          ["emmys", "Emmys"],
          ["grammys", "Grammys"],
          ["cannes", "Cannes"]
        ];

        root.innerHTML = \`
          <h2>Awards Hubs</h2>
          <div class="pill-row">
            \${circuits.map(([id, label]) => \`<button class="pill" onclick="state.awardCircuit='\${id}'; navigate('awards')">\${label}</button>\`).join("")}
          </div>

          <h2>Top 10 Trending Movies</h2>
          <div class="rail">\${(d.top10Movies || []).map((m) => mediaCard(m, "movie")).join("")}</div>

          <h2>Top 10 Trending TV Shows</h2>
          <div class="rail">\${(d.top10Tv || []).map((t) => mediaCard(t, "tv")).join("")}</div>

          <h2>Airing Today & Upcoming Episodes</h2>
          <div class="grid">
            \${(d.todayEpisodes || []).slice(0, 8).map((ep) => \`
              <div class="card" onclick="navigate('schedule')">
                <div class="card-body">
                  <div class="card-title">\${esc(ep.showName)}</div>
                  <div class="card-sub">S\${ep.season || "?"}E\${ep.number || "?"} · \${esc(ep.episodeName || "")}</div>
                  <div class="card-sub">\${esc(ep.network)} · \${esc(ep.airtime)}</div>
                </div>
              </div>
            \`).join("")}
          </div>

          <h2>Latest Cinema & TV News</h2>
          \${renderNewsList((d.news || []).slice(0, 12))}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function renderSchedule() {
      const root = document.getElementById("appRoot");
      try {
        root.innerHTML = \`<div class="status-msg">Loading episode and theatrical release schedule...</div>\`;
        if (!state.homeData) state.homeData = await api("/api/home");
        const d = state.homeData;

        root.innerHTML = \`
          <h2>Today's TV Episode Schedule</h2>
          \${(d.todayEpisodes || []).map((ep) => \`
            <div class="news-item">
              <strong>\${esc(ep.showName)}</strong> — S\${ep.season || "?"}E\${ep.number || "?"}: \${esc(ep.episodeName || "")}
              <div class="news-meta">\${esc(ep.network)} · Airdate: \${esc(ep.airdate)} · Time: \${esc(ep.airtime)}</div>
              \${ep.summary ? \`<div class="card-sub">\${esc(ep.summary)}</div>\` : ""}
            </div>
          \`).join("")}

          <h2>Upcoming Theatrical Releases</h2>
          <div class="grid">\${(d.upcomingMovies || []).map((m) => mediaCard(m, "movie")).join("")}</div>

          <h2>Currently On-The-Air Series</h2>
          <div class="grid">\${(d.onTheAirTv || []).map((t) => mediaCard(t, "tv")).join("")}</div>
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function renderAwards(circuit) {
      state.awardCircuit = circuit;
      const root = document.getElementById("appRoot");
      try {
        root.innerHTML = \`<div class="status-msg">Loading award hub news and featured titles...</div>\`;
        const data = await api("/api/awards/" + encodeURIComponent(circuit));
        const circuits = [
          ["oscars", "Oscars"],
          ["baftas", "BAFTAs"],
          ["golden-globes", "Golden Globes"],
          ["emmys", "Emmys"],
          ["grammys", "Grammys"],
          ["cannes", "Cannes"]
        ];

        root.innerHTML = \`
          <h2>Awards Hubs</h2>
          <div class="pill-row">
            \${circuits.map(([id, label]) => \`<button class="pill \${id === circuit ? "active" : ""}" onclick="renderAwards('\${id}')">\${label}</button>\`).join("")}
          </div>
          <h2>\${esc(data.title || "Awards")} — Featured Films</h2>
          <div class="rail">\${(data.featuredMovies || []).map((m) => mediaCard(m, "movie")).join("")}</div>
          <h2>\${esc(data.title || "Awards")} — Featured Series</h2>
          <div class="rail">\${(data.featuredTv || []).map((t) => mediaCard(t, "tv")).join("")}</div>
          <h2>\${esc(data.title || "Awards")} — Latest News</h2>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function openTitle(mediaType, id) {
      const root = document.getElementById("appRoot");
      try {
        root.innerHTML = \`<div class="status-msg">Loading ratings, trailer, behind-the-scenes, controversies, and articles...</div>\`;
        const data = await api(\`/api/title/\${mediaType}/\${id}\`);
        if (!data.details) {
          root.innerHTML = \`<div class="status-msg">Could not load title details.</div>\`;
          return;
        }

        const d = data.details;
        const title = d.title || d.name;
        const poster = d.poster_path ? IMG_LG + d.poster_path : "";
        const trailer = (data.videos || []).find((v) => v.type === "Trailer") || (data.videos || [])[0];
        const cast = (d.credits?.cast || []).slice(0, 12);
        const seasons = mediaType === "tv" ? (d.seasons || []) : [];

        saveItem({
          key: mediaType + ":" + id,
          mediaType,
          id,
          title,
          poster_path: d.poster_path,
          vote_average: d.vote_average
        });

        root.innerHTML = \`
          <div class="hero-detail">
            <div>\${poster ? \`<img class="poster" src="\${poster}" alt="\${esc(title)}" />\` : ""}</div>
            <div>
              <h2 style="margin-top:0">\${esc(title)}</h2>
              <p class="muted">\${esc((d.release_date || d.first_air_date || ""))} · \${esc((d.genres || []).map((g) => g.name).join(", "))}</p>
              <p>\${esc(d.overview || "")}</p>
              \${data.ratings?.awardsSummary ? \`<p><strong>Awards:</strong> \${esc(data.ratings.awardsSummary)}</p>\` : ""}
              \${data.ratings?.boxOffice ? \`<p><strong>Box Office:</strong> \${esc(data.ratings.boxOffice)}</p>\` : ""}
            </div>
          </div>

          <h2>Ratings Across Platforms</h2>
          <div class="ratings-grid">
            \${(data.ratings?.sources || []).map((s) => \`
              <div class="rating-box">
                <div class="rating-src">\${esc(s.source)}</div>
                <div class="rating-val">\${esc(s.score)}</div>
                \${s.extra ? \`<div class="card-sub">\${esc(s.extra)}</div>\` : ""}
              </div>
            \`).join("")}
          </div>

          \${trailer ? \`
            <h2>Trailer & Clips</h2>
            <div class="dossier-section">
              <div><strong>\${esc(trailer.name)}</strong></div>
              <div class="video-box">
                <iframe src="https://www.youtube-nocookie.com/embed/\${encodeURIComponent(trailer.key)}" allowfullscreen loading="lazy"></iframe>
              </div>
            </div>
          \` : ""}

          \${seasons.length ? \`
            <h2>Seasons & Episodes</h2>
            <div class="pill-row">
              \${seasons.map((s) => \`<button class="pill" onclick="openSeason(\${id}, \${s.season_number})">\${esc(s.name)} (\${s.episode_count} eps)</button>\`).join("")}
            </div>
            <div id="seasonEpisodes"></div>
          \` : ""}

          <h2>Cast</h2>
          <div class="rail">
            \${cast.map((c) => \`
              <div class="card" onclick="openPerson(\${c.id})">
                \${c.profile_path ? \`<img class="poster" loading="lazy" src="\${IMG + c.profile_path}" alt="\${esc(c.name)}" />\` : \`<div class="poster"></div>\`}
                <div class="card-body">
                  <div class="card-title">\${esc(c.name)}</div>
                  <div class="card-sub">\${esc(c.character || "")}</div>
                </div>
              </div>
            \`).join("")}
          </div>

          <h2>Making-Of, Trivia, Scandals & Reception</h2>
          \${data.wiki?.production ? \`<div class="dossier-section"><strong>Production & Behind the Scenes</strong><p>\${esc(data.wiki.production)}</p></div>\` : ""}
          \${data.wiki?.controversies ? \`<div class="dossier-section"><strong>Controversies & Scandals</strong><p>\${esc(data.wiki.controversies)}</p></div>\` : ""}
          \${data.wiki?.reception ? \`<div class="dossier-section"><strong>Reception & Box Office Notes</strong><p>\${esc(data.wiki.reception)}</p></div>\` : ""}
          \${!data.wiki?.production && !data.wiki?.controversies && data.wiki?.summary ? \`<div class="dossier-section"><strong>Background & Trivia</strong><p>\${esc(data.wiki.summary)}</p></div>\` : ""}

          \${data.collection?.parts?.length ? \`
            <h2>Collection / Franchise: \${esc(data.collection.name)}</h2>
            <div class="rail">\${data.collection.parts.map((p) => mediaCard(p, "movie")).join("")}</div>
          \` : ""}

          <h2>Articles & Coverage About \${esc(title)}</h2>
          \${renderNewsList(data.news || [])}
        \`;

        if (seasons.length) {
          const firstSeason = seasons.find((s) => s.season_number > 0) || seasons[0];
          openSeason(id, firstSeason.season_number);
        }
      } catch (err) {
        showErr(err);
      }
    }

    async function openSeason(tvId, seasonNumber) {
      const target = document.getElementById("seasonEpisodes");
      if (!target) return;
      try {
        target.innerHTML = \`<div class="status-msg">Loading Season \${seasonNumber} episodes...</div>\`;
        const data = await api(\`/api/tv/\${tvId}/season/\${seasonNumber}\`);
        const eps = data.season?.episodes || [];
        target.innerHTML = eps.map((ep) => \`
          <div class="ep-card" onclick="openEpisode(\${tvId}, \${seasonNumber}, \${ep.episode_number})">
            <div><strong>E\${ep.episode_number}: \${esc(ep.name)}</strong> <span class="muted">(\${esc(ep.air_date || "TBA")})</span></div>
            <div class="card-sub">\${esc(ep.overview || "")}</div>
          </div>
        \`).join("");
      } catch (err) {
        target.innerHTML = \`<div class="err-box">\${esc(err.message)}</div>\`;
      }
    }

    async function openEpisode(tvId, seasonNumber, episodeNumber) {
      const root = document.getElementById("appRoot");
      try {
        root.innerHTML = \`<div class="status-msg">Loading episode dossier, trivia, and news...</div>\`;
        const data = await api(\`/api/tv/\${tvId}/season/\${seasonNumber}/episode/\${episodeNumber}\`);
        const ep = data.episode;
        const show = data.show;
        root.innerHTML = \`
          <button class="pill" onclick="openTitle('tv', \${tvId})">← Back to \${esc(show?.name || "Show")}</button>
          <h2>\${esc(show?.name || "")} — S\${seasonNumber}E\${episodeNumber}: \${esc(ep?.name || "")}</h2>
          <div class="dossier-section">
            <p class="muted">Air Date: \${esc(ep?.air_date || "Upcoming / TBA")} · Rating: \${ep?.vote_average ? ep.vote_average.toFixed(1) + "/10" : "N/A"}</p>
            <p>\${esc(ep?.overview || "")}</p>
          </div>
          \${data.wiki?.production || data.wiki?.controversies || data.wiki?.summary ? \`
            <div class="dossier-section">
              <strong>Behind the Scenes, Trivia & Notes</strong>
              <p>\${esc(data.wiki.production || data.wiki.controversies || data.wiki.summary)}</p>
            </div>
          \` : ""}
          <h2>Episode Coverage & News</h2>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function openPerson(personId) {
      const root = document.getElementById("appRoot");
      try {
        root.innerHTML = \`<div class="status-msg">Loading person profile and filmography...</div>\`;
        const data = await api(\`/api/person/\${personId}\`);
        const p = data.person;
        const credits = (p?.combined_credits?.cast || p?.combined_credits?.crew || []).slice(0, 20);
        root.innerHTML = \`
          <h2>\${esc(p?.name || "Person")}</h2>
          <div class="dossier-section"><p>\${esc(p?.biography || data.wiki?.summary || "No biography available.")}</p></div>
          <h2>Credits</h2>
          <div class="rail">\${credits.map((c) => mediaCard(c, c.media_type)).join("")}</div>
          <h2>Recent News</h2>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    function renderSaved() {
      const root = document.getElementById("appRoot");
      root.innerHTML = \`
        <h2>Saved / Viewed Titles (\${state.saved.length})</h2>
        \${state.saved.length ? \`
          <div class="grid">
            \${state.saved.map((item) => \`
              <div class="card">
                <div onclick="openTitle('\${item.mediaType}', \${item.id})">
                  \${item.poster_path ? \`<img class="poster" loading="lazy" src="\${IMG + item.poster_path}" alt="\${esc(item.title)}" />\` : \`<div class="poster"></div>\`}
                  <div class="card-body">
                    <div class="card-title">\${esc(item.title)}</div>
                  </div>
                </div>
                <div class="card-body" style="padding-top:0">
                  <button class="pill" onclick="removeSaved('\${esc(item.key)}')">Remove</button>
                </div>
              </div>
            \`).join("")}
          </div>
        \` : \`<p class="muted">Titles you view or save will appear here.</p>\`}
      \`;
    }

    let searchTimer;
    const searchInput = document.getElementById("globalSearch");
    const searchDropdown = document.getElementById("searchDropdown");

    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      const q = searchInput.value.trim();
      if (!q) {
        searchDropdown.classList.remove("open");
        return;
      }
      searchTimer = setTimeout(async () => {
        try {
          const res = await api("/api/search?q=" + encodeURIComponent(q));
          let html = "";
          const addGroup = (label, items, fn) => {
            if (!items || !items.length) return;
            html += \`<div class="search-cat">\${label}</div>\`;
            html += items.slice(0, 5).map(fn).join("");
          };
          addGroup("Movies", res.movies, (m) => \`
            <div class="search-item" onclick="closeSearch(); openTitle('movie', \${m.id})">
              <span>\${esc(m.title)}</span><span class="muted">\${(m.release_date || "").slice(0, 4)}</span>
            </div>
          \`);
          addGroup("TV Shows", res.tv, (t) => \`
            <div class="search-item" onclick="closeSearch(); openTitle('tv', \${t.id})">
              <span>\${esc(t.name)}</span><span class="muted">\${(t.first_air_date || "").slice(0, 4)}</span>
            </div>
          \`);
          addGroup("People", res.people, (p) => \`
            <div class="search-item" onclick="closeSearch(); openPerson(\${p.id})">
              <span>\${esc(p.name)}</span><span class="muted">\${esc(p.known_for_department || "")}</span>
            </div>
          \`);
          searchDropdown.innerHTML = html || \`<div class="search-item"><span class="muted">No matches</span></div>\`;
          searchDropdown.classList.add("open");
        } catch (err) {
          searchDropdown.innerHTML = \`<div class="search-item"><span style="color:var(--err)">\${esc(err.message)}</span></div>\`;
          searchDropdown.classList.add("open");
        }
      }, 220);
    });

    function closeSearch() {
      searchDropdown.classList.remove("open");
    }

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-wrap")) closeSearch();
    });

    function esc(s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    renderHome();
  </script>
</body>
</html>`;
}
