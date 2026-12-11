/**
 * PulseWire Newsroom & Infinite Stream Application (app.js)
 */

// ============================================================================
// 1. Massive Multi-Topic Feed Directory (Breaking + Everything Else)
// ============================================================================
const RSS2JSON_BASE = "https://api.rss2json.com/v1/api.json?rss_url=";

// Primary feeds shown in the main category tabs + Infinite News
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
  sports: [
    "https://feeds.bbci.co.uk/sport/rss.xml",
    "https://www.espn.com/espn/rss/news",
    "https://www.skysports.com/rss/12040",
  ],
  entertainment: [
    "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
    "https://variety.com/feed/",
    "https://www.hollywoodreporter.com/feed/",
  ],
  science: [
    "https://www.nasa.gov/rss/dyn/breaking_news.rss",
    "https://www.sciencedaily.com/rss/all.xml",
    "https://www.theguardian.com/culture/rss",
  ],
};

// Extra discovery feeds loaded dynamically when scrolling in Infinite News
const EXTRA_INFINITE_FEEDS = [
  { category: "gaming", url: "https://www.ign.com/rss/articles/feed" },
  { category: "gaming", url: "https://www.polygon.com/rss/index.xml" },
  { category: "space", url: "https://www.space.com/feeds/all" },
  { category: "health", url: "https://www.medicalnewstoday.com/newsfeeds/rss/medical_all.xml" },
  { category: "lifestyle", url: "https://www.theguardian.com/lifeandstyle/rss" },
  { category: "books & arts", url: "https://www.nytimes.com/svc/collections/v1/publish/https://www.nytimes.com/section/arts/rss.xml" },
  { category: "startups", url: "https://news.ycombinator.com/rss" },
  { category: "world", url: "https://feeds.npr.org/1004/rss.xml" },
];

const DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=900&q=80";

