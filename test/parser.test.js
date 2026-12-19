const fs = require("fs");
const path = require("path");
const parser = require("../src/parser.js");

const fixture = process.env.CWS_SEARCH_HTML || path.join(process.env.TEMP || "/tmp", "cws-search.html");

if (!fs.existsSync(fixture)) {
  console.error("Missing fixture:", fixture);
  process.exit(1);
}

const html = fs.readFileSync(fixture, "utf8");
const page = parser.parseSearchHtml(html);

if (page.items.length < 5) {
  throw new Error("Expected search cards in fixture");
}

for (const item of page.items) {
  if (item.users == null) throw new Error("Missing users for " + item.id);
  if (item.rating == null) throw new Error("Missing rating for " + item.id);
}

const adblock = page.items.find((item) => item.id === "gighmmpiobklfepjocnamgkkbiglidom");
if (!adblock || adblock.users < 1000000) {
  throw new Error("AdBlock user count looks wrong: " + JSON.stringify(adblock));
}

if (!page.nextToken) {
  throw new Error("Expected a continuation token");
}

const morePath = path.join(process.env.TEMP || "/tmp", "cws-more.txt");
if (fs.existsSync(morePath)) {
  const more = parser.parseBatchExecute(fs.readFileSync(morePath, "utf8"));
  if (more.items.length < 5) throw new Error("Expected paginated results");
  if (!more.nextToken) throw new Error("Expected a pagination token");
  console.log(`pagination ok: ${more.items.length} more cards`);
}

if (page.total !== 370 && process.env.CWS_EXPECT_TOTAL) {
  throw new Error("Unexpected total: " + page.total);
}

const viewSource = path.join(process.env.TEMP || "/tmp", "cws-viewsource.html");
if (fs.existsSync(viewSource)) {
  const captured = parser.parseSearchHtml(fs.readFileSync(viewSource, "utf8"));
  if (captured.items.length < 5) throw new Error("Expected cards in captured view-source");
  if (captured.total !== 370) throw new Error("Expected store total 370, got " + captured.total);
  const capturedAdblock = captured.items.find((item) => item.id === "gighmmpiobklfepjocnamgkkbiglidom");
  if (!capturedAdblock || capturedAdblock.users !== 64000000) {
    throw new Error("Captured AdBlock users look wrong");
  }
  console.log(`view-source ok: ${captured.items.length} cards, total=${captured.total}`);
}

const mhtmlPath = path.join(process.env.TEMP || "/tmp", "cws-capture.mhtml");
if (fs.existsSync(mhtmlPath)) {
  const mhtml = require("../src/mhtml.js");
  const html = mhtml.htmlFromMhtml(fs.readFileSync(mhtmlPath, "utf8"));
  if (!html.includes("AF_initDataCallback") && !html.includes("data-item-id")) {
    throw new Error("MHTML decode did not recover page HTML");
  }
  console.log("mhtml ok");
}

console.log(`parser ok: ${page.items.length} cards, AdBlock users=${adblock.users}, rating=${adblock.rating}`);
