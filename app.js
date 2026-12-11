/**
 * PulseWire Newsroom Application (app.js)
 * Connects to index.html and style.css with infinite scroll like a social feed.
 */

// ============================================================================
// 1. Configuration & Multi-Source RSS Feeds
// ============================================================================
const RSS2JSON_BASE = "https://api.rss2json.com/v1/api.json?rss_url=";
const BATCH_SIZE = 12; // Number of cards loaded per scroll batch

const CATEGORY_FEEDS = {
  finance: [
    "https://feeds.bbci.co.uk/news/business/rss.xml",
    "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    "https://feeds.marketwatch.com/marketwatch/topstories/",
  ],
  politics: [
    "https://feeds.bbci.co.uk/news/politics/rss.xml",
    "https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml",
    "https://feeds.npr.org/1014/rss.xml",
  ],
  geopolitics: [
    "https://feeds.bbci.co.uk/news/world/rss.xml",
    "https://www.aljazeera.com/xml/rss/all.xml",
    "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
  ],
  environment: [
    "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
    "https://www.theguardian.com/environment/rss",
    "https://rss.nytimes.com/services/xml/rss/nyt/Climate.xml",
  ],
  tech: [
    "https://feeds.bbci.co.uk/news/technology/rss.xml",
    "https://techcrunch.com/feed/",
    "https://www.theverge.com/rss/index.xml",
  ],
};

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=800&q=80";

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
// 2. DOM References & Infinite Scroll State
// ============================================================================
const breakingTickerEl = document.getElementById("breaking-ticker");
const categoryNavEl = document.getElementById("category-nav");
const searchInputEl = document.getElementById("search-input");
const refreshBtnEl = document.getElementById("refresh-btn");
const statusBarEl = document.getElementById("status-bar");
const newsGridEl = document.getElementById("news-grid");

// Create an invisible bottom trigger element for infinite scrolling
const scrollSentinel = document.createElement("div");
scrollSentinel.id = "scroll-sentinel";
scrollSentinel.style.height = "40px";
scrollSentinel.style.marginTop = "20px";
scrollSentinel.style.textAlign = "center";
scrollSentinel.style.color = "var(--text-muted)";
scrollSentinel.style.fontSize = "0.9rem";
newsGridEl.insertAdjacentElement("afterend", scrollSentinel);

let allArticles = [];
let filteredArticles = [];
let renderedCount = 0;
let activeCategory = "all";
let searchQuery = "";
let isAppending = false;