const FALLBACK_ARTICLES = [
  {
    title: "Central Banks Signal Data-Dependent Rate Path Amid Shifting Inflation",
    summary:
      "Policymakers emphasized caution as global bond yields fluctuate and manufacturing indicators show mixed regional momentum.",
    category: "finance",
    source: "PulseWire Markets",
    pubDate: new Date().toISOString(),
    link: "#finance-story",
    image:
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Open-Weight Reasoning Models Gain Traction in Enterprise Workflows",
    summary:
      "Engineering teams are increasingly pairing compact local models with specialized retrieval pipelines to cut inference latency.",
    category: "tech",
    source: "PulseWire Tech",
    pubDate: new Date().toISOString(),
    link: "#tech-story",
    image:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80",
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

// Infinite Reels Modal Elements
const infiniteNewsBtn = document.getElementById("infinite-news-btn");
const reelsModalEl = document.getElementById("infinite-reels-modal");
const reelsFeedEl = document.getElementById("reels-feed");
const reelsCounterEl = document.getElementById("reels-counter");
const reelsShuffleBtn = document.getElementById("reels-shuffle-btn");
const closeReelsBtn = document.getElementById("close-reels-btn");

let allArticles = [];
let seenTitleSet = new Set();
let activeCategory = "all";
let searchQuery = "";

// Infinite News stream state
let infinitePool = [];
let reelsRenderedCount = 0;
let extraFeedCursor = 0;
let isFetchingMoreReels = false;

// ============================================================================
// 3. Helpers
// ============================================================================
function cleanSummary(rawHtml, maxLength = 220) {
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = rawHtml || "";
  const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();

  if (!plainText) return "Tap Read Full Story to open the complete report from the publisher.";
  if (plainText.length <= maxLength) return plainText;
  return plainText.slice(0, maxLength).trimEnd() + "…";
}

function formatTimeAgo(dateString) {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "Live";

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

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ============================================================================
// 4. RSS + Live Wikipedia Discovery Fetchers
// ============================================================================
async function fetchSingleFeed(category, rssUrl, limit = 15) {
  const endpoint = `${RSS2JSON_BASE}${encodeURIComponent(rssUrl)}`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const data = await response.json();
  if (data.status !== "ok" || !Array.isArray(data.items)) {
    throw new Error("Invalid feed");
  }

  const feedTitle = data.feed?.title || "PulseWire Global";

  return data.items.slice(0, limit).map((item) => ({
    title: (item.title || "Untitled Story").trim(),
    summary: cleanSummary(item.description || item.content),
    category,
    source: item.author || feedTitle,
    pubDate: item.pubDate || new Date().toISOString(),
    link: item.link || "#",
    image: extractImageUrl(item),
  }));
}

/**
 * Fetches live random Wikipedia summaries so Infinite News literally never runs out
 * of fresh knowledge, history, science, pop culture, and world facts!
 */
async function fetchWikipediaDiscoveryBatch(count = 6) {
  const requests = Array.from({ length: count }, () =>
    fetch("https://en.wikipedia.org/api/rest_v1/page/random/summary")
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
  );

  const pages = await Promise.all(requests);
  return pages
    .filter((p) => p && p.title && p.extract)
    .map((p) => ({
      title: p.title,
      summary: cleanSummary(p.extract, 260),
      category: "discovery & knowledge",
      source: "Wikipedia Live",
      pubDate: new Date().toISOString(),
      link: p.content_urls?.desktop?.page || "https://en.wikipedia.org",
      image: p.originalimage?.source || p.thumbnail?.source || DEFAULT_IMAGE,
    }));
}

function addUniqueArticles(articles) {
  const added = [];
  articles.forEach((article) => {
    const key = article.title.toLowerCase();
    if (!seenTitleSet.has(key)) {
      seenTitleSet.add(key);
      allArticles.push(article);
      added.push(article);
    }
  });
  return added;
}

async function loadNews() {
  statusBarEl.textContent = "Loading breaking news, sports, entertainment, science & tech...";
  refreshBtnEl.disabled = true;
  seenTitleSet.clear();
  allArticles = [];

  const feedJobs = Object.entries(CATEGORY_FEEDS).flatMap(([category, urls]) =>
    urls.map((url) => fetchSingleFeed(category, url, 12))
  );

  const results = await Promise.allSettled(feedJobs);

  results.forEach((result) => {
    if (result.status === "fulfilled") {
      addUniqueArticles(result.value);
    }
  });

  const nowTime = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  if (allArticles.length === 0) {
    addUniqueArticles(FALLBACK_ARTICLES);
    statusBarEl.textContent = `Showing cached stories • Updated at ${nowTime}`;
  } else {
    allArticles.sort(
      (a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime()
    );
    statusBarEl.textContent = `Loaded ${allArticles.length} stories across 8 desks • Click "∞ Infinite News" for endless Reels feed • Updated ${nowTime}`;
  }

  refreshBtnEl.disabled = false;
  updateBreakingTicker(allArticles);
  renderGridArticles();
}

// ============================================================================
// 5. Standard Grid Rendering
// ============================================================================
function updateBreakingTicker(articles) {
  const tickerContent = breakingTickerEl.querySelector(".ticker-content");
  if (!tickerContent) return;

  const topThree = articles.slice(0, 4);
  if (topThree.length === 0) return;

  tickerContent.innerHTML = `<p>${topThree.map((a) => a.title).join("  •  ")}</p>`;
}

function renderGridArticles() {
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

  newsGridEl.innerHTML = "";

  if (filtered.length === 0) {
    newsGridEl.innerHTML = `
      <p style="grid-column: 1 / -1; color: var(--text-muted); padding: 1rem 0;">
        No articles matched your filter. Try clicking "∞ Infinite News" for unlimited stories!
      </p>
    `;
    return;
  }

  const fragment = document.createDocumentFragment();

  filtered.forEach((article) => {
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
    fragment.appendChild(card);
  });

  newsGridEl.appendChild(fragment);
}

// ============================================================================
// 6. Infinite News Reels Engine (Unlimited Vertical Swipe Stream)
// ============================================================================
function createReelSlide(article, indexNumber) {
  const slide = document.createElement("div");
  slide.className = "reel-slide";
  slide.dataset.index = indexNumber;

  const card = document.createElement("article");
  card.className = "reel-card";

  const img = document.createElement("img");
  img.className = "reel-image";
  img.src = article.image;
  img.alt = article.title;
  img.loading = "lazy";
  img.onerror = () => {
    img.onerror = null;
    img.src = DEFAULT_IMAGE;
  };

  const content = document.createElement("div");
  content.className = "reel-content";

  content.innerHTML = `
    <div>
      <div class="reel-tag-row">
        <span class="reel-badge">${article.category}</span>
        <span class="reel-source">${article.source} • ${formatTimeAgo(article.pubDate)}</span>
      </div>
      <h2 class="reel-title"></h2>
      <p class="reel-summary"></p>
    </div>
    <div class="reel-footer">
      <span class="reel-hint">Swipe / Scroll down for next ↑↓</span>
      <a class="reel-read-btn" href="${article.link}" target="_blank" rel="noopener noreferrer">
        Read Full Story ↗
      </a>
    </div>
  `;

  content.querySelector(".reel-title").textContent = article.title;
  content.querySelector(".reel-summary").textContent = article.summary;

  card.append(img, content);
  slide.appendChild(card);
  return slide;
}

/**
 * Fetches brand-new stories from extra RSS feeds + Wikipedia whenever the user
 * gets close to the end of the current Reels queue.
 */
async function fetchMoreInfiniteContent() {
  if (isFetchingMoreReels) return;
  isFetchingMoreReels = true;

  try {
    const newItems = [];

    // 1. Pull next extra RSS feed if any remain
    if (extraFeedCursor < EXTRA_INFINITE_FEEDS.length) {
      const nextFeed = EXTRA_INFINITE_FEEDS[extraFeedCursor++];
      try {
        const rssStories = await fetchSingleFeed(nextFeed.category, nextFeed.url, 15);
        newItems.push(...addUniqueArticles(rssStories));
      } catch (_) {
        // Ignore single-feed errors and keep going
      }
    }

    // 2. Always mix in fresh live Wikipedia discovery stories so it NEVER runs out
    const wikiStories = await fetchWikipediaDiscoveryBatch(6);
    newItems.push(...addUniqueArticles(wikiStories));

    if (newItems.length > 0) {
      infinitePool.push(...shuffleArray(newItems));
    }
  } finally {
    isFetchingMoreReels = false;
  }
}

function appendReelsBatch(count = 6) {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < count; i++) {
    if (reelsRenderedCount >= infinitePool.length) break;
    const article = infinitePool[reelsRenderedCount];
    reelsRenderedCount++;
    fragment.appendChild(createReelSlide(article, reelsRenderedCount));
  }

  reelsFeedEl.appendChild(fragment);

  // Pre-fetch more live stories whenever fewer than 8 unseen slides remain
  if (infinitePool.length - reelsRenderedCount < 8) {
    fetchMoreInfiniteContent().then(() => {
      // Append newly fetched slides immediately if user is already waiting at bottom
      if (infinitePool.length - reelsRenderedCount > 0 && reelsFeedEl.children.length < reelsRenderedCount + 4) {
        const extraFrag = document.createDocumentFragment();
        while (reelsRenderedCount < infinitePool.length) {
          const item = infinitePool[reelsRenderedCount];
          reelsRenderedCount++;
          extraFrag.appendChild(createReelSlide(item, reelsRenderedCount));
        }
        reelsFeedEl.appendChild(extraFrag);
      }
    });
  }
}

function openInfiniteNews(shuffle = true) {
  infinitePool = shuffle ? shuffleArray(allArticles) : [...allArticles];
  reelsFeedEl.innerHTML = "";
  reelsRenderedCount = 0;

  reelsModalEl.classList.remove("hidden");
  reelsModalEl.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";

  appendReelsBatch(8);
  fetchMoreInfiniteContent();
  reelsCounterEl.textContent = `1 / ∞`;
}

function closeInfiniteNews() {
  reelsModalEl.classList.add("hidden");
  reelsModalEl.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

// ============================================================================
// 7. Event Listeners
// ============================================================================
categoryNavEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;

  categoryNavEl.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
  });
  button.classList.add("active");

  activeCategory = button.dataset.category;
  renderGridArticles();
});

