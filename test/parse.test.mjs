import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, mergeArticles } from "../scripts/fetch-news.mjs";

const feed = { source: "בדיקה", category: "חדשות" };

test("תמונה מתוך description (סגנון ynet/מעריב)", () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[כותרת &quot;ראשונה&quot;]]></title>
    <link>https://example.co.il/a?x=1</link>
    <description><![CDATA[<a href="x"><img src='https://img.example/1.jpg' /></a>תקציר &amp; עוד]]></description>
    <pubDate>Wed, 02 Dec 2026 15:00:00 +0200</pubDate>
  </item></channel></rss>`;
  const [a] = parseFeed(xml, feed);
  assert.equal(a.title, 'כותרת "ראשונה"');
  assert.equal(a.image, "https://img.example/1.jpg");
  assert.equal(a.description, "תקציר & עוד");
  assert.equal(a.date, "2026-12-02T13:00:00.000Z");
});

test("תמונה מתוך enclosure, ומדלג על enclosure של וידאו (סגנון וואלה)", () => {
  const xml = `<item><title>א</title><link>https://w.co.il/1</link>
    <enclosure url="https://v.example/a.m3u8" type="video" length="0"/>
    <enclosure url="https://img.example/2.jpg" type="image/jpeg" length="0"/>
    <description>טקסט</description></item>`;
  assert.equal(parseFeed(xml, feed)[0].image, "https://img.example/2.jpg");
});

test("בלי תמונה ובלי תאריך (סגנון ישראל היום)", () => {
  const xml = `<item><title>ב</title><link>https://h.co.il/2</link><description>רק טקסט</description></item>`;
  const [a] = parseFeed(xml, feed);
  assert.equal(a.image, "");
  assert.equal(a.date, null);
});

test("איחוד: מסיר כפילויות, ממיין מהחדש לישן ומסנן ישנים", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const mk = (link, date) => ({ title: "t", link, date });
  const out = mergeArticles(
    [[mk("https://a/1?utm=1", "2026-12-02T10:00:00Z"), mk("https://a/2", "2026-12-02T11:00:00Z")],
     [mk("https://a/1", "2026-12-02T10:00:00Z"), mk("https://a/old", "2026-11-01T10:00:00Z")]],
    now
  );
  assert.deepEqual(out.map((a) => a.link), ["https://a/2", "https://a/1?utm=1"]);
});
