/**
 * PulseWire Newsroom Application (app.js)
 * Connects to index.html and style.css to fetch, filter, and render live RSS news.
 */

// ============================================================================
// 1. Configuration & RSS Feed Sources
// ============================================================================
const RSS2JSON_BASE = "https://api.rss2json.com/v1/api.json?rss_url=";

// Reliable public RSS feeds mapped to PulseWire's exact categories
const CATEGORY_FEEDS = {
  finance: "https://feeds.bbci.co.uk/news/business/rss.xml",
  politics: "https://feeds.bbci.co.uk/news/politics/rss.xml",
  geopolitics: "https://feeds.bbci.co.uk/news/world/rss.xml",
  environment: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
  tech: "https://feeds.bbci.co.uk/news/technology/rss.xml",
};

// Placeholder image used when an RSS item lacks a thumbnail/enclosure
const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=800&q=80";

// Fallback sample articles so the UI never renders blank if an API rate-limits or fails
const FALLBACK_ARTICLES = [
  {
    title: "Central Banks Signal Data-Dependent Rate Path Amid Shifting Inflation",
    summary:
      "Policymakers emphasized caution as global bond yields fluctuate and manufacturing indicators show mixed regional momentum.",
    category: "finance",
    source: "PulseWire Markets",
    pubDate: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
    link: "#finance-story",
    image:
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80",
  },
  {
    title: "Parliamentary Committee Advances Comprehensive Digital Infrastructure Bill",
    summary:
      "Bipartisan lawmakers debated new oversight standards and rural broadband funding allocations ahead of next week's floor vote.",
    category: "politics",
    source: "PulseWire Capitol",
    pubDate: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
    link: "#politics-story",
    image:
      "https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=800&q=80",
  },
  {
    title: "Maritime Trade Corridors See Renewed Diplomatic Coordination",
    summary:
      "Envoys from twelve coastal nations convened to finalize joint shipping lane security protocols and customs modernization.",
    category: "geopolitics",
    source: "PulseWire World",
    pubDate: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    link: "#geopolitics-story",
    image:
      "https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?auto=format&fit=crop&w=800&q=80",
  },
  {
    title: "Grid-Scale Battery Installations Hit Record Quarterly Capacity",
    summary:
      "Falling lithium-iron-phosphate costs and streamlined permitting accelerated utility storage deployments across three continents.",
    category: "environment",
    source: "PulseWire Climate",
    pubDate: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
    link: "#environment-story",
    image:
      "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=800&q=80",
  },
  {
    title: "Open-Weight Reasoning Models Gain Traction in Enterprise Workflows",
    summary:
      "Engineering teams are increasingly pairing compact local models with specialized retrieval pipelines to cut inference latency.",
    category: "tech",
    source: "PulseWire Tech",
    pubDate: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    link: "#tech-story",
    image:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80",
  },
];

// ============================================================================
// 2. DOM Element References & Application State
// ============================================================================
const breakingTickerEl = document.getElementById("breaking-ticker");
const categoryNavEl = document.getElementById("category-nav");
const searchInputEl = document.getElementById("search-input");
const refreshBtnEl = document.getElementById("refresh-btn");
const statusBarEl = document.getElementById("status-bar");
const newsGridEl = document.getElementById("news-grid");

let allArticles = [];
let activeCategory = "all";
let searchQuery = "";

// ============================================================================
// 3. Helper Functions (Sanitization & Formatting)
// ============================================================================

/**
 * Strips HTML tags and trims long RSS descriptions into clean plain-text summaries.
 */
function cleanSummary(rawHtml, maxLength = 155) {
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = rawHtml || "";
  const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

  if (!plainText) return "Click below to read the full coverage from the publisher.";
  if (plainText.length <= maxLength) return plainText;
  return plainText.slice(0, maxLength).trimEnd() + "…";
}

/**
 * Formats an ISO or RSS date string into a readable relative or local timestamp.
 */