searchInputEl.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  renderGridArticles();
});

refreshBtnEl.addEventListener("click", () => {
  loadNews();
});

// Open / Shuffle / Close Infinite News Reels
infiniteNewsBtn.addEventListener("click", () => openInfiniteNews(true));
reelsShuffleBtn.addEventListener("click", () => openInfiniteNews(true));
closeReelsBtn.addEventListener("click", closeInfiniteNews);

// Update slide counter & auto-load next batch as user scrolls inside Reels
reelsFeedEl.addEventListener("scroll", () => {
  const slideHeight = reelsFeedEl.clientHeight || 1;
  const currentSlide = Math.round(reelsFeedEl.scrollTop / slideHeight) + 1;
  reelsCounterEl.textContent = `${currentSlide} / ∞`;

  if (reelsFeedEl.scrollTop + slideHeight * 3 >= reelsFeedEl.scrollHeight) {
    appendReelsBatch(6);
  }
});

// Keyboard support (Escape to close, ArrowDown/ArrowUp to flip stories)
document.addEventListener("keydown", (event) => {
  if (reelsModalEl.classList.contains("hidden")) return;

  if (event.key === "Escape") {
    closeInfiniteNews();
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    reelsFeedEl.scrollBy({ top: reelsFeedEl.clientHeight, behavior: "smooth" });
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    reelsFeedEl.scrollBy({ top: -reelsFeedEl.clientHeight, behavior: "smooth" });
  }
});

document.addEventListener("DOMContentLoaded", () => {
  loadNews();
});