// אתר "מבזק" – קורא את data/news.json (שמתעדכן אוטומטית) ומציג אותו
const DATA_URL = "data/news.json";
const PAGE_SIZE = 24;
const REFRESH_MS = 5 * 60 * 1000;
const CATEGORIES = ["הכל", "חדשות", "כלכלה", "ספורט", "מגזין"];

const state = { articles: [], category: "הכל", source: "הכל", query: "", shown: PAGE_SIZE };
const $ = (id) => document.getElementById(id);

// ---------- זמן בעברית ----------
const rtf = new Intl.RelativeTimeFormat("he", { numeric: "auto" });
function timeAgo(iso) {
  if (!iso) return "";
  const mins = Math.round((Date.now() - new Date(iso)) / 60000);
  if (mins < 1) return "עכשיו";
  if (mins < 60) return rtf.format(-mins, "minute");
  const hours = Math.round(mins / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}
const clock = (iso) =>
  new Date(iso).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

// ---------- טעינה ----------
async function load() {
  try {
    const res = await fetch(`${DATA_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.articles = data.articles || [];
    $("updated").textContent = data.updated ? `עודכן ב-${clock(data.updated)}` : "";
    renderSources();
    renderTicker();
    render();
  } catch (e) {
    console.error(e);
    if (!state.articles.length) $("status").textContent = "לא הצלחנו לטעון חדשות כרגע. נסו לרענן בעוד רגע.";
  }
}

// ---------- סינון ----------
function filtered() {
  const q = state.query.trim().toLowerCase();
  return state.articles.filter(
    (a) =>
      (state.category === "הכל" || a.category === state.category) &&
      (state.source === "הכל" || a.source === state.source) &&
      (!q || `${a.title} ${a.description}`.toLowerCase().includes(q))
  );
}

// ---------- ציור ----------
function makeCard(a) {
  const node = $("card-tpl").content.firstElementChild.cloneNode(true);
  node.href = a.link;
  const img = node.querySelector("img");
  const box = node.querySelector(".card-img");
  box.dataset.source = a.source;
  if (a.image) {
    img.src = a.image;
    img.onerror = () => { img.remove(); box.classList.add("noimg"); };
  } else {
    img.remove();
    box.classList.add("noimg");
  }
  node.querySelector(".badge").textContent = a.source;
  node.querySelector(".cat").textContent = a.category;
  node.querySelector(".card-title").textContent = a.title;
  node.querySelector(".card-desc").textContent = a.description;
  const t = node.querySelector(".card-time");
  if (a.date) {
    t.dateTime = a.date;
    t.textContent = timeAgo(a.date);
  }
  return node;
}

function render() {
  const list = filtered();
  const hero = $("hero");
  const grid = $("grid");
  hero.replaceChildren();
  grid.replaceChildren();

  if (!list.length) {
    $("status").textContent = state.articles.length ? "לא נמצאו כתבות שמתאימות לחיפוש." : "החדשות בדרך...";
    $("more").hidden = true;
    return;
  }
  $("status").textContent = "";

  // הכתבה הראשית: החדשה ביותר שיש לה תמונה
  const heroIdx = list.findIndex((a) => a.image);
  const rest = [...list];
  if (heroIdx > -1 && !state.query) hero.append(makeCard(rest.splice(heroIdx, 1)[0]));

  rest.slice(0, state.shown).forEach((a) => grid.append(makeCard(a)));
  $("more").hidden = rest.length <= state.shown;
}

function renderTicker() {
  const items = state.articles.filter((a) => a.date).slice(0, 12);
  $("ticker").replaceChildren(
    ...items.map((a) => {
      const link = document.createElement("a");
      link.href = a.link;
      link.target = "_blank";
      link.rel = "noopener";
      const t = document.createElement("time");
      t.textContent = clock(a.date);
      link.append(t, a.title);
      return link;
    })
  );
}

function renderSources() {
  const sources = ["הכל", ...new Set(state.articles.map((a) => a.source))];
  $("sources").replaceChildren(
    ...sources.map((s) => {
      const b = document.createElement("button");
      b.textContent = s === "הכל" ? "כל האתרים" : s;
      b.classList.toggle("active", s === state.source);
      b.onclick = () => {
        state.source = s;
        state.shown = PAGE_SIZE;
        renderSources();
        render();
      };
      return b;
    })
  );
}

function renderCats() {
  $("cats").replaceChildren(
    ...CATEGORIES.map((c) => {
      const b = document.createElement("button");
      b.textContent = c;
      b.classList.toggle("active", c === state.category);
      b.onclick = () => {
        state.category = c;
        state.shown = PAGE_SIZE;
        renderCats();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
      return b;
    })
  );
}

// ---------- אירועים ----------
$("search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  state.query = $("search-text").value;
  state.shown = PAGE_SIZE;
  render();
});
$("search-text").addEventListener("input", (e) => {
  if (!e.target.value) { state.query = ""; render(); }
});
$("more").addEventListener("click", () => {
  state.shown += PAGE_SIZE;
  render();
});

$("today").textContent = new Date().toLocaleDateString("he-IL", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jerusalem",
});

renderCats();
load();
setInterval(load, REFRESH_MS);