// ============================================================================
// 3. Helper Functions
// ============================================================================
function cleanSummary(rawHtml, maxLength = 155) {
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = rawHtml || "";
  const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

  if (!plainText) return "Click below to read the full coverage from the publisher.";
  if (plainText.length <= maxLength) return plainText;
  return plainText.slice(0, maxLength).trimEnd() + "…";
}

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
async function fetchSingleFeed(category, rssUrl) {
  const endpoint = `${RSS2JSON_BASE}${encodeURIComponent(rssUrl)}`;
  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${rssUrl}`);
  }

  const data = await response.json();
  if (data.status !== "ok" || !Array.isArray(data.items)) {
    throw new Error(`Invalid feed payload for ${rssUrl}`);
  }

  const feedTitle = data.feed?.title || "PulseWire Wire";

  // Pull up to 25 items per feed so there is a deep pool to scroll through
  return data.items.slice(0, 25).map((item) => ({
    title: (item.title || "Untitled Report").trim(),
    summary: cleanSummary(item.description || item.content),
    category,
    source: item.author || feedTitle,
    pubDate: item.pubDate || new Date().toISOString(),
    link: item.link || "#",
    image: extractImageUrl(item),
  }));
}

async function loadNews() {
  statusBarEl.textContent = "Fetching live wire feed across all desks...";
  refreshBtnEl.disabled = true;

  const feedJobs = Object.entries(CATEGORY_FEEDS).flatMap(([category, urls]) =>
    urls.map((url) => fetchSingleFeed(category, url))
  );

  const results = await Promise.allSettled(feedJobs);

  let fetchedArticles = [];
  let failedFeeds = 0;

  results.forEach((result) => {
    if (result.status === "fulfilled") {
      fetchedArticles = fetchedArticles.concat(result.value);
    } else {
      failedFeeds++;
    }
  });

  const seenTitles = new Set();
  fetchedArticles = fetchedArticles.filter((article) => {
    const key = article.title.toLowerCase();
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });

  const nowTime = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  if (fetchedArticles.length === 0) {
    allArticles = [...FALLBACK_ARTICLES];
    statusBarEl.textContent = `Showing cached wire stories • Updated at ${nowTime}`;
  } else {
    allArticles = fetchedArticles.sort(
      (a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime()
    );

    const partialNote =
      failedFeeds > 0 ? ` (${failedFeeds} source(s) delayed)` : "";
    statusBarEl.textContent = `Infinite feed ready: ${allArticles.length} stories loaded${partialNote} • Updated at ${nowTime}`;
  }

  refreshBtnEl.disabled = false;
  updateBreakingTicker(allArticles);
  resetAndRenderFeed();
}

// ============================================================================
// 5. Infinite Scroll Rendering Functions
// ============================================================================
function updateBreakingTicker(articles) {
  const tickerContent = breakingTickerEl.querySelector(".ticker-content");
  if (!tickerContent) return;

  const topThree = articles.slice(0, 3);
  if (topThree.length === 0) return;

  const tickerText = topThree.map((article) => article.title).join("  •  ");
  tickerContent.innerHTML = `<p>${tickerText}</p>`;
}

function createCardElement(article) {
  const card = document.createElement("article");
  card.className = "news-card";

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
  return card;
}

/**
 * Resets the grid when category or search changes, then loads the first batch.
 */
function resetAndRenderFeed() {
  const query = searchQuery.toLowerCase().trim();

  filteredArticles = allArticles.filter((article) => {
    const matchesCategory =
      activeCategory === "all" || article.category === activeCategory;

    const matchesSearch =
      !query ||
      article.title.toLowerCase().includes(query) ||
      article.summary.toLowerCase().includes(query) ||
      article.source.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  newsGridEl.innerHTML = "";
  renderedCount = 0;

  if (filteredArticles.length === 0) {
    newsGridEl.innerHTML = `
      <p style="grid-column: 1 / -1; color: var(--text-muted); padding: 1rem 0;">
        No articles matched your current category or search filter.
      </p>
    `;
    scrollSentinel.textContent = "";
    return;
  }

  appendNextBatch();
}

/**
 * Appends the next BATCH_SIZE cards to #news-grid.
 * Loops seamlessly through the pool so scrolling never stops.
 */
function appendNextBatch() {
  if (isAppending || filteredArticles.length === 0) return;
  isAppending = true;
  scrollSentinel.textContent = "Loading more stories...";

  const fragment = document.createDocumentFragment();
  const totalPool = filteredArticles.length;

  for (let i = 0; i < BATCH_SIZE; i++) {
    // Modulo (%) makes the feed loop endlessly like Reels once all unique stories are seen
    const article = filteredArticles[(renderedCount + i) % totalPool];
    fragment.appendChild(createCardElement(article));
  }

  newsGridEl.appendChild(fragment);
  renderedCount += BATCH_SIZE;
  isAppending = false;
  scrollSentinel.textContent = "Scroll down for more stories ↓";
}

// ============================================================================
// 6. Infinite Scroll Observer & Event Listeners
// ============================================================================

// Triggers appendNextBatch() automatically before the user reaches the bottom
const infiniteObserver = new IntersectionObserver(
  (entries) => {
    if (entries[0].isIntersecting) {
      appendNextBatch();
    }
  },
  {
    rootMargin: "300px", // Pre-loads the next batch 300px before hitting the bottom
  }
);

infiniteObserver.observe(scrollSentinel);

categoryNavEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;

  categoryNavEl.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
  });
  button.classList.add("active");

  activeCategory = button.dataset.category;
  resetAndRenderFeed();
});

searchInputEl.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  resetAndRenderFeed();
});

refreshBtnEl.addEventListener("click", () => {
  loadNews();
});

document.addEventListener("DOMContentLoaded", () => {
  loadNews();
});
/**
 * PulseWire Newsroom Application (app.js)
 * Keeps original PulseWire layout + adds unlimited scroll mode on "Infinite News".
 */

// ============================================================================
// 1. Configuration & RSS Feed Sources
// ============================================================================
const RSS2JSON_BASE = "https://api.rss2json.com/v1/api.json?rss_url=";

// Core breaking news categories (shown in All, Finance, Politics, etc.)
const CATEGORY_FEEDS = {
  finance: [
    "https://feeds.bbci.co.uk/news/business/rss.xml",
    "https://www.cnbc.com/id/100003114/device/rss/rss.html",
  ],
  politics: [
    "https://feeds.bbci.co.uk/news/politics/rss.xml",
    "https://feeds.npr.org/1014/rss.xml",
  ],
  geopolitics: [
    "https://feeds.bbci.co.uk/news/world/rss.xml",
    "https://www.aljazeera.com/xml/rss/all.xml",
  ],
  environment: [
    "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
    "https://www.theguardian.com/environment/rss",
  ],
  tech: [
    "https://feeds.bbci.co.uk/news/technology/rss.xml",
    "https://techcrunch.com/feed/",
  ],
};

// Extra non-breaking topics loaded automatically when "Infinite News" is active
const INFINITE_EXTRA_FEEDS = [
  { category: "sports", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  { category: "entertainment", url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml" },
  { category: "science", url: "https://www.sciencedaily.com/rss/all.xml" },
  { category: "space", url: "https://www.nasa.gov/rss/dyn/breaking_news.rss" },
  { category: "gaming", url: "https://www.ign.com/rss/articles/feed" },
  { category: "culture", url: "https://www.theguardian.com/culture/rss" },
  { category: "movies & tv", url: "https://variety.com/feed/" },
  { category: "sports", url: "https://www.espn.com/espn/rss/news" },
  { category: "space", url: "https://www.space.com/feeds/all" },
  { category: "lifestyle", url: "https://www.theguardian.com/lifeandstyle/rss" },
  { category: "tech & startups", url: "https://www.theverge.com/rss/index.xml" },
  { category: "world", url: "https://feeds.npr.org/1004/rss.xml" },
];

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=800&q=80";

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
// 2. DOM References & State
// ============================================================================
const breakingTickerEl = document.getElementById("breaking-ticker");
const categoryNavEl = document.getElementById("category-nav");
const searchInputEl = document.getElementById("search-input");
const refreshBtnEl = document.getElementById("refresh-btn");
const statusBarEl = document.getElementById("status-bar");
const newsGridEl = document.getElementById("news-grid");

// Bottom scroll trigger for Infinite News mode
const scrollSentinel = document.createElement("div");
scrollSentinel.style.height = "30px";
scrollSentinel.style.marginTop = "20px";
scrollSentinel.style.textAlign = "center";
scrollSentinel.style.color = "var(--text-muted)";
scrollSentinel.style.fontSize = "0.9rem";
newsGridEl.insertAdjacentElement("afterend", scrollSentinel);

let coreArticles = [];     // Breaking news categories
let infiniteArticles = []; // Mixed pool (breaking + sports, entertainment, science, etc.)
let seenTitles = new Set();
let activeCategory = "all";
let searchQuery = "";

let infiniteRendered = 0;
let extraFeedIndex = 0;
let isLoadingMore = false;

// ============================================================================
// 3. Helper Functions
// ============================================================================
function cleanSummary(rawHtml, maxLength = 155) {
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = rawHtml || "";
  const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

  if (!plainText) return "Click below to read the full coverage from the publisher.";
  if (plainText.length <= maxLength) return plainText;
  return plainText.slice(0, maxLength).trimEnd() + "…";
}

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

function extractImageUrl(item) {
  if (item.thumbnail && item.thumbnail.startsWith("http")) return item.thumbnail;
  if (item.enclosure && item.enclosure.link && item.enclosure.link.startsWith("http")) {
    return item.enclosure.link;
  }
  return DEFAULT_IMAGE;
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ============================================================================
// 4. Data Fetching Logic
// ============================================================================
async function fetchSingleFeed(category, rssUrl, limit = 15) {
  const endpoint = `${RSS2JSON_BASE}${encodeURIComponent(rssUrl)}`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const data = await response.json();
  if (data.status !== "ok" || !Array.isArray(data.items)) {
    throw new Error("Invalid feed");
  }

  const feedTitle = data.feed?.title || "PulseWire Wire";

  return data.items.slice(0, limit).map((item) => ({
    title: (item.title || "Untitled Report").trim(),
    summary: cleanSummary(item.description || item.content),
    category,
    source: item.author || feedTitle,
    pubDate: item.pubDate || new Date().toISOString(),
    link: item.link || "#",
    image: extractImageUrl(item),
  }));
}

function addUnique(items, targetList) {
  const added = [];
  items.forEach((item) => {
    const key = item.title.toLowerCase();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      targetList.push(item);
      added.push(item);
    }
  });
  return added;
}

async function loadNews() {
  statusBarEl.textContent = "Fetching latest live headlines across all desks...";
  refreshBtnEl.disabled = true;
  seenTitles.clear();
  coreArticles = [];
  infiniteArticles = [];
  extraFeedIndex = 0;

  const jobs = Object.entries(CATEGORY_FEEDS).flatMap(([category, urls]) =>
    urls.map((url) => fetchSingleFeed(category, url, 12))
  );

  const results = await Promise.allSettled(jobs);

  results.forEach((result) => {
    if (result.status === "fulfilled") {
      addUnique(result.value, coreArticles);
    }
  });

  const nowTime = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  if (coreArticles.length === 0) {
    addUnique(FALLBACK_ARTICLES, coreArticles);
    statusBarEl.textContent = `Showing cached wire stories • Updated at ${nowTime}`;
  } else {
    coreArticles.sort(
      (a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime()
    );
    statusBarEl.textContent = `Showing ${coreArticles.length} breaking stories • Click "∞ Infinite News" for unlimited all-topic scroll • Updated ${nowTime}`;
  }

  // Seed Infinite News with shuffled breaking news + first batch of extra topics
  infiniteArticles = shuffle(coreArticles);
  refreshBtnEl.disabled = false;
  updateBreakingTicker(coreArticles);
  renderView();
}

/**
 * Pulls new feeds (Sports, Entertainment, Science, Space, Gaming, etc.)
 * as you scroll down in "Infinite News" mode.
 */
async function fetchMoreForInfiniteMode() {
  if (isLoadingMore) return;
  isLoadingMore = true;
  scrollSentinel.textContent = "Loading more stories from across the web...";

  try {
    // Fetch 2 new extra RSS feeds per scroll batch
    const batchFeeds = INFINITE_EXTRA_FEEDS.slice(extraFeedIndex, extraFeedIndex + 2);
    extraFeedIndex += 2;

    if (batchFeeds.length > 0) {
      const results = await Promise.allSettled(
        batchFeeds.map((f) => fetchSingleFeed(f.category, f.url, 20))
      );

      let newlyAdded = [];
      results.forEach((res) => {
        if (res.status === "fulfilled") {
          newlyAdded = newlyAdded.concat(addUnique(res.value, infiniteArticles));
        }
      });

      if (newlyAdded.length > 0) {
        // Shuffle newly fetched items so topics stay varied
        const tail = shuffle(newlyAdded);
        infiniteArticles.splice(infiniteArticles.length - newlyAdded.length, newlyAdded.length, ...tail);
      }
    }
  } finally {
    isLoadingMore = false;
  }
}

// ============================================================================
// 5. Card & Grid Rendering
// ============================================================================
function updateBreakingTicker(articles) {
  const tickerContent = breakingTickerEl.querySelector(".ticker-content");
  if (!tickerContent) return;

  const topThree = articles.slice(0, 3);
  if (topThree.length === 0) return;

  tickerContent.innerHTML = `<p>${topThree.map((a) => a.title).join("  •  ")}</p>`;
}

function buildNewsCard(article) {
  const card = document.createElement("article");
  card.className = "news-card";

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
  return card;
}

function matchesSearch(article, query) {
  if (!query) return true;
  return (
    article.title.toLowerCase().includes(query) ||
    article.summary.toLowerCase().includes(query) ||
    article.category.toLowerCase().includes(query) ||
    article.source.toLowerCase().includes(query)
  );
}

/**
 * Renders either the standard category view OR the Infinite News stream.
 */
function renderView() {
  const query = searchQuery.toLowerCase().trim();
  newsGridEl.innerHTML = "";
  infiniteRendered = 0;

  if (activeCategory === "infinite") {
    statusBarEl.textContent = "∞ Infinite News Mode: Breaking news + Sports, Entertainment, Science, Space, Gaming & Culture";
    appendInfiniteCards(12);
    fetchMoreForInfiniteMode();
    return;
  }

  scrollSentinel.textContent = "";

  const filtered = coreArticles.filter((article) => {
    const catOk = activeCategory === "all" || article.category === activeCategory;
    return catOk && matchesSearch(article, query);
  });

  if (filtered.length === 0) {
    newsGridEl.innerHTML = `
      <p style="grid-column: 1 / -1; color: var(--text-muted); padding: 1rem 0;">
        No articles matched your current filter.
      </p>
    `;
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((article) => fragment.appendChild(buildNewsCard(article)));
  newsGridEl.appendChild(fragment);
}

/**
 * Appends more mixed-topic cards to #news-grid during Infinite News mode.
 */
async function appendInfiniteCards(batchSize = 12) {
  if (activeCategory !== "infinite") return;

  const query = searchQuery.toLowerCase().trim();
  const pool = infiniteArticles.filter((a) => matchesSearch(a, query));
  if (pool.length === 0) return;

  // If user is getting close to the end of fetched stories, pull more feeds
  if (pool.length - infiniteRendered < batchSize && extraFeedIndex < INFINITE_EXTRA_FEEDS.length) {
    await fetchMoreForInfiniteMode();
  }

  const updatedPool = infiniteArticles.filter((a) => matchesSearch(a, query));
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < batchSize; i++) {
    const item = updatedPool[(infiniteRendered + i) % updatedPool.length];
    fragment.appendChild(buildNewsCard(item));
  }

  newsGridEl.appendChild(fragment);
  infiniteRendered += batchSize;
  scrollSentinel.textContent = `Loaded ${infiniteRendered} stories • Keep scrolling for more ↓`;
}

// ============================================================================
// 6. Infinite Scroll Observer & Event Listeners
// ============================================================================
const bottomObserver = new IntersectionObserver(
  (entries) => {
    if (entries[0].isIntersecting && activeCategory === "infinite") {
      appendInfiniteCards(12);
    }
  },
  { rootMargin: "350px" }
);

bottomObserver.observe(scrollSentinel);

categoryNavEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;

  categoryNavEl.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
  });
  button.classList.add("active");

  activeCategory = button.dataset.category;
  renderView();
});

searchInputEl.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  renderView();
});

refreshBtnEl.addEventListener("click", () => {
  loadNews();
});

document.addEventListener("DOMContentLoaded", () => {
  loadNews();
});