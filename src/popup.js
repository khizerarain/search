const DEFAULTS = {
  sort: "users",
  minUsers: 0,
  minRating: 0
};

const state = {
  settings: { ...DEFAULTS },
  query: "",
  items: [],
  nextToken: null,
  total: null,
  loading: false
};

const els = {
  form: document.getElementById("search-form"),
  query: document.getElementById("query"),
  sort: document.getElementById("sort"),
  minUsers: document.getElementById("minUsers"),
  minRating: document.getElementById("minRating"),
  status: document.getElementById("status"),
  results: document.getElementById("results"),
  loadMore: document.getElementById("load-more")
};

function formatCount(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1000000) {
    const value = n / 1000000;
    return `${value >= 10 || n % 1000000 === 0 ? Math.round(value) : value.toFixed(1)}M`;
  }
  if (n >= 1000) {
    const value = n / 1000;
    return `${value >= 10 || n % 1000 === 0 ? Math.round(value) : value.toFixed(1)}K`;
  }
  return String(n);
}

function queryFromUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "chromewebstore.google.com") return "";
    const match = parsed.pathname.match(/^\/search\/(.+)$/);
    return match ? decodeURIComponent(match[1]) : "";
  } catch (_err) {
    return "";
  }
}

function compareItems(a, b, sort) {
  const num = (value, fallback) => (value == null || !Number.isFinite(value) ? fallback : value);
  if (sort === "store") return 0;
  if (sort === "rating") {
    return num(b.rating, -1) - num(a.rating, -1) || num(b.users, -1) - num(a.users, -1);
  }
  if (sort === "reviews") {
    return num(b.reviews, -1) - num(a.reviews, -1) || num(b.rating, -1) - num(a.rating, -1);
  }
  return num(b.users, -1) - num(a.users, -1) || num(b.rating, -1) - num(a.rating, -1);
}

function visibleItems() {
  return state.items
    .filter((item) => {
      if (state.settings.minUsers > 0 && (item.users == null || item.users < state.settings.minUsers)) {
        return false;
      }
      if (state.settings.minRating > 0 && (item.rating == null || item.rating < state.settings.minRating)) {
        return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => compareItems(a, b, state.settings.sort));
}

function setStatus(text) {
  els.status.textContent = text;
}

function render() {
  const items = visibleItems();
  els.results.innerHTML = items
    .map((item) => {
      const rating = item.rating == null ? "No rating" : `${item.rating.toFixed(1)}★`;
      const users = item.users == null ? "Users unknown" : `${formatCount(item.users)} users`;
      const reviews = item.reviews == null ? "Ratings unknown" : `${formatCount(item.reviews)} ratings`;
      return `
        <a class="card" href="${item.url}" target="_blank" rel="noreferrer">
          <img src="${item.icon}" alt="" />
          <div>
            <h2>${escapeHtml(item.name)}</h2>
            <div class="chips">
              <span class="chip">${users}</span>
              <span class="chip">${rating}</span>
              <span class="chip">${reviews}</span>
            </div>
            <p>${escapeHtml(item.summary || "")}</p>
          </div>
        </a>
      `;
    })
    .join("");

  const loaded = state.items.length;
  const total = state.total != null ? ` The store reports ${state.total} matches.` : "";
  if (!state.query) {
    setStatus("Open a Web Store search, then click Search.");
  } else if (state.loading) {
    setStatus(`Reading results for “${state.query}”…`);
  } else {
    setStatus(`Showing ${items.length} of ${loaded} results for “${state.query}”, sorted.${total}`);
  }

  els.loadMore.hidden = true;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function askBackground(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response || !response.ok) {
    throw new Error((response && response.error) || "Could not load Web Store results.");
  }
  return response.page;
}

async function currentTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function fetchFirstPage(query) {
  const tab = await currentTab();
  if (!tab || !tab.id) {
    throw new Error("Open a Web Store search, then click Search.");
  }
  return askBackground({ type: "search", query, tabId: tab.id });
}

function mergeItems(existing, incoming) {
  const seen = new Set(existing.map((item) => item.id));
  const merged = existing.slice();
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

async function runSearch(query) {
  state.query = query.trim();
  state.items = [];
  state.nextToken = null;
  state.total = null;
  if (!state.query) {
    render();
    return;
  }

  state.loading = true;
  render();
  try {
    const page = await fetchFirstPage(state.query);
    state.items = page.items;
    state.nextToken = page.nextToken;
    state.total = page.total;
    if (!state.items.length) {
      state.loading = false;
      setStatus(`No results found for “${state.query}”.`);
      render();
      return;
    }
  } catch (err) {
    state.loading = false;
    setStatus(err.message || "Could not load Web Store results.");
    render();
    return;
  }
  state.loading = false;
  render();
}

async function loadMore() {
  return;
}

function saveSettings() {
  state.settings = {
    sort: els.sort.value,
    minUsers: Number(els.minUsers.value),
    minRating: Number(els.minRating.value)
  };
  chrome.storage.local.set(state.settings);
  render();
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch(els.query.value);
});
els.sort.addEventListener("change", saveSettings);
els.minUsers.addEventListener("change", saveSettings);
els.minRating.addEventListener("change", saveSettings);
els.loadMore.addEventListener("click", loadMore);
els.results.addEventListener("click", (event) => {
  const link = event.target.closest("a.card");
  if (!link) return;
  event.preventDefault();
  chrome.tabs.create({ url: link.href });
});

chrome.storage.local.get(DEFAULTS, async (stored) => {
  state.settings = { ...DEFAULTS, ...stored };
  els.sort.value = state.settings.sort;
  els.minUsers.value = String(state.settings.minUsers);
  els.minRating.value = String(state.settings.minRating);

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const query = queryFromUrl(tabs[0] && tabs[0].url);
  if (query) {
    els.query.value = query;
    runSearch(query);
  } else {
    render();
  }
});
