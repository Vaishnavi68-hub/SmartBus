(() => {
  "use strict";

  const STORE_KEY = "smartbus-pwa-v1";
  const STATUS = ["EMPTY", "CROWDED", "FULL"];
  const STATUS_META = {
    EMPTY: { className: "empty", hint: "Plenty of room on board", icon: "check" },
    CROWDED: { className: "crowded", hint: "Some space may be available", icon: "people" },
    FULL: { className: "full", hint: "No practical boarding space", icon: "full" },
  };
  const PASSENGER_TABS = [
    { id: "home", label: "Home", icon: "home" },
    { id: "search", label: "Search", icon: "search" },
    { id: "saved", label: "My Buses", icon: "heart" },
    { id: "profile", label: "Profile", icon: "user" },
  ];
  const CONDUCTOR_TABS = [
    { id: "dashboard", label: "Dashboard", icon: "home" },
    { id: "update", label: "Update", icon: "sliders" },
    { id: "history", label: "History", icon: "history" },
    { id: "profile", label: "Profile", icon: "user" },
  ];

  function readStored() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function persistRole() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        ...readStored(),
        role: state.role,
      }));
    } catch {
      showToast("Could not save your selected role on this device.", true);
    }
  }

  const stored = readStored();
  const state = {
    role: stored.role || null,
    screen: stored.role ? "app" : "welcome",
    tab: stored.role === "Conductor" ? "dashboard" : "home",
    buses: stored.buses || [],
    updates: stored.updates || {},
    favoriteIds: new Set(stored.favoriteIds || []),
    recentIds: stored.recentIds || [],
    selectedBusId: stored.selectedBusId || "bus-102",
    aboutOpen: false,
    search: "",
    statusFilter: "ALL",
    sourceFilter: "",
    destinationFilter: "",
    detailsBusId: null,
    onboardingPage: 0,
    loading: true,
    offline: false,
    authRequired: false,
    conductorAuthenticated: false,
    toastTimer: null,
    installPrompt: null,
    busy: false,
  };
  const root = document.getElementById("app");
  const toastNode = document.getElementById("toast");

  const icons = {
    bus: '<path d="M5 18V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v13"/><path d="M5 12h14M7 18v2m10-2v2M5 8h14"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    heart: '<path d="M20.8 8.8c0 5.2-8.8 10-8.8 10s-8.8-4.8-8.8-10a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7Z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    full: '<path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z"/><path d="M12 9v4m0 4h.01"/>',
    sliders: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3"/><path d="M2 14h4m4-6h4m4 8h4"/>',
    history: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',
    logout: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    route: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M6 9v1a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
    sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 12 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
  };

  function icon(name, extra = "") {
    return `<svg class="${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.sparkle}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
  }

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        ...readStored(),
        favoriteIds: [...state.favoriteIds],
        recentIds: state.recentIds,
        selectedBusId: state.selectedBusId,
        buses: state.buses,
        updates: state.updates,
      }));
    } catch {
      showToast("Could not save this preference on your device.", true);
    }
  }

  function showToast(message, error = false) {
    toastNode.textContent = message;
    toastNode.classList.toggle("error", error);
    toastNode.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastNode.classList.remove("show"), 2600);
  }

  function formatTime(value) {
    if (!value) return "Time unavailable";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Time unavailable";
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return "Time unavailable";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Time unavailable";
    return new Intl.DateTimeFormat(undefined, {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    }).format(date);
  }

  function currentBus() {
    return state.buses.find((bus) => bus.bus_id === state.selectedBusId) || state.buses[0] || null;
  }

  function busById(busId) {
    return state.buses.find((bus) => bus.bus_id === busId) || null;
  }

  function statusPill(status) {
    const item = STATUS_META[status] || STATUS_META.FULL;
    return `<span class="status-pill status-${item.className}">${escapeHtml(status)}</span>`;
  }

  function busCard(bus, options = {}) {
    const saved = state.favoriteIds.has(bus.bus_id);
    return `
      <article class="card bus-card" aria-label="${escapeHtml(bus.bus_number)} ${escapeHtml(bus.route_name)}">
        <div class="bus-card-top">
          <div>
            <div class="bus-number">${escapeHtml(bus.bus_number)}</div>
            <div class="bus-route">${escapeHtml(bus.route_name)}</div>
          </div>
          ${statusPill(bus.current_status)}
        </div>
        <div class="bus-meta">
          <span>${icon("pin")}${escapeHtml(bus.next_stop)} next</span>
          <span>${icon("clock")}Updated ${escapeHtml(formatTime(bus.last_updated))}</span>
        </div>
        <div class="bus-card-actions">
          <button class="text-button" data-action="details" data-bus="${escapeHtml(bus.bus_id)}">View details ${icon("arrow")}</button>
          ${options.hideFavorite ? "" : `<button class="favorite-button ${saved ? "saved" : ""}" aria-label="${saved ? "Remove from" : "Add to"} My Buses" data-action="favorite" data-bus="${escapeHtml(bus.bus_id)}">${icon("heart")}</button>`}
        </div>
      </article>`;
  }

  function emptyState(title, message, glyph = "bus") {
    return `<div class="empty-state"><div class="empty-icon">${icon(glyph)}</div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p></div>`;
  }

  function searchBox(value = "", placeholder = "Search bus number or route") {
    return `<label class="search-box">${icon("search")}<input id="bus-search" type="search" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" aria-label="Search bus number or route"></label>`;
  }

  function stopProgress(bus) {
    const stops = bus.route_stops || [];
    const currentIndex = stops.indexOf(bus.current_stop);
    if (!stops.length) return "";
    return `<div class="progress-track">${stops.map((stop, index) => `
      <div class="stop-node ${index < currentIndex ? "passed" : ""} ${index === currentIndex ? "current" : ""}">
        <span>${escapeHtml(stop)}</span>
      </div>`).join("")}</div>`;
  }

  function historyItems(bus, compact = false) {
    const updates = state.updates[bus.bus_id] || [];
    if (!updates.length) return emptyState("No status updates yet", "Conductor updates will appear here.", "history");
    const items = compact ? updates.slice(0, 4) : updates;
    return items.map((item) => {
      const meta = STATUS_META[item.occupancy_status] || STATUS_META.FULL;
      const transition = item.previous_status && item.previous_status !== item.occupancy_status
        ? `${item.previous_status} → ${item.occupancy_status}` : item.occupancy_status;
      return `<div class="history-item">
        <span class="history-dot ${meta.className}"></span>
        <div class="history-copy"><strong>${escapeHtml(transition)}</strong>
          <p>${escapeHtml(item.stop_name || bus.current_stop)} · ${escapeHtml(formatDateTime(item.updated_at))}</p>
        </div>
      </div>`;
    }).join("");
  }

  function welcomeView() {
    const pages = [
      {
        eyebrow: "A more informed commute",
        title: "Know Your Bus Before It Arrives.",
        body: "See the latest conductor-reported crowd level before you decide to board.",
        art: "bus",
      },
      {
        eyebrow: "Simple for everyone",
        title: "One tap from the conductor.",
        body: "A simple status update helps passengers see whether a bus is EMPTY, CROWDED or FULL.",
        art: "people",
      },
    ];
    const item = pages[state.onboardingPage] || pages[0];
    root.innerHTML = `<main class="welcome">
      <div class="welcome-brand">
        <div class="brand-mark">${icon("bus")}</div>
        <h1>SmartBus</h1>
        <p>Know Your Bus Before It Arrives.</p>
      </div>
      <section class="welcome-panel">
        <div class="onboarding-art">${icon(item.art)}</div>
        <div class="hero-overline">${escapeHtml(item.eyebrow)}</div>
        <h2>${escapeHtml(item.title)}</h2>
        <p>${escapeHtml(item.body)}</p>
        <div class="page-dots" aria-label="Onboarding step ${state.onboardingPage + 1} of 2">
          <span class="${state.onboardingPage === 0 ? "active" : ""}"></span>
          <span class="${state.onboardingPage === 1 ? "active" : ""}"></span>
        </div>
        <button class="button" data-action="onboarding-next">${state.onboardingPage === 0 ? "Get started" : "Choose your role"} ${icon("arrow")}</button>
      </section>
      <p class="welcome-footnote">Conductor-reported information · Demo prototype</p>
    </main>`;
  }

  function roleView() {
    root.innerHTML = `<main class="welcome">
      <div class="welcome-brand">
        <div class="brand-mark">${icon("bus")}</div>
        <h1>SmartBus</h1>
        <p>Know Your Bus Before It Arrives.</p>
      </div>
      <section class="welcome-panel">
        <div class="hero-overline">Let’s get moving</div>
        <h2>How will you use SmartBus?</h2>
        <p>Choose your experience. You can switch roles later from Profile.</p>
        <button class="role-choice" data-action="choose-role" data-role="Passenger">
          <span class="empty-icon">${icon("user")}</span>
          <span><strong>Continue as Passenger</strong><small>Check routes and bus crowd levels</small></span>
          <span class="role-chevron">${icon("chevron")}</span>
        </button>
        <button class="role-choice" data-action="choose-role" data-role="Conductor">
          <span class="empty-icon">${icon("bus")}</span>
          <span><strong>Continue as Conductor</strong><small>Update your bus in just one tap</small></span>
          <span class="role-chevron">${icon("chevron")}</span>
        </button>
        <div class="notice mt">This seminar prototype uses conductor updates and local demo data. It does not contain a trained ML/DL model.</div>
      </section>
      <button class="link-button" data-action="back-welcome">Back</button>
    </main>`;
  }

  function loginView() {
    const conductor = state.role === "Conductor";
    const account = conductor
      ? { name: "conductor", password: state.authRequired ? "" : "smartbus", label: "Conductor sign in" }
      : { name: "passenger", password: "rideeasy", label: "Passenger demo" };
    root.innerHTML = `<main class="welcome">
      <section class="welcome-panel">
        <button class="back-button" data-action="back-role" aria-label="Back to role selection">${icon("back")}</button>
        <div class="login-mark">${icon(conductor ? "bus" : "user")}</div>
        <div class="hero-overline">${escapeHtml(account.label)}</div>
        <h2>Welcome to SmartBus</h2>
        <p>${conductor && state.authRequired
          ? "Sign in with the conductor credentials configured by the app owner."
          : `Use the sample account to explore the ${conductor ? "conductor" : "passenger"} app.`}</p>
        <form id="login-form">
          <label class="field-label" for="login-user">Username</label>
          <input class="field" id="login-user" name="username" value="${account.name}" autocomplete="username" required>
          <label class="field-label" for="login-password">Password</label>
          <input class="field" id="login-password" name="password" type="password" value="${account.password}" autocomplete="current-password" required>
          <button class="button mt" type="submit">Continue as ${conductor ? "Conductor" : "Passenger"} ${icon("arrow")}</button>
        </form>
        <p class="demo-hint">${conductor && state.authRequired
          ? "Enter the conductor password configured for this SmartBus deployment."
          : `Demo account: <b>${account.name}</b> / <b>${account.password}</b>`}</p>
      </section>
    </main>`;
  }

  function header() {
    return `<header class="topbar">
      <div class="brand"><span class="brand-mark">${icon("bus")}</span>SmartBus</div>
      <button class="topbar-action" data-action="notifications" aria-label="Notifications">${icon("bell")}</button>
    </header>${state.offline ? '<div class="offline-banner">Offline · Showing saved bus information</div>' : ""}`;
  }

  function bottomNav() {
    const tabs = state.role === "Conductor" ? CONDUCTOR_TABS : PASSENGER_TABS;
    return `<nav class="bottom-nav" aria-label="${state.role} navigation">${tabs.map((tab) => `
      <button class="nav-item ${state.tab === tab.id ? "active" : ""}" data-action="tab" data-tab="${tab.id}" aria-current="${state.tab === tab.id ? "page" : "false"}">
        ${icon(tab.icon)}<span>${tab.label}</span>
      </button>`).join("")}</nav>`;
  }

  function recentBuses() {
    return state.recentIds.map(busById).filter(Boolean).slice(0, 3);
  }

  function passengerHome() {
    const buses = state.buses;
    const recent = recentBuses();
    return `<section class="screen">
      <p class="greeting">Good day, Passenger</p>
      <h1>Your next ride,<br>made clearer.</h1>
      <button class="topbar-action notice-button" data-action="notifications" aria-label="Latest update information">${icon("sparkle")}<span>Live bus updates</span></button>
      ${searchBox("", "Where are you heading?")}
      <section class="hero-card">
        <div class="hero-overline">Your ride, at a glance</div>
        <h2>Choose with confidence.</h2>
        <p class="muted">Check the latest crowd update before you step on board.</p>
        <button class="button hero-cta" data-action="tab" data-tab="search">Find a bus ${icon("arrow")}</button>
      </section>
      <div class="section-heading"><h2>Nearby buses</h2><button class="text-button" data-action="tab" data-tab="search">See all</button></div>
      ${buses.length ? buses.map((bus) => busCard(bus)).join("") : emptyState("No buses available", "Try again in a moment.")}
      ${recent.length ? `<div class="section-heading"><h2>Recently viewed</h2></div>${recent.map((bus) => busCard(bus)).join("")}` : ""}
      ${installBanner()}
    </section>`;
  }

  function installBanner() {
    if (!state.installPrompt && !/Android|iPhone|iPad/i.test(navigator.userAgent)) return "";
    return `<div class="install-banner"><p>Take SmartBus with you. Add it to your Home Screen.</p><button class="button small" data-action="install">Install</button></div>`;
  }

  function passengerSearchResults() {
    const query = state.search.trim().toLowerCase();
    const results = state.buses.filter((bus) => {
      const queryMatch = !query || `${bus.bus_number} ${bus.route_name} ${bus.route_stops.join(" ")}`.toLowerCase().includes(query);
      const statusMatch = state.statusFilter === "ALL" || bus.current_status === state.statusFilter;
      const stops = bus.route_stops || [];
      const sourceIndex = state.sourceFilter ? stops.indexOf(state.sourceFilter) : -1;
      const destinationIndex = state.destinationFilter ? stops.indexOf(state.destinationFilter) : -1;
      const sourceMatch = !state.sourceFilter || sourceIndex >= 0;
      const destinationMatch = !state.destinationFilter || destinationIndex >= 0;
      const orderMatch = !state.sourceFilter || !state.destinationFilter || sourceIndex < destinationIndex;
      return queryMatch && statusMatch && sourceMatch && destinationMatch && orderMatch;
    });
    const destinations = Array.from(new Set(state.buses.flatMap((bus) => bus.route_stops || []))).sort();
    return `<div class="inline-fields">
      <label><span class="field-label">From</span><select id="source-filter" class="select"><option value="">Any stop</option>${destinations.map((stop) => `<option ${state.sourceFilter === stop ? "selected" : ""} value="${escapeHtml(stop)}">${escapeHtml(stop)}</option>`).join("")}</select></label>
      <label><span class="field-label">To</span><select id="destination-filter" class="select"><option value="">Any stop</option>${destinations.map((stop) => `<option ${state.destinationFilter === stop ? "selected" : ""} value="${escapeHtml(stop)}">${escapeHtml(stop)}</option>`).join("")}</select></label>
    </div>
    <div class="filter-row">${["ALL", ...STATUS].map((filter) => `<button class="filter-chip ${state.statusFilter === filter ? "selected" : ""}" data-action="filter-status" data-status="${filter}">${filter === "ALL" ? "All buses" : filter[0] + filter.slice(1).toLowerCase()}</button>`).join("")}</div>
    <div id="search-results">${results.length ? results.map((bus) => busCard(bus)).join("") : emptyState("No matching buses", "Try another route, stop, or crowd filter.", "search")}</div>`;
  }

  function passengerSearch() {
    return `<section class="screen">
      <p class="greeting">Plan your journey</p><h1>Find a bus</h1>
      <p class="muted">Search a route, choose your stops, and check its latest crowd level.</p>
      ${searchBox(state.search)}
      ${passengerSearchResults()}
    </section>`;
  }

  function passengerSaved() {
    const buses = state.buses.filter((bus) => state.favoriteIds.has(bus.bus_id));
    return `<section class="screen">
      <p class="greeting">Your quick picks</p><h1>My Buses</h1>
      <p class="muted">Save the routes you use most to find their live updates faster.</p>
      ${buses.length ? buses.map((bus) => busCard(bus)).join("") : emptyState("No saved buses yet", "Tap the heart on a bus card to keep it here.", "heart")}
      <button class="button outline mt" data-action="tab" data-tab="search">${icon("search")}Explore buses</button>
    </section>`;
  }

  function detailsView(bus) {
    const stops = bus.route_stops || [];
    return `<section class="screen">
      <div class="detail-title">
        <button class="back-button" data-action="close-details" aria-label="Back">${icon("back")}</button>
        <div><div class="bus-number">${escapeHtml(bus.bus_number)}</div><h1 class="detail-route-title">${escapeHtml(bus.route_name)}</h1></div>
      </div>
      <div class="detail-status ${STATUS_META[bus.current_status]?.className || "full"}">
        <strong>${icon(STATUS_META[bus.current_status]?.icon || "full")} ${escapeHtml(bus.current_status)}</strong>
        <p>${escapeHtml(STATUS_META[bus.current_status]?.hint || "")}</p>
      </div>
      <div class="card detail-facts">
        <div class="fact"><span>Current stop</span><strong>${escapeHtml(bus.current_stop)}</strong></div>
        <div class="fact"><span>Next stop</span><strong>${escapeHtml(bus.next_stop)}</strong></div>
        <div class="fact"><span>Last conductor update</span><strong>${escapeHtml(formatDateTime(bus.last_updated))}</strong></div>
      </div>
      <div class="section-heading"><h2>Route stops</h2></div>
      <div class="card"><ol class="stop-list">${stops.map((stop) => `<li class="${stop === bus.current_stop ? "current" : ""}"><span class="stop-dot"></span><span>${escapeHtml(stop)}${stop === bus.current_stop ? " · Current" : ""}</span></li>`).join("")}</ol></div>
      <div class="section-heading"><h2>Occupancy history</h2><span class="bus-number">${escapeHtml(bus.bus_number)}</span></div>
      <div class="card">${historyItems(bus)}</div>
      <div class="notice mt">Crowd information is based on the conductor’s latest update and may change during travel.</div>
      <button class="button ${state.favoriteIds.has(bus.bus_id) ? "secondary" : "outline"} mt" data-action="favorite" data-bus="${escapeHtml(bus.bus_id)}">${icon("heart")}${state.favoriteIds.has(bus.bus_id) ? "Saved to My Buses" : "Save to My Buses"}</button>
    </section>`;
  }

  function passengerProfile() {
    return `<section class="screen">
      <p class="greeting">Your account</p><h1>Profile</h1>
      <div class="card profile-card"><div class="avatar">P</div><div><h3>Passenger</h3><div class="profile-role">Demo account · Passenger</div></div></div>
      <div class="section-heading"><h2>SmartBus</h2></div>
      <div class="card">
        <div class="profile-row"><span>App version</span><strong>1.0 demo</strong></div>
        <div class="profile-row"><span>Current experience</span><strong>Passenger</strong></div>
        <button class="profile-row profile-action" data-action="future-ml"><span>About & future ML integration</span>${icon("chevron")}</button>
      </div>
      <div class="stack mt"><button class="button secondary" data-action="switch-role">${icon("users")}Switch to Conductor</button><button class="button outline" data-action="logout">${icon("logout")}Log out</button></div>
      <p class="profile-note">SmartBus is a conductor-reported occupancy prototype. No trained ML/DL model is currently deployed.</p>
    </section>`;
  }

  function conductorDashboard() {
    const bus = currentBus();
    if (!bus) return `<section class="screen">${emptyState("Bus information unavailable", "Check your connection and try again.")}</section>`;
    const stops = bus.route_stops || [];
    const currentIndex = stops.indexOf(bus.current_stop);
    const nextIndex = stops.indexOf(bus.next_stop);
    return `<section class="screen">
      <p class="greeting">Good day, Conductor</p><h1>Your bus</h1>
      <label class="field-label" for="assigned-bus">Assigned demo bus</label>
      <select class="select" id="assigned-bus">${state.buses.map((item) => `<option value="${escapeHtml(item.bus_id)}" ${item.bus_id === bus.bus_id ? "selected" : ""}>${escapeHtml(item.bus_number)} · ${escapeHtml(item.route_name)}</option>`).join("")}</select>
      <div class="card assigned-card mt">
        <div class="assigned-head"><div><div class="bus-large">${escapeHtml(bus.bus_number)}</div><div class="route-line">${escapeHtml(bus.route_name)}</div></div>${statusPill(bus.current_status)}</div>
        <div class="stop-banner">
          <div><small>Current stop</small><strong>${escapeHtml(bus.current_stop)}</strong></div>
          <div class="stop-arrow">${icon("arrow")}</div>
          <div><small>Next stop</small><strong>${escapeHtml(bus.next_stop)}</strong></div>
        </div>
        ${stopProgress(bus)}
        <div class="bus-meta mt"><span>${icon("clock")}Updated ${escapeHtml(formatTime(bus.last_updated))}</span></div>
      </div>
      <div class="section-heading"><h2>Update your bus</h2></div>
      <p class="muted">Tap the button that best describes the bus right now.</p>
      ${statusButtons(bus)}
      <button class="button outline mt" data-action="tab" data-tab="update">Manage stops ${icon("arrow")}</button>
      <div class="section-heading"><h2>Latest activity</h2><button class="text-button" data-action="tab" data-tab="history">History</button></div>
      <div class="card">${historyItems(bus, true)}</div>
    </section>`;
  }

  function statusButtons(bus) {
    return `<div class="status-grid">${STATUS.map((status) => {
      const meta = STATUS_META[status];
      return `<button class="status-action ${meta.className} ${bus.current_status === status ? "selected" : ""}" data-action="set-status" data-status="${status}" ${state.busy ? "disabled" : ""}>
        <span class="status-icon">${icon(meta.icon)}</span><span><strong>${status}</strong><small>${meta.hint}</small></span>
      </button>`;
    }).join("")}</div>`;
  }

  function conductorUpdate() {
    const bus = currentBus();
    if (!bus) return `<section class="screen">${emptyState("Bus information unavailable", "Check your connection and try again.")}</section>`;
    const stops = bus.route_stops || [];
    const followingStop = stops[stops.indexOf(bus.next_stop) + 1] || "";
    const currentOptions = stops.map((stop) => `<option value="${escapeHtml(stop)}" ${stop === bus.current_stop ? "selected" : ""}>${escapeHtml(stop)}</option>`).join("");
    const nextOptions = stops.filter((stop) => stop !== bus.current_stop).map((stop) => `<option value="${escapeHtml(stop)}" ${stop === bus.next_stop ? "selected" : ""}>${escapeHtml(stop)}</option>`).join("");
    return `<section class="screen">
      <p class="greeting">${escapeHtml(bus.bus_number)} · ${escapeHtml(bus.route_name)}</p><h1>Update occupancy</h1>
      <div class="detail-status ${STATUS_META[bus.current_status]?.className || "full"}">
        <strong>Current status · ${escapeHtml(bus.current_status)}</strong><p>Last updated ${escapeHtml(formatDateTime(bus.last_updated))}</p>
      </div>
      <p class="section-label">Tap once to report the current crowd level</p>
      ${statusButtons(bus)}
      <div class="section-heading"><h2>Stop management</h2></div>
      <div class="card">
        <label class="field-label" for="current-stop">Bus is currently at</label>
        <select id="current-stop" class="select">${currentOptions}</select>
        <label class="field-label" for="next-stop">Next approaching stop</label>
        <select id="next-stop" class="select">${nextOptions}</select>
        <button class="button secondary mt" data-action="save-stops">${icon("check")}Save stop information</button>
        <button class="button outline mt" data-action="move-next" ${followingStop ? "" : "disabled"}>${icon("arrow")}Move to next stop${followingStop ? ` · ${escapeHtml(followingStop)}` : " · End of route"}</button>
      </div>
      <div class="section-heading"><h2>Upcoming stops</h2></div>
      <div class="card"><ol class="stop-list">${stops.slice(Math.max(0, stops.indexOf(bus.current_stop))).map((stop, index) => `<li class="${index === 0 ? "current" : ""}"><span class="stop-dot"></span><span>${escapeHtml(stop)}${index === 0 ? " · Current" : ""}</span></li>`).join("")}</ol></div>
      <div class="notice mt">Status updates are saved immediately and become visible to passengers.</div>
    </section>`;
  }

  function conductorHistory() {
    const bus = currentBus();
    if (!bus) return `<section class="screen">${emptyState("No bus selected", "Choose a bus to view its updates.")}</section>`;
    const allUpdates = state.buses.flatMap((item) =>
      (state.updates[item.bus_id] || []).map((update) => ({ ...update, bus_number: item.bus_number })),
    ).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    return `<section class="screen">
      <p class="greeting">A clear record of every update</p><h1>Update history</h1>
      <label class="field-label" for="history-bus">Show bus</label>
      <select class="select" id="history-bus"><option value="all">All demo buses</option>${state.buses.map((item) => `<option value="${escapeHtml(item.bus_id)}" ${item.bus_id === bus.bus_id ? "selected" : ""}>${escapeHtml(item.bus_number)}</option>`).join("")}</select>
      <div class="section-heading"><h2 id="history-bus-label">Recent reports</h2></div>
      <div class="card" id="history-list">${renderHistoryList(allUpdates, bus.bus_id)}</div>
      <div class="notice mt">Each report records the previous status, stop, conductor and exact update time.</div>
    </section>`;
  }

  function renderHistoryList(allUpdates, selectedId) {
    const items = selectedId === "all" ? allUpdates : allUpdates.filter((item) => item.bus_id === selectedId);
    if (!items.length) return emptyState("No updates yet", "Occupancy changes will appear here.", "history");
    return items.map((item) => {
      const meta = STATUS_META[item.occupancy_status] || STATUS_META.FULL;
      const previous = item.previous_status && item.previous_status !== item.occupancy_status
        ? ` · ${escapeHtml(item.previous_status)} → ${escapeHtml(item.occupancy_status)}` : "";
      return `<div class="history-item"><span class="history-dot ${meta.className}"></span><div class="history-copy">
        <strong>${escapeHtml(item.bus_number)} · ${escapeHtml(item.occupancy_status)}</strong>
        <p>${escapeHtml(item.stop_name || "Stop unavailable")}${previous} · ${escapeHtml(formatDateTime(item.updated_at))}</p>
      </div></div>`;
    }).join("");
  }

  function conductorProfile() {
    const bus = currentBus();
    return `<section class="screen">
      <p class="greeting">Conductor tools</p><h1>Profile</h1>
      <div class="card profile-card"><div class="avatar">C</div><div><h3>Demo Conductor</h3><div class="profile-role">Demo account · Conductor</div></div></div>
      <div class="section-heading"><h2>Assigned bus</h2></div>
      <div class="card"><div class="profile-row"><span>Bus</span><strong>${bus ? escapeHtml(bus.bus_number) : "Not assigned"}</strong></div>
        <div class="profile-row"><span>Route</span><strong>${bus ? escapeHtml(bus.route_name) : "—"}</strong></div>
        <div class="profile-row"><span>Current stop</span><strong>${bus ? escapeHtml(bus.current_stop) : "—"}</strong></div>
        <button class="profile-row profile-action" data-action="future-ml"><span>About & future ML integration</span>${icon("chevron")}</button>
      </div>
      <div class="stack mt"><button class="button secondary" data-action="switch-role">${icon("users")}Switch to Passenger</button><button class="button outline" data-action="logout">${icon("logout")}Log out</button></div>
      <p class="profile-note">SmartBus demonstrates conductor-based reporting; ML/DL integration is a future research direction.</p>
    </section>`;
  }

  function aboutView() {
    return `<section class="screen">
      <div class="detail-title">
        <button class="back-button" data-action="about-back" aria-label="Back to profile">${icon("back")}</button>
        <div><div class="bus-number">THE SMARTBUS PROJECT</div><h1 class="detail-route-title">About SmartBus</h1></div>
      </div>
      <div class="hero-card about-hero">
        <div class="hero-overline">Know Your Bus Before It Arrives.</div>
        <h2>More confidence at every stop.</h2>
        <p class="muted">SmartBus shares a bus’s latest conductor-reported crowd level so passengers can make a more informed boarding decision.</p>
      </div>
      <div class="section-heading"><h2>What this prototype does</h2></div>
      <div class="card">
        <div class="project-step"><span>01</span><div><strong>Conductor reports</strong><p>A one-tap EMPTY, CROWDED or FULL update.</p></div></div>
        <div class="project-step"><span>02</span><div><strong>SmartBus saves</strong><p>Status, stop and update time are stored in the local demo database.</p></div></div>
        <div class="project-step"><span>03</span><div><strong>Passengers check</strong><p>Other app sessions receive the latest update automatically.</p></div></div>
      </div>
      <div class="section-heading"><h2>Future ML integration</h2></div>
      <p class="muted">Historical occupancy reports could support future research into:</p>
      <div class="stack">
        <div class="card insight-card"><span class="insight-icon">${icon("people")}</span><div><strong>Passenger demand</strong><p>Compare crowd levels across routes, stops and time periods.</p></div></div>
        <div class="card insight-card"><span class="insight-icon">${icon("clock")}</span><div><strong>Peak travel periods</strong><p>Identify recurring busy periods from timestamped reports.</p></div></div>
        <div class="card insight-card"><span class="insight-icon">${icon("route")}</span><div><strong>Upcoming-stop estimates</strong><p>Explore whether previous trips and route history can inform expected crowd patterns.</p></div></div>
      </div>
      <div class="notice mt"><strong>Research note</strong><br>This prototype currently uses conductor-based reporting only. A trained or deployed ML/DL prediction model is not included, and future estimates would need validation before being presented as reliable predictions.</div>
      <button class="button outline mt" data-action="about-back">Back to Profile</button>
    </section>`;
  }

  function renderApp() {
    if (state.loading && !state.buses.length) {
      root.innerHTML = `<main class="welcome"><div class="loading"><span></span><p>Getting your buses ready…</p></div></main>`;
      return;
    }
    if (state.aboutOpen) {
      root.innerHTML = `<div class="app-shell">${header()}<main class="scroll-content">${aboutView()}</main></div>${bottomNav()}`;
      return;
    }
    if (state.detailsBusId) {
      const bus = busById(state.detailsBusId);
      if (bus) {
        root.innerHTML = `<div class="app-shell">${header()}<main class="scroll-content">${detailsView(bus)}</main></div>${bottomNav()}`;
        return;
      }
    }
    let view;
    if (state.role === "Conductor") {
      view = state.tab === "update" ? conductorUpdate()
        : state.tab === "history" ? conductorHistory()
          : state.tab === "profile" ? conductorProfile() : conductorDashboard();
    } else {
      view = state.tab === "search" ? passengerSearch()
        : state.tab === "saved" ? passengerSaved()
          : state.tab === "profile" ? passengerProfile() : passengerHome();
    }
    root.innerHTML = `<div class="app-shell">${header()}<main class="scroll-content">${view}</main></div>${bottomNav()}`;
  }

  function render() {
    if (state.screen === "welcome") welcomeView();
    else if (state.screen === "roles") roleView();
    else if (state.screen === "login") loginView();
    else renderApp();
  }

  function persistBuses(payload) {
    state.authRequired = payload.auth_required === true;
    state.conductorAuthenticated = payload.conductor_authenticated === true;
    state.buses = payload.buses || state.buses;
    state.updates = payload.updates || state.updates;
    state.loading = false;
    state.offline = false;
    persist();
  }

  async function loadState({ quiet = false } = {}) {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      if (!response.ok) throw new Error(`Could not load buses (${response.status}).`);
      const payload = await response.json();
      const wasOffline = state.offline;
      state.authRequired = payload.auth_required === true;
      state.conductorAuthenticated = payload.conductor_authenticated === true;
      const changed = JSON.stringify([state.buses, state.updates])
        !== JSON.stringify([payload.buses || [], payload.updates || {}]);
      persistBuses(payload);
      if (state.authRequired && state.role === "Conductor" && !state.conductorAuthenticated) {
        state.screen = "login";
      }
      if (!quiet || changed || wasOffline) render();
    } catch (error) {
      const wasOffline = state.offline;
      state.loading = false;
      state.offline = true;
      if (!state.buses.length) {
        showToast("Could not connect to SmartBus. Start the local demo server.", true);
      }
      if (!quiet || !wasOffline) render();
    }
  }

  async function apiPost(path, payload) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Update failed (${response.status}).`);
    return body;
  }

  function setTab(tab) {
    state.tab = tab;
    state.detailsBusId = null;
    state.search = state.search || "";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDetails(busId) {
    if (!busById(busId)) return;
    state.detailsBusId = busId;
    state.recentIds = [busId, ...state.recentIds.filter((id) => id !== busId)].slice(0, 5);
    persist();
    render();
  }

  function toggleFavorite(busId) {
    if (state.favoriteIds.has(busId)) state.favoriteIds.delete(busId);
    else state.favoriteIds.add(busId);
    persist();
    render();
    showToast(state.favoriteIds.has(busId) ? "Bus saved to My Buses." : "Bus removed from My Buses.");
  }

  async function updateStatus(status) {
    const bus = currentBus();
    if (!bus || state.busy) return;
    state.busy = true;
    render();
    try {
      await apiPost("/api/status", {
        bus_id: bus.bus_id,
        status,
        stop_name: bus.current_stop,
      });
      await loadState({ quiet: true });
      state.busy = false;
      render();
      showToast(`Status updated successfully · ${status}`);
    } catch (error) {
      state.busy = false;
      render();
      showToast(error.message || "Could not save the occupancy update.", true);
    }
    state.busy = false;
  }

  async function saveStops(currentStop, nextStop, successMessage = "Stop information saved.") {
    const bus = currentBus();
    if (!bus) return;
    try {
      await apiPost("/api/stops", { bus_id: bus.bus_id, current_stop: currentStop, next_stop: nextStop });
      await loadState({ quiet: true });
      render();
      showToast(successMessage);
    } catch (error) {
      showToast(error.message || "Could not save stop information.", true);
    }
  }

  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action } = button.dataset;
    if (action === "onboarding-next") {
      if (state.onboardingPage === 0) {
        state.onboardingPage = 1;
        render();
      } else {
        state.screen = "roles";
        render();
      }
    } else if (action === "back-welcome") {
      state.screen = "welcome";
      state.onboardingPage = 0;
      render();
    } else if (action === "choose-role") {
      state.role = button.dataset.role;
      state.screen = "login";
      render();
    } else if (action === "back-role") {
      state.screen = "roles";
      render();
    } else if (action === "tab") {
      if (button.dataset.tab) setTab(button.dataset.tab);
    } else if (action === "details") {
      openDetails(button.dataset.bus);
    } else if (action === "close-details") {
      state.detailsBusId = null;
      render();
    } else if (action === "about-back") {
      state.aboutOpen = false;
      state.tab = "profile";
      render();
    } else if (action === "favorite") {
      toggleFavorite(button.dataset.bus);
    } else if (action === "filter-status") {
      state.statusFilter = button.dataset.status;
      render();
    } else if (action === "set-status") {
      await updateStatus(button.dataset.status);
    } else if (action === "save-stops") {
      const current = root.querySelector("#current-stop")?.value;
      const next = root.querySelector("#next-stop")?.value;
      if (current && next) await saveStops(current, next);
    } else if (action === "move-next") {
      const bus = currentBus();
      if (!bus) return;
      const stops = bus.route_stops || [];
      const index = stops.indexOf(bus.next_stop);
      if (index < 0 || !stops[index + 1]) {
        showToast("You have reached the final stop on this route.");
        return;
      }
      await saveStops(bus.next_stop, stops[index + 1], `Now approaching ${stops[index + 1]}.`);
    } else if (action === "switch-role") {
      state.role = state.role === "Conductor" ? "Passenger" : "Conductor";
      state.tab = state.role === "Conductor" ? "dashboard" : "home";
      state.detailsBusId = null;
      if (state.authRequired && state.role === "Conductor" && !state.conductorAuthenticated) {
        state.screen = "login";
      }
      if (state.authRequired && state.role === "Passenger") {
        await fetch("/api/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        state.conductorAuthenticated = false;
      }
      persistRole();
      persist();
      render();
      showToast(`Switched to ${state.role}.`);
    } else if (action === "logout") {
      if (state.authRequired) {
        await fetch("/api/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        state.conductorAuthenticated = false;
      }
      state.role = null;
      state.screen = "roles";
      state.detailsBusId = null;
      persistRole();
      persist();
      render();
    } else if (action === "future-ml") {
      state.aboutOpen = true;
      state.detailsBusId = null;
      render();
    } else if (action === "notifications") {
      showToast("Live bus status refreshes automatically. Push alerts are not enabled in this demo.");
    } else if (action === "install") {
      if (state.installPrompt) {
        state.installPrompt.prompt();
        await state.installPrompt.userChoice;
        state.installPrompt = null;
      } else {
        showToast("Use your browser menu and choose “Add to Home screen”.");
      }
    }
  });

  root.addEventListener("submit", async (event) => {
    if (event.target.id !== "login-form") return;
    event.preventDefault();
    const data = new FormData(event.target);
    const conductor = state.role === "Conductor";
    const expected = conductor
      ? { username: "conductor", password: "smartbus" }
      : { username: "passenger", password: "rideeasy" };
    if (data.get("username") !== expected.username) {
      showToast("Demo account not recognized. Check the sample credentials.", true);
      return;
    }
    if (conductor && state.authRequired) {
      try {
        await apiPost("/api/conductor-login", {
          username: data.get("username"),
          password: data.get("password"),
        });
        state.conductorAuthenticated = true;
      } catch (error) {
        showToast(error.message || "Could not sign in as conductor.", true);
        return;
      }
    } else if (data.get("password") !== expected.password) {
      showToast("Demo account not recognized. Check the sample credentials.", true);
      return;
    }
    state.screen = "app";
    state.tab = conductor ? "dashboard" : "home";
    persistRole();
    persist();
    render();
    showToast(`Welcome, ${conductor ? "Conductor" : "Passenger"}.`);
  });

  root.addEventListener("input", (event) => {
    if (event.target.id === "bus-search") {
      state.search = event.target.value;
      const results = root.querySelector("#search-results");
      if (results) {
        const searchScreen = root.querySelector(".screen");
        const filters = searchScreen ? passengerSearchResults() : "";
        const temporary = document.createElement("div");
        temporary.innerHTML = filters;
        results.innerHTML = temporary.querySelector("#search-results")?.innerHTML || "";
      }
    }
  });

  root.addEventListener("focusin", (event) => {
    if (event.target.id === "bus-search" && state.role === "Passenger" && state.tab !== "search") {
      state.search = event.target.value;
      setTab("search");
      requestAnimationFrame(() => {
        const input = root.querySelector("#bus-search");
        input?.focus();
        input?.setSelectionRange(input.value.length, input.value.length);
      });
    }
  });

  root.addEventListener("change", (event) => {
    if (event.target.id === "assigned-bus") {
      state.selectedBusId = event.target.value;
      persist();
      render();
    } else if (event.target.id === "source-filter") {
      state.sourceFilter = event.target.value;
      render();
    } else if (event.target.id === "destination-filter") {
      state.destinationFilter = event.target.value;
      render();
    } else if (event.target.id === "current-stop") {
      const bus = currentBus();
      const next = root.querySelector("#next-stop");
      if (bus && next) {
        const available = (bus.route_stops || []).filter((stop) => stop !== event.target.value);
        const selected = available.includes(next.value) ? next.value : available[0];
        next.innerHTML = available.map((stop) =>
          `<option value="${escapeHtml(stop)}" ${stop === selected ? "selected" : ""}>${escapeHtml(stop)}</option>`,
        ).join("");
      }
    } else if (event.target.id === "history-bus") {
      const list = root.querySelector("#history-list");
      const label = root.querySelector("#history-bus-label");
      const all = state.buses.flatMap((bus) => (state.updates[bus.bus_id] || []).map((item) => ({ ...item, bus_number: bus.bus_number })))
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      if (list) list.innerHTML = renderHistoryList(all, event.target.value);
      if (label) label.textContent = event.target.value === "all" ? "Recent reports" : `${busById(event.target.value)?.bus_number || "Bus"} reports`;
    }
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    if (state.screen === "app" && state.role !== "Conductor" && state.tab === "home") render();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  if (state.role) {
    state.screen = "app";
    render();
    loadState();
  } else {
    render();
    loadState({ quiet: true }).then(() => {
      if (state.screen === "app") render();
    });
  }
  window.setInterval(() => {
    if (state.screen === "app") loadState({ quiet: true });
  }, 2500);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.screen === "app") loadState({ quiet: true });
  });
})();
