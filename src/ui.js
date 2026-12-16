export function renderAppHtml() {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CineInfo — Box Office, Ratings, Episode Dossiers & Awards</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root, [data-theme="dark"] {
      --bg: #0c0e13;
      --surface: #141720;
      --surface-2: #1c202c;
      --text: #eef1f7;
      --muted: #939db0;
      --border: rgba(255, 255, 255, 0.09);
      --accent: #e0a943;
      --accent-ink: #12100b;
      --accent-soft: rgba(224, 169, 67, 0.14);
      --hero-grad: linear-gradient(90deg, #0c0e13 0%, rgba(12, 14, 19, 0.88) 46%, rgba(12, 14, 19, 0.25) 100%);
      --hero-bottom: linear-gradient(180deg, rgba(12, 14, 19, 0) 55%, #0c0e13 100%);
      --err: #e05a5a;
    }
    [data-theme="light"] {
      --bg: #f4f2ed;
      --surface: #ffffff;
      --surface-2: #ece9e1;
      --text: #15171c;
      --muted: #5a606e;
      --border: rgba(21, 23, 28, 0.11);
      --accent: #b87d19;
      --accent-ink: #ffffff;
      --accent-soft: rgba(184, 125, 25, 0.12);
      --hero-grad: linear-gradient(90deg, #f4f2ed 0%, rgba(244, 242, 237, 0.92) 48%, rgba(244, 242, 237, 0.35) 100%);
      --hero-bottom: linear-gradient(180deg, rgba(244, 242, 237, 0) 55%, #f4f2ed 100%);
      --err: #c43636;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    h1, h2, h3, .serif { font-family: "Fraunces", Georgia, serif; letter-spacing: -0.02em; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    button, input { font: inherit; color: inherit; }

    /* Centered Cinema Reel Loader */
    .center-loader {
      position: fixed;
      inset: 0;
      z-index: 80;
      background: rgba(12, 14, 19, 0.72);
      backdrop-filter: blur(6px);
      display: none;
      place-items: center;
    }
    [data-theme="light"] .center-loader { background: rgba(244, 242, 237, 0.78); }
    .center-loader.active { display: grid; }
    .loader-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 26px 34px;
      border-radius: 18px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.4);
    }
    .reel-spinner {
      width: 54px;
      height: 54px;
      border-radius: 50%;
      border: 4px solid var(--accent);
      position: relative;
      animation: spinReel 1.15s linear infinite;
    }
    .reel-spinner::before, .reel-spinner::after {
      content: "";
      position: absolute;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
      top: 50%;
      transform: translateY(-50%);
    }
    .reel-spinner::before { left: 7px; }
    .reel-spinner::after { right: 7px; }
    @keyframes spinReel {
      to { transform: rotate(360deg); }
    }
    .loader-label {
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--muted);
      letter-spacing: 0.02em;
    }

    /* Header */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: rgba(12, 14, 19, 0.88);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
      padding: 10px 18px;
    }
    [data-theme="light"] .topbar { background: rgba(244, 242, 237, 0.92); }
    .topbar-inner {
      max-width: 1360px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
    }
    .brand {
      font-family: "Fraunces", Georgia, serif;
      font-weight: 700;
      font-size: 1.3rem;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .brand-mark {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      background: var(--accent);
      color: var(--accent-ink);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-weight: 800;
      font-size: 0.78rem;
    }
    .nav-row { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
    .nav-btn {
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 6px 12px;
      cursor: pointer;
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--muted);
      white-space: nowrap;
    }
    .nav-btn.active, .nav-btn:hover {
      color: var(--text);
      background: var(--surface-2);
      border-color: var(--border);
    }
    .search-wrap { flex: 1 1 280px; position: relative; }
    .search-input {
      width: 100%;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      outline: none;
      font-size: 0.9rem;
    }
    .search-input:focus { border-color: var(--accent); background: var(--surface); }
    .search-dropdown {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      right: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      max-height: 460px;
      overflow-y: auto;
      z-index: 60;
      display: none;
      box-shadow: 0 18px 40px rgba(0,0,0,0.45);
    }
    .search-dropdown.open { display: block; }
    .search-cat {
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--accent);
      padding: 8px 14px 4px;
      background: var(--surface-2);
    }
    .search-item {
      padding: 8px 14px;
      border-bottom: 1px solid var(--border);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .search-item:hover { background: var(--accent-soft); }
    .search-thumb {
      width: 36px;
      height: 52px;
      border-radius: 6px;
      object-fit: cover;
      background: var(--surface-2);
      flex-shrink: 0;
    }
    .search-meta { flex: 1; min-width: 0; }
    .search-title { font-weight: 700; font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .search-sub { font-size: 0.76rem; color: var(--muted); }
    .type-pill {
      font-size: 0.65rem;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      color: var(--accent);
    }
    .theme-btn {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 13px;
      cursor: pointer;
      font-size: 0.82rem;
      font-weight: 600;
    }

    .container { max-width: 1360px; margin: 0 auto; padding: 20px 18px 64px; }

    /* Spotlight Hero */
    .spotlight {
      position: relative;
      border-radius: 18px;
      overflow: hidden;
      border: 1px solid var(--border);
      min-height: 360px;
      display: flex;
      align-items: flex-end;
      background-size: cover;
      background-position: center 22%;
      margin-bottom: 26px;
    }
    .spotlight::before { content: ""; position: absolute; inset: 0; background: var(--hero-grad); }
    .spotlight::after { content: ""; position: absolute; inset: 0; background: var(--hero-bottom); }
    .spotlight-content { position: relative; z-index: 2; padding: 28px; max-width: 680px; }
    .kicker {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      border: 1px solid var(--accent);
      margin-bottom: 10px;
    }
    .spotlight-title { font-size: clamp(1.65rem, 3.2vw, 2.55rem); line-height: 1.12; margin: 0 0 10px; }
    .spotlight-desc {
      color: var(--muted);
      font-size: 0.94rem;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
      margin: 0 0 16px;
    }
    .cta-btn {
      background: var(--accent);
      color: var(--accent-ink);
      border: none;
      border-radius: 10px;
      padding: 10px 18px;
      font-weight: 700;
      font-size: 0.9rem;
      cursor: pointer;
    }

    /* Section Headers */
    .sec-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin: 28px 0 14px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
    }
    .sec-head h2 { margin: 0; font-size: 1.32rem; }
    .sec-sub { font-size: 0.8rem; color: var(--muted); }

    /* Box Office Board */
    .bo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 12px;
    }
    .bo-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
    }
    .bo-card:hover { border-color: var(--accent); }
    .bo-rank {
      font-family: "Fraunces", serif;
      font-size: 1.35rem;
      font-weight: 700;
      color: var(--accent);
      width: 28px;
      text-align: center;
      flex-shrink: 0;
    }
    .bo-poster {
      width: 44px;
      height: 64px;
      border-radius: 6px;
      object-fit: cover;
      background: var(--surface-2);
      flex-shrink: 0;
    }
    .bo-gross {
      font-size: 0.82rem;
      font-weight: 700;
      color: #4cc38a;
      margin-top: 2px;
    }

    /* Poster Rails & Ranked Cards */
    .rail {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(165px, 190px);
      gap: 14px;
      overflow-x: auto;
      padding-bottom: 8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
      gap: 16px;
    }
    .card {
      position: relative;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      transition: transform 0.16s ease, border-color 0.16s ease;
    }
    .card:hover { transform: translateY(-2px); border-color: var(--accent); }
    .poster-wrap { position: relative; }
    .poster {
      width: 100%;
      aspect-ratio: 2 / 3;
      object-fit: cover;
      background: var(--surface-2);
      display: block;
    }
    .rank-badge {
      position: absolute;
      top: 8px;
      left: 8px;
      background: rgba(12, 14, 19, 0.86);
      color: var(--accent);
      border: 1px solid var(--accent);
      font-family: "Fraunces", serif;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .award-tag {
      position: absolute;
      bottom: 8px;
      left: 8px;
      right: 8px;
      background: rgba(12, 14, 19, 0.92);
      color: #f7e3a1;
      border: 1px solid rgba(224, 169, 67, 0.45);
      font-size: 0.7rem;
      font-weight: 700;
      padding: 4px 7px;
      border-radius: 6px;
      line-height: 1.25;
    }
    .card-body { padding: 10px 11px; }
    .card-title { font-weight: 700; font-size: 0.92rem; line-height: 1.3; }
    .card-sub { color: var(--muted); font-size: 0.78rem; margin-top: 4px; }

    /* Compact Video Thumbnail Cards */
    .vid-rail {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
    }
    .vid-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      cursor: pointer;
    }
    .vid-card:hover { border-color: var(--accent); }
    .vid-thumb-wrap {
      position: relative;
      aspect-ratio: 16 / 9;
      background: #000;
    }
    .vid-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
    .vid-play {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      background: rgba(0,0,0,0.28);
      font-size: 1.6rem;
      color: #fff;
    }
    .mini-player {
      margin-top: 12px;
      max-width: 680px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--accent);
      background: #000;
    }
    .mini-player-inner { position: relative; padding-bottom: 56.25%; height: 0; }
    .mini-player-inner iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }

    /* Circuit Cards & Pills */
    .circuit-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .circuit-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      cursor: pointer;
      text-align: left;
    }
    .circuit-card.active, .circuit-card:hover {
      border-color: var(--circuit-color, var(--accent));
      background: var(--surface-2);
    }
    .circuit-name { font-weight: 700; font-size: 0.95rem; }
    .circuit-meta { font-size: 0.74rem; color: var(--muted); margin-top: 2px; }

    .awards-banner {
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 4px solid var(--circuit-color, var(--accent));
      border-radius: 14px;
      padding: 20px;
      margin-bottom: 20px;
    }
    .highlights-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 12px;
      margin-top: 14px;
    }
    .highlight-card {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
    }
    .hl-cat { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); font-weight: 700; }
    .hl-win { font-weight: 700; font-size: 0.95rem; margin: 4px 0; }
    .hl-status { font-size: 0.76rem; color: var(--accent); font-weight: 600; }

    .pill-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 16px; }
    .pill {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
    }
    .pill.active, .pill:hover {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--text);
    }

    /* Ratings Strip */
    .ratings-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
      gap: 10px;
      margin: 14px 0;
    }
    .rating-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-top: 3px solid var(--rate-color, var(--accent));
      border-radius: 10px;
      padding: 11px 13px;
    }
    .rating-tag { font-size: 0.68rem; font-weight: 800; letter-spacing: 0.08em; color: var(--rate-color, var(--accent)); }
    .rating-src { font-size: 0.78rem; color: var(--muted); margin-top: 2px; }
    .rating-val { font-size: 1.18rem; font-weight: 700; margin-top: 3px; }

    /* Title Dossier Backdrop */
    .title-backdrop {
      position: relative;
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid var(--border);
      background-size: cover;
      background-position: center;
      padding: 24px;
      margin-bottom: 18px;
    }
    .title-backdrop::before {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(12,14,19,0.78) 0%, rgba(12,14,19,0.96) 100%);
    }
    [data-theme="light"] .title-backdrop::before {
      background: linear-gradient(180deg, rgba(255,255,255,0.84) 0%, rgba(255,255,255,0.97) 100%);
    }
    .hero-detail {
      position: relative;
      z-index: 2;
      display: grid;
      grid-template-columns: 210px 1fr;
      gap: 22px;
      align-items: start;
    }
    @media (max-width: 720px) {
      .hero-detail { grid-template-columns: 1fr; }
      .hero-detail .poster { max-width: 190px; }
    }

    .dossier-section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      margin-top: 12px;
    }

    /* Illustrated News Cards */
    .news-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 14px;
    }
    .news-item {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .news-img {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      background: var(--surface-2);
      display: block;
    }
    .news-body { padding: 13px 15px; display: flex; flex-direction: column; flex: 1; justify-content: space-between; }
    .news-meta { font-size: 0.75rem; color: var(--muted); margin-top: 8px; }

    /* Episode Cards with Still Images */
    .ep-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px;
      margin-bottom: 10px;
      cursor: pointer;
      display: grid;
      grid-template-columns: 160px 1fr;
      gap: 14px;
      align-items: center;
    }
    @media (max-width: 600px) {
      .ep-card { grid-template-columns: 1fr; }
    }
    .ep-card:hover { border-color: var(--accent); }
    .ep-still {
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 8px;
      object-fit: cover;
      background: var(--surface-2);
      display: block;
    }
    .muted { color: var(--muted); }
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
  <div id="centerLoader" class="center-loader">
    <div class="loader-box">
      <div class="reel-spinner"></div>
      <div id="loaderText" class="loader-label">Rolling Film...</div>
    </div>
  </div>

  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand" onclick="navigate('home')"><span class="brand-mark">CI</span>CineInfo</div>
      <nav class="nav-row" id="mainNav">
        <button class="nav-btn active" data-tab="home" onclick="navigate('home')">Pulse</button>
        <button class="nav-btn" data-tab="schedule" onclick="navigate('schedule')">Release Schedule</button>
        <button class="nav-btn" data-tab="awards" onclick="navigate('awards')">Awards Hubs</button>
        <button class="nav-btn" data-tab="saved" onclick="navigate('saved')">Saved</button>
      </nav>
      <div class="search-wrap">
        <input id="globalSearch" class="search-input" type="search" placeholder="Search films, series, episodes, cast, directors, franchises..." autocomplete="off" />
        <div id="searchDropdown" class="search-dropdown"></div>
      </div>
      <button class="theme-btn" id="themeToggle" onclick="toggleTheme()">Light Mode</button>
    </div>
  </header>

  <main class="container" id="appRoot"></main>

  <script>
    const IMG = "https://image.tmdb.org/t/p/w342";
    const IMG_STILL = "https://image.tmdb.org/t/p/w300";
    const IMG_LG = "https://image.tmdb.org/t/p/w780";
    const IMG_BG = "https://image.tmdb.org/t/p/w1280";

    const CIRCUITS = [
      { id: "oscars", label: "Oscars", sub: "Academy Awards", color: "#d4af37" },
      { id: "baftas", label: "BAFTAs", sub: "British Academy", color: "#c59b27" },
      { id: "golden-globes", label: "Golden Globes", sub: "HFPA Film & TV", color: "#e2b857" },
      { id: "emmys", label: "Emmys", sub: "Television Academy", color: "#d99b26" },
      { id: "grammys", label: "Grammys", sub: "Score & Soundtrack", color: "#c9963b" },
      { id: "cannes", label: "Cannes", sub: "Palme d'Or", color: "#c85252" }
    ];

    const state = {
      tab: "home",
      homeData: null,
      awardCircuit: "oscars",
      awardYear: "2026",
      dossierTab: "bts",
      saved: JSON.parse(localStorage.getItem("cineinfo_saved") || "[]")
    };

    function showLoader(msg) {
      document.getElementById("loaderText").textContent = msg || "Loading...";
      document.getElementById("centerLoader").classList.add("active");
    }

    function hideLoader() {
      document.getElementById("centerLoader").classList.remove("active");
    }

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
      hideLoader();
      document.getElementById("appRoot").innerHTML = \`
        <div class="err-box"><strong>Error:</strong> \${esc(err?.message || String(err))}</div>
      \`;
    }

    function navigate(tab) {
      state.tab = tab;
      setActiveNav(tab);
      if (tab === "home") renderHome();
      else if (tab === "schedule") renderSchedule();
      else if (tab === "awards") renderAwards(state.awardCircuit, state.awardYear);
      else if (tab === "saved") renderSaved();
    }

    function mediaCard(item, forcedType, rankNum) {
      const type = forcedType || item.media_type || (item.title ? "movie" : "tv");
      const title = item.title || item.name || "Untitled";
      const date = (item.release_date || item.first_air_date || "").slice(0, 4);
      const score = item.vote_average ? "TMDb " + item.vote_average.toFixed(1) : "";
      const img = item.poster_path ? IMG + item.poster_path : "";
      return \`
        <div class="card" onclick="openTitle('\${type}', \${item.id})">
          <div class="poster-wrap">
            \${img ? \`<img class="poster" loading="lazy" src="\${img}" alt="\${esc(title)}" />\` : \`<div class="poster"></div>\`}
            \${rankNum ? \`<div class="rank-badge">#\${rankNum}</div>\` : ""}
            \${item.awardBadge ? \`<div class="award-tag">\${esc(item.awardBadge)}</div>\` : ""}
          </div>
          <div class="card-body">
            <div class="card-title">\${esc(title)}</div>
            <div class="card-sub">\${[date, score].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      \`;
    }

    function renderNewsList(items) {
      if (!items || !items.length) return \`<p class="muted">No recent wire items available.</p>\`;
      return \`
        <div class="news-grid">
          \${items.map((n) => \`
            <div class="news-item">
              \${n.image ? \`<img class="news-img" loading="lazy" src="\${esc(n.image)}" alt="" onerror="this.style.display='none'" />\` : ""}
              <div class="news-body">
                <a href="\${esc(n.link)}" target="_blank" rel="noopener noreferrer"><strong>\${esc(n.title)}</strong></a>
                <div class="news-meta">\${esc(n.source || "")}\${n.pubDate ? " · " + esc(n.pubDate) : ""}</div>
              </div>
            </div>
          \`).join("")}
        </div>
      \`;
    }

    function playMiniVideo(containerId, ytKey) {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = \`
        <div class="mini-player">
          <div class="mini-player-inner">
            <iframe src="https://www.youtube-nocookie.com/embed/\${encodeURIComponent(ytKey)}?autoplay=1" allowfullscreen></iframe>
          </div>
        </div>
      \`;
    }

    function renderVideoGrid(videos, playerTargetId) {
      return \`
        <div class="vid-rail">
          \${videos.map((v) => \`
            <div class="vid-card" onclick="playMiniVideo('\${playerTargetId}', '\${esc(v.key)}')">
              <div class="vid-thumb-wrap">
                <img class="vid-thumb" loading="lazy" src="https://i.ytimg.com/vi/\${encodeURIComponent(v.key)}/mqdefault.jpg" alt="\${esc(v.name)}" />
                <div class="vid-play">▶</div>
              </div>
              <div class="card-body">
                <div class="card-title">\${esc(v.name)}</div>
                <div class="card-sub">\${esc(v.type || "Video")} · YouTube</div>
              </div>
            </div>
          \`).join("")}
        </div>
        <div id="\${playerTargetId}"></div>
      \`;
    }

    async function renderHome() {
      const root = document.getElementById("appRoot");
      try {
        if (!state.homeData) {
          showLoader("Curating Box Office, Charts, Schedules & Press...");
          state.homeData = await api("/api/home");
        }
        hideLoader();
        const d = state.homeData;
        const spot = d.spotlight;
        const spotBg = spot?.backdrop_path ? \`style="background-image:url('\${IMG_BG + spot.backdrop_path}')"\` : "";

        root.innerHTML = \`
          \${spot ? \`
            <section class="spotlight" \${spotBg}>
              <div class="spotlight-content">
                <div class="kicker">Today's #1 Spotlight · TMDb \${spot.vote_average ? spot.vote_average.toFixed(1) : ""}</div>
                <h1 class="spotlight-title">\${esc(spot.title || spot.name)}</h1>
                <p class="spotlight-desc">\${esc(spot.overview || "")}</p>
                <button class="cta-btn" onclick="openTitle('movie', \${spot.id})">Open Full Dossier & Ratings</button>
              </div>
            </section>
          \` : ""}

          <div class="sec-head">
            <h2>Top 10 Box Office Chart</h2>
            <span class="sec-sub">Theatrical Gross & Revenue Leaderboard</span>
          </div>
          <div class="bo-grid">
            \${(d.boxOfficeTop10 || []).map((m) => \`
              <div class="bo-card" onclick="openTitle('movie', \${m.id})">
                <div class="bo-rank">#\${m.rank}</div>
                \${m.poster_path ? \`<img class="bo-poster" loading="lazy" src="\${IMG + m.poster_path}" alt="\${esc(m.title)}" />\` : \`<div class="bo-poster"></div>\`}
                <div style="min-width:0">
                  <div class="card-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">\${esc(m.title)}</div>
                  <div class="bo-gross">\${esc(m.boxOfficeDisplay)}</div>
                  <div class="card-sub">\${(m.release_date || "").slice(0, 4)} · TMDb \${m.vote_average ? m.vote_average.toFixed(1) : "N/A"}</div>
                </div>
              </div>
            \`).join("")}
          </div>

          <div class="sec-head">
            <h2>Awards Season Hubs</h2>
            <span class="sec-sub">2023–2026 Winners, Acting & Directing Nominees</span>
          </div>
          <div class="circuit-grid">
            \${CIRCUITS.map((c) => \`
              <button class="circuit-card" style="--circuit-color:\${c.color}" onclick="state.awardCircuit='\${c.id}'; navigate('awards')">
                <div class="circuit-name" style="color:\${c.color}">\${c.label}</div>
                <div class="circuit-meta">\${c.sub}</div>
              </button>
            \`).join("")}
          </div>

          <div class="sec-head">
            <h2>Top 10 Trending Films</h2>
            <span class="sec-sub">Global Daily Velocity</span>
          </div>
          <div class="rail">\${(d.top10Movies || []).map((m, i) => mediaCard(m, "movie", i + 1)).join("")}</div>

          <div class="sec-head">
            <h2>Top 10 Trending Series</h2>
            <span class="sec-sub">Global Daily Velocity</span>
          </div>
          <div class="rail">\${(d.top10Tv || []).map((t, i) => mediaCard(t, "tv", i + 1)).join("")}</div>

          <div class="sec-head">
            <h2>Critically Acclaimed Classics & Essentials</h2>
            <span class="sec-sub">Highest Rated All-Time</span>
          </div>
          <div class="rail">\${(d.topRatedMovies || []).map((m, i) => mediaCard(m, "movie", i + 1)).join("")}</div>

          <div class="sec-head">
            <h2>On Air Tonight — Episode Drop Schedule</h2>
            <a href="javascript:void(0)" onclick="navigate('schedule')">Full Broadcast Grid →</a>
          </div>
          <div class="news-grid">
            \${(d.todayEpisodes || []).slice(0, 6).map((ep) => \`
              <div class="news-item" style="cursor:pointer" onclick="navigate('schedule')">
                \${ep.image ? \`<img class="news-img" loading="lazy" src="\${esc(ep.image)}" alt="" />\` : ""}
                <div class="news-body">
                  <div>
                    <div class="kicker" style="margin-bottom:6px">\${esc(ep.network)} · \${esc(ep.airtime)}</div>
                    <div><strong>\${esc(ep.showName)}</strong></div>
                    <div class="card-sub">S\${ep.season || "?"}E\${ep.number || "?"} — \${esc(ep.episodeName || "")}</div>
                  </div>
                </div>
              </div>
            \`).join("")}
          </div>

          <div class="sec-head">
            <h2>Cinema & Television Wire</h2>
            <span class="sec-sub">Illustrated Trade Coverage</span>
          </div>
          \${renderNewsList((d.news || []).slice(0, 12))}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function renderSchedule() {
      const root = document.getElementById("appRoot");
      try {
        if (!state.homeData) {
          showLoader("Loading Broadcast & Theatrical Release Calendar...");
          state.homeData = await api("/api/home");
        }
        hideLoader();
        const d = state.homeData;

        root.innerHTML = \`
          <div class="sec-head">
            <h2>Today's Episode Release Schedule</h2>
            <span class="sec-sub">\${(d.todayEpisodes || []).length} Scheduled Broadcasts</span>
          </div>
          <div class="news-grid">
            \${(d.todayEpisodes || []).map((ep) => \`
              <div class="news-item">
                \${ep.image ? \`<img class="news-img" loading="lazy" src="\${esc(ep.image)}" alt="" />\` : ""}
                <div class="news-body">
                  <div>
                    <div class="kicker" style="margin-bottom:6px">\${esc(ep.network)} · \${esc(ep.airtime)}</div>
                    <div><strong>\${esc(ep.showName)}</strong></div>
                    <div class="card-sub">S\${ep.season || "?"}E\${ep.number || "?"}: \${esc(ep.episodeName || "")}</div>
                    \${ep.summary ? \`<p class="card-sub" style="margin-top:8px">\${esc(ep.summary.slice(0, 180))}</p>\` : ""}
                  </div>
                  <div class="news-meta">Airdate: \${esc(ep.airdate)}</div>
                </div>
              </div>
            \`).join("")}
          </div>

          <div class="sec-head">
            <h2>Upcoming Theatrical Releases</h2>
            <span class="sec-sub">Cinema Calendar</span>
          </div>
          <div class="grid">\${(d.upcomingMovies || []).map((m) => mediaCard(m, "movie")).join("")}</div>

          <div class="sec-head">
            <h2>Currently Airing Series</h2>
            <span class="sec-sub">Active Seasons</span>
          </div>
          <div class="grid">\${(d.onTheAirTv || []).map((t) => mediaCard(t, "tv")).join("")}</div>
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function renderAwards(circuit, year = "2026") {
      state.awardCircuit = circuit;
      state.awardYear = year;
      const root = document.getElementById("appRoot");
      try {
        showLoader(\`Loading \${circuit.toUpperCase()} \${year} Winners & Nominees...\`);
        const data = await api(\`/api/awards/\${encodeURIComponent(circuit)}?year=\${encodeURIComponent(year)}\`);
        hideLoader();

        root.innerHTML = \`
          <div class="circuit-grid">
            \${CIRCUITS.map((c) => \`
              <button class="circuit-card \${c.id === circuit ? "active" : ""}" style="--circuit-color:\${c.color}" onclick="renderAwards('\${c.id}', '\${year}')">
                <div class="circuit-name" style="color:\${c.color}">\${c.label}</div>
                <div class="circuit-meta">\${c.sub}</div>
              </button>
            \`).join("")}
          </div>

          <section class="awards-banner" style="--circuit-color:\${data.accent || "#d4af37"}">
            <div class="kicker" style="border-color:\${data.accent}; color:\${data.accent}">\${esc(data.badge || "")}</div>
            <h1 style="margin:4px 0 6px; font-size:1.75rem">\${esc(data.title || "Awards")}</h1>
            <p class="muted" style="margin:0 0 14px">\${esc(data.tagline || "")}</p>

            <div class="pill-row">
              \${(data.availableYears || ["2026", "2025", "2024", "2023"]).map((y) => \`
                <button class="pill \${y === data.year ? "active" : ""}" onclick="renderAwards('\${circuit}', '\${y}')">\${y} Ceremony</button>
              \`).join("")}
            </div>

            <div class="highlights-grid">
              \${(data.highlights || []).map((h) => \`
                <div class="highlight-card">
                  <div class="hl-cat">\${esc(h.category)}</div>
                  <div class="hl-win">\${esc(h.winner)}</div>
                  <div class="hl-status" style="color:\${data.accent}">\${esc(h.status)}</div>
                </div>
              \`).join("")}
            </div>
          </section>

          <div class="sec-head">
            <h2>\${esc(data.year)} Honored & Nominated Titles</h2>
            <span class="sec-sub">Click any poster for full ratings, scandals & dossier</span>
          </div>
          <div class="grid">\${(data.featuredTitles || []).map((item) => mediaCard(item, item.media_type)).join("")}</div>

          <div class="sec-head">
            <h2>\${esc(data.title)} — Press & Dispatches</h2>
            <span class="sec-sub">Live Coverage</span>
          </div>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    function switchDossierTab(tabName) {
      state.dossierTab = tabName;
      document.querySelectorAll("[data-dtab]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.dtab === tabName);
      });
      document.querySelectorAll("[data-dpanel]").forEach((panel) => {
        panel.style.display = panel.dataset.dpanel === tabName ? "block" : "none";
      });
    }

    async function openTitle(mediaType, id) {
      const root = document.getElementById("appRoot");
      try {
        showLoader("Assembling Ratings, Trailers, Scandals & Archives...");
        const data = await api(\`/api/title/\${mediaType}/\${id}\`);
        hideLoader();
        if (!data.details) {
          root.innerHTML = \`<div class="err-box">Could not load title details.</div>\`;
          return;
        }

        const d = data.details;
        const title = d.title || d.name;
        const poster = d.poster_path ? IMG_LG + d.poster_path : "";
        const backdrop = d.backdrop_path ? \`style="background-image:url('\${IMG_BG + d.backdrop_path}')"\` : "";
        const cast = (d.credits?.cast || []).slice(0, 14);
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
          <section class="title-backdrop" \${backdrop}>
            <div class="hero-detail">
              <div>\${poster ? \`<img class="poster" style="border-radius:12px" src="\${poster}" alt="\${esc(title)}" />\` : ""}</div>
              <div>
                <div class="kicker">\${mediaType === "tv" ? "Television Series Dossier" : "Motion Picture Dossier"}</div>
                <h1 style="margin:4px 0 8px; font-size:2rem">\${esc(title)}</h1>
                <p class="muted" style="margin:0 0 12px">\${esc((d.release_date || d.first_air_date || ""))} · \${esc((d.genres || []).map((g) => g.name).join(" / "))}\${d.runtime ? " · " + d.runtime + " min" : ""}</p>
                <p style="max-width:780px">\${esc(d.overview || "")}</p>
                \${data.ratings?.awardsSummary ? \`<p style="margin:10px 0 4px"><strong>Awards Record:</strong> \${esc(data.ratings.awardsSummary)}</p>\` : ""}
                \${data.ratings?.boxOffice ? \`<p style="margin:4px 0"><strong>Box Office:</strong> \${esc(data.ratings.boxOffice)}</p>\` : ""}
              </div>
            </div>
          </section>

          <div class="sec-head">
            <h2>Ratings & Consensus Across Platforms</h2>
            <span class="sec-sub">IMDb · Rotten Tomatoes · Metacritic · Letterboxd · TMDb</span>
          </div>
          <div class="ratings-grid">
            \${(data.ratings?.sources || []).map((s) => \`
              <div class="rating-box" style="--rate-color:\${s.color || "#e0a943"}">
                <div class="rating-tag">\${esc(s.tag || "SCORE")}</div>
                <div class="rating-src">\${esc(s.source)}</div>
                <div class="rating-val">\${esc(s.score)}</div>
                \${s.extra ? \`<div class="card-sub">\${esc(s.extra)}</div>\` : ""}
              </div>
            \`).join("")}
          </div>

          \${(data.trailers || []).length ? \`
            <div class="sec-head">
              <h2>Official Trailers & Teasers</h2>
              <span class="sec-sub">Click any thumbnail to watch</span>
            </div>
            \${renderVideoGrid(data.trailers, "trailerPlayer")}
          \` : ""}

          \${(data.relatedVideos || []).length ? \`
            <div class="sec-head">
              <h2>Behind the Scenes, Clips & Featurettes</h2>
              <span class="sec-sub">Related Videos</span>
            </div>
            \${renderVideoGrid(data.relatedVideos, "relatedPlayer")}
          \` : ""}

          \${seasons.length ? \`
            <div class="sec-head">
              <h2>Seasons & Episode Dossiers</h2>
              <span class="sec-sub">Click any episode for full plot, ratings, guest stars & trivia</span>
            </div>
            <div class="pill-row">
              \${seasons.map((s) => \`<button class="pill" onclick="openSeason(\${id}, \${s.season_number})">\${esc(s.name)} (\${s.episode_count} eps)</button>\`).join("")}
            </div>
            <div id="seasonEpisodes"></div>
          \` : ""}

          <div class="sec-head">
            <h2>Principal Cast</h2>
            <span class="sec-sub">Click any talent card for full filmography</span>
          </div>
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

          <div class="sec-head">
            <h2>Editorial Dossier — Making-Of, Scandals & Reception</h2>
            <span class="sec-sub">Production Archives</span>
          </div>
          <div class="pill-row">
            <button class="pill active" data-dtab="bts" onclick="switchDossierTab('bts')">Making-Of & BTS</button>
            <button class="pill" data-dtab="scandals" onclick="switchDossierTab('scandals')">Scandals & Controversies</button>
            <button class="pill" data-dtab="reception" onclick="switchDossierTab('reception')">Reception & Box Office</button>
          </div>
          <div class="dossier-section" data-dpanel="bts" style="display:block">
            <strong>Production, Filming & Behind the Scenes</strong>
            <p>\${esc(data.wiki?.production || data.wiki?.summary || "No detailed production notes indexed yet.")}</p>
          </div>
          <div class="dossier-section" data-dpanel="scandals" style="display:none">
            <strong>Controversies, Backlash & Scandals</strong>
            <p>\${esc(data.wiki?.controversies || "No major controversies documented in the primary archive for this title.")}</p>
          </div>
          <div class="dossier-section" data-dpanel="reception" style="display:none">
            <strong>Critical Response, Accolades & Box Office</strong>
            <p>\${esc(data.wiki?.reception || data.wiki?.summary || "No reception summary available.")}</p>
          </div>

          \${data.collection?.parts?.length ? \`
            <div class="sec-head">
              <h2>Franchise & Collection: \${esc(data.collection.name)}</h2>
              <span class="sec-sub">\${data.collection.parts.length} Titles</span>
            </div>
            <div class="rail">\${data.collection.parts.map((p) => mediaCard(p, "movie")).join("")}</div>
          \` : ""}

          <div class="sec-head">
            <h2>Articles & Press Coverage</h2>
            <span class="sec-sub">Illustrated Dispatches</span>
          </div>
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
        target.innerHTML = \`<p class="muted">Loading Season \${seasonNumber} episodes...</p>\`;
        const data = await api(\`/api/tv/\${tvId}/season/\${seasonNumber}\`);
        const eps = data.season?.episodes || [];
        target.innerHTML = eps.map((ep) => \`
          <div class="ep-card" onclick="openEpisode(\${tvId}, \${seasonNumber}, \${ep.episode_number})">
            \${ep.still_path ? \`<img class="ep-still" loading="lazy" src="\${IMG_STILL + ep.still_path}" alt="" />\` : \`<div class="ep-still"></div>\`}
            <div>
              <div><strong>E\${ep.episode_number}: \${esc(ep.name)}</strong> <span class="muted">(\${esc(ep.air_date || "TBA")}) · TMDb \${ep.vote_average ? ep.vote_average.toFixed(1) : "N/A"}</span></div>
              <div class="card-sub">\${esc(ep.overview || "Click to open full episode plot, IMDb rating, guest cast & trivia.")}</div>
            </div>
          </div>
        \`).join("");
      } catch (err) {
        target.innerHTML = \`<div class="err-box">\${esc(err.message)}</div>\`;
      }
    }

    async function openEpisode(tvId, seasonNumber, episodeNumber) {
      const root = document.getElementById("appRoot");
      try {
        showLoader(\`Loading S\${seasonNumber}E\${episodeNumber} Plot, Ratings & Trivia...\`);
        const data = await api(\`/api/tv/\${tvId}/season/\${seasonNumber}/episode/\${episodeNumber}\`);
        hideLoader();
        const ep = data.episode || {};
        const show = data.show || {};
        const om = data.omdbEp || {};
        const fullPlot = (om.Plot && om.Plot !== "N/A" ? om.Plot : "") || ep.overview || "No synopsis available yet.";
        const guestStars = (ep.guest_stars || []).slice(0, 10);

        root.innerHTML = \`
          <button class="pill" onclick="openTitle('tv', \${tvId})">← Back to \${esc(show.name || "Show")}</button>
          <div class="sec-head">
            <h2>\${esc(show.name || "")} — S\${seasonNumber}E\${episodeNumber}: \${esc(ep.name || "")}</h2>
            <span class="sec-sub">Air Date: \${esc(ep.air_date || om.Released || "TBA")}\${ep.runtime ? " · " + ep.runtime + " min" : ""}</span>
          </div>

          \${ep.still_path ? \`<img style="width:100%;max-width:680px;border-radius:14px;margin-bottom:14px;border:1px solid var(--border)" src="\${IMG_LG + ep.still_path}" alt="" />\` : ""}

          <div class="ratings-grid">
            <div class="rating-box" style="--rate-color:#01b4e4">
              <div class="rating-tag">TMDB EPISODE</div>
              <div class="rating-src">TMDb Score</div>
              <div class="rating-val">\${ep.vote_average ? ep.vote_average.toFixed(1) + " / 10" : "N/A"}</div>
              <div class="card-sub">\${ep.vote_count ? ep.vote_count + " votes" : ""}</div>
            </div>
            \${om.imdbRating && om.imdbRating !== "N/A" ? \`
              <div class="rating-box" style="--rate-color:#f5c518">
                <div class="rating-tag">IMDb EPISODE</div>
                <div class="rating-src">IMDb Rating</div>
                <div class="rating-val">\${esc(om.imdbRating)} / 10</div>
                <div class="card-sub">\${om.imdbVotes && om.imdbVotes !== "N/A" ? esc(om.imdbVotes) + " votes" : ""}</div>
              </div>
            \` : ""}
          </div>

          <div class="dossier-section">
            <strong>Episode Plot & Synopsis</strong>
            <p>\${esc(fullPlot)}</p>
            \${om.Director && om.Director !== "N/A" ? \`<p class="card-sub"><strong>Director:</strong> \${esc(om.Director)}</p>\` : ""}
            \${om.Writer && om.Writer !== "N/A" ? \`<p class="card-sub"><strong>Writer:</strong> \${esc(om.Writer)}</p>\` : ""}
          </div>

          \${guestStars.length ? \`
            <div class="sec-head"><h2>Episode Guest Stars</h2></div>
            <div class="rail">
              \${guestStars.map((g) => \`
                <div class="card" onclick="openPerson(\${g.id})">
                  \${g.profile_path ? \`<img class="poster" loading="lazy" src="\${IMG + g.profile_path}" alt="\${esc(g.name)}" />\` : \`<div class="poster"></div>\`}
                  <div class="card-body">
                    <div class="card-title">\${esc(g.name)}</div>
                    <div class="card-sub">\${esc(g.character || "Guest Role")}</div>
                  </div>
                </div>
              \`).join("")}
            </div>
          \` : ""}

          \${data.wiki?.production || data.wiki?.controversies || data.wiki?.summary ? \`
            <div class="dossier-section">
              <strong>Behind the Scenes, Trivia & Notes</strong>
              <p>\${esc(data.wiki.production || data.wiki.controversies || data.wiki.summary)}</p>
            </div>
          \` : ""}

          <div class="sec-head"><h2>Episode Coverage & News</h2></div>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    async function openPerson(personId) {
      const root = document.getElementById("appRoot");
      try {
        showLoader("Loading Talent Dossier & Filmography...");
        const data = await api(\`/api/person/\${personId}\`);
        hideLoader();
        const p = data.person;
        const credits = (p?.combined_credits?.cast || p?.combined_credits?.crew || []).slice(0, 24);
        root.innerHTML = \`
          <div class="sec-head">
            <h2>\${esc(p?.name || "Talent Profile")}</h2>
            <span class="sec-sub">\${esc(p?.known_for_department || "")}</span>
          </div>
          <div class="dossier-section"><p>\${esc(p?.biography || data.wiki?.summary || "No biography available.")}</p></div>
          <div class="sec-head"><h2>Notable Credits</h2></div>
          <div class="rail">\${credits.map((c) => mediaCard(c, c.media_type)).join("")}</div>
          <div class="sec-head"><h2>Recent Press</h2></div>
          \${renderNewsList(data.news || [])}
        \`;
      } catch (err) {
        showErr(err);
      }
    }

    function renderSaved() {
      const root = document.getElementById("appRoot");
      root.innerHTML = \`
        <div class="sec-head">
          <h2>Saved & Recently Inspected Dossiers (\${state.saved.length})</h2>
          <span class="sec-sub">Stored Locally</span>
        </div>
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
        \` : \`<p class="muted">Titles you inspect will appear here for quick access.</p>\`}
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
              \${m.poster_path ? \`<img class="search-thumb" src="\${IMG + m.poster_path}" alt="" />\` : \`<div class="search-thumb"></div>\`}
              <div class="search-meta">
                <div class="search-title">\${esc(m.title)}</div>
                <div class="search-sub">\${(m.release_date || "TBA").slice(0, 4)} · TMDb \${m.vote_average ? m.vote_average.toFixed(1) : "N/A"}</div>
              </div>
              <span class="type-pill">MOVIE</span>
            </div>
          \`);
          addGroup("TV Series", res.tv, (t) => \`
            <div class="search-item" onclick="closeSearch(); openTitle('tv', \${t.id})">
              \${t.poster_path ? \`<img class="search-thumb" src="\${IMG + t.poster_path}" alt="" />\` : \`<div class="search-thumb"></div>\`}
              <div class="search-meta">
                <div class="search-title">\${esc(t.name)}</div>
                <div class="search-sub">\${(t.first_air_date || "TBA").slice(0, 4)} · TMDb \${t.vote_average ? t.vote_average.toFixed(1) : "N/A"}</div>
              </div>
              <span class="type-pill">TV</span>
            </div>
          \`);
          addGroup("Cast & Directors", res.people, (p) => \`
            <div class="search-item" onclick="closeSearch(); openPerson(\${p.id})">
              \${p.profile_path ? \`<img class="search-thumb" src="\${IMG + p.profile_path}" alt="" />\` : \`<div class="search-thumb"></div>\`}
              <div class="search-meta">
                <div class="search-title">\${esc(p.name)}</div>
                <div class="search-sub">\${esc(p.known_for_department || "Talent")}</div>
              </div>
              <span class="type-pill">PERSON</span>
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