function formatTimeAgo(dateString) {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "Recently";

  const diffMinutes = Math.floor((Date.now() - parsed.getTime()) / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Extracts the best available image URL from an rss2json item.
 */
function extractImageUrl(item) {
  if (item.thumbnail && item.thumbnail.startsWith("http")) {
    return item.thumbnail;
  }
  if (item.enclosure && item.enclosure.link && item.enclosure.link.startsWith("http")) {
    return item.enclosure.link;
  }
  return DEFAULT_IMAGE;
}

// ============================================================================
// 4. Data Fetching Logic
// ============================================================================

/**
 * Fetches and normalizes articles for a single category from rss2json.
 */
async function fetchCategoryFeed(category, rssUrl) {
  const endpoint = `${RSS2JSON_BASE}${encodeURIComponent(rssUrl)}`;
  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${category}`);
  }

  const data = await response.json();
  if (data.status !== "ok" || !Array.isArray(data.items)) {
    throw new Error(`Invalid feed payload for ${category}`);
  }

  const feedTitle = data.feed?.title || "PulseWire Wire";

  return data.items.slice(0, 6).map((item) => ({
    title: item.title || "Untitled Report",
    summary: cleanSummary(item.description || item.content),
    category,
    source: item.author || feedTitle,
    pubDate: item.pubDate || new Date().toISOString(),
    link: item.link || "#",
    image: extractImageUrl(item),
  }));
}

/**
 * Fetches all category feeds in parallel, merges & sorts them by newest first,
 * and falls back gracefully if feeds fail or rate-limit.
 */
async function loadNews() {
  statusBarEl.textContent = "Fetching latest live headlines across all desks...";
  refreshBtnEl.disabled = true;

  const entries = Object.entries(CATEGORY_FEEDS);
  const results = await Promise.allSettled(
    entries.map(([category, url]) => fetchCategoryFeed(category, url))
  );

  let fetchedArticles = [];
  let failedFeeds = 0;

  results.forEach((result) => {
    if (result.status === "fulfilled") {
      fetchedArticles = fetchedArticles.concat(result.value);
    } else {
      failedFeeds++;
    }
  });

  const nowTime = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  // If all feeds failed (e.g., offline or API rate-limited), use fallback articles
  if (fetchedArticles.length === 0) {
    allArticles = [...FALLBACK_ARTICLES];
    statusBarEl.textContent = `Showing offline/cached wire stories (live feed unavailable) • Updated at ${nowTime}`;
  } else {
    // Sort newest articles to the top
    allArticles = fetchedArticles.sort(
      (a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime()
    );

    const partialNote =
      failedFeeds > 0 ? ` (${failedFeeds} feed(s) delayed)` : "";
    statusBarEl.textContent = `Showing ${allArticles.length} live stories${partialNote} • Last updated at ${nowTime}`;
  }

  refreshBtnEl.disabled = false;
  updateBreakingTicker(allArticles);
  renderArticles();
}

// ============================================================================
// 5. DOM Rendering Functions
// ============================================================================

/**
 * Populates #breaking-ticker with the top 3 newest headlines.
 */
function updateBreakingTicker(articles) {
  const tickerContent = breakingTickerEl.querySelector(".ticker-content");
  if (!tickerContent) return;

  const topThree = articles.slice(0, 3);
  if (topThree.length === 0) return;

  const tickerText = topThree.map((article) => article.title).join("  •  ");
  tickerContent.innerHTML = `<p>${tickerText}</p>`;
}

/**
 * Filters articles by activeCategory and searchQuery, then renders .news-card
 * elements inside #news-grid.
 */
function renderArticles() {
  const query = searchQuery.toLowerCase().trim();

  const filtered = allArticles.filter((article) => {
    const matchesCategory =
      activeCategory === "all" || article.category === activeCategory;

    const matchesSearch =
      !query ||
      article.title.toLowerCase().includes(query) ||
      article.summary.toLowerCase().includes(query) ||
      article.source.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  // Clear existing grid
  newsGridEl.innerHTML = "";

  if (filtered.length === 0) {
    newsGridEl.innerHTML = `
      <p style="grid-column: 1 / -1; color: var(--text-muted); padding: 1rem 0;">
        No articles matched your current category or search filter.
      </p>
    `;
    return;
  }

  const fragment = document.createDocumentFragment();

  filtered.forEach((article) => {
    const card = document.createElement("article");
    card.className = "news-card";

    // Image element with safe fallback if remote image fails to load
    const img = document.createElement("img");
    img.className = "card-image";
    img.src = article.image;
    img.alt = article.title;
    img.loading = "lazy";
    img.onerror = () => {
      img.onerror = null;
      img.src = DEFAULT_IMAGE;
    };

    const body = document.createElement("div");
    body.className = "card-body";

    const badge = document.createElement("span");
    badge.className = "card-badge";
    badge.textContent = article.category;

    const title = document.createElement("h2");
    title.className = "card-title";
    title.textContent = article.title;

    const summary = document.createElement("p");
    summary.className = "card-summary";
    summary.textContent = article.summary;

    const meta = document.createElement("div");
    meta.className = "card-meta";
    meta.innerHTML = `
      <span>${article.source}</span>
      <span>${formatTimeAgo(article.pubDate)}</span>
    `;

    const link = document.createElement("a");
    link.className = "card-link";
    link.href = article.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Read Full Story";

    body.append(badge, title, summary, meta, link);
    card.append(img, body);
    fragment.appendChild(card);
  });

  newsGridEl.appendChild(fragment);
}

// ============================================================================
// 6. Event Listeners & Initialization
// ============================================================================

/**
 * Handles category button clicks inside #category-nav and toggles .active.
 */
categoryNavEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;

  // Update active button state
  categoryNavEl.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
  });
  button.classList.add("active");

  // Update state and re-render
  activeCategory = button.dataset.category;
  renderArticles();
});

/**
 * Filters rendered cards in real time as the user types in #search-input.
 */
searchInputEl.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  renderArticles();
});

/**
 * Re-fetches fresh RSS articles when #refresh-btn is clicked.
 */
refreshBtnEl.addEventListener("click", () => {
  loadNews();
});

// Initial load when the page finishes parsing
document.addEventListener("DOMContentLoaded", () => {
  loadNews();
});