// מושך כתבות מפידי RSS של אתרי חדשות ישראליים ושומר אותן ב-data/news.json
// רץ ב-Node 18 ומעלה, בלי תלויות חיצוניות.
import { writeFile, mkdir } from "node:fs/promises";

// הקטגוריות הספציפיות קודם: כשאותה כתבה מופיעה בכמה פידים, נשמרת הקטגוריה הראשונה
export const FEEDS = [
  { source: "ynet", category: "ספורט", url: "https://www.ynet.co.il/Integration/StoryRss3.xml" },
  { source: "ynet", category: "כלכלה", url: "https://www.ynet.co.il/Integration/StoryRss6.xml" },
  { source: "ynet", category: "מגזין", url: "https://www.ynet.co.il/Integration/StoryRss545.xml" },
  { source: "ynet", category: "חדשות", url: "https://www.ynet.co.il/Integration/StoryRss2.xml" },
  { source: "מעריב", category: "חדשות", url: "https://www.maariv.co.il/Rss/RssChadashot" },
  { source: "וואלה", category: "חדשות", url: "https://www.walla.co.il/rss/feed/news/israel" },
  { source: "ישראל היום", category: "חדשות", url: "https://www.israelhayom.co.il/rss.xml" },
];

const MAX_ITEMS = 300;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // שבוע

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]).trim() : "";
}

function attr(xml, tagName, attrName, filter) {
  const re = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
  for (const t of xml.match(re) || []) {
    if (filter && !filter.test(t)) continue;
    const m = t.match(new RegExp(`${attrName}\\s*=\\s*["']([^"']+)["']`, "i"));
    if (m) return decode(m[1]);
  }
  return "";
}

function stripHtml(html) {
  return decode(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findImage(item, rawDesc) {
  return (
    attr(item, "enclosure", "url", /type\s*=\s*["']image/i) ||
    attr(item, "media:content", "url") ||
    attr(item, "media:thumbnail", "url") ||
    attr(decode(rawDesc), "img", "src") ||
    ""
  );
}

export function parseFeed(xml, feed) {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  return items
    .map((item) => {
      const rawDesc = (item.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || "";
      const date = new Date(tag(item, "pubDate") || tag(item, "dc:date"));
      const link = tag(item, "link") || tag(item, "guid");
      return {
        title: stripHtml(tag(item, "title")),
        link,
        description: stripHtml(rawDesc).slice(0, 300),
        image: findImage(item, rawDesc),
        date: isNaN(date) ? null : date.toISOString(),
        source: feed.source,
        category: feed.category,
      };
    })
    .filter((a) => a.title && /^https?:\/\//.test(a.link));
}

async function fetchFeed(feed) {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (HebrewNewsBot; +https://github.com)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text(), feed);
}

export function mergeArticles(lists, now = Date.now()) {
  const seen = new Map();
  for (const a of lists.flat()) {
    const key = a.link.split("?")[0];
    if (!seen.has(key)) seen.set(key, a);
  }
  return [...seen.values()]
    .filter((a) => !a.date || now - new Date(a.date) < MAX_AGE_MS)
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .slice(0, MAX_ITEMS);
}

async function main() {
  const results = await Promise.allSettled(FEEDS.map(fetchFeed));
  const lists = [];
  results.forEach((r, i) => {
    const f = FEEDS[i];
    if (r.status === "fulfilled") {
      console.log(`✓ ${f.source} / ${f.category}: ${r.value.length}`);
      lists.push(r.value);
    } else {
      console.warn(`✗ ${f.source} / ${f.category}: ${r.reason.message}`);
    }
  });
  if (!lists.length) throw new Error("לא הצלחתי למשוך אף פיד");

  const articles = mergeArticles(lists);
  await mkdir("data", { recursive: true });
  await writeFile(
    "data/news.json",
    JSON.stringify({ updated: new Date().toISOString(), articles }, null, 1)
  );
  console.log(`נשמרו ${articles.length} כתבות`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
