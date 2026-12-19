(function (root) {
  const ID_RE = /^[a-p]{32}$/;

  function sliceBalanced(text, start) {
    const open = text[start];
    const close = open === "[" ? "]" : open === "{" ? "}" : null;
    if (!close) return null;

    let depth = 0;
    let inString = false;
    let escape = false;

    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escape) {
          escape = false;
        } else if (ch === "\\") {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
    return null;
  }

  function extractAfData(text) {
    const blobs = [];
    if (!text || text.indexOf("AF_initDataCallback") === -1) return blobs;

    let idx = 0;
    while (idx < text.length) {
      const start = text.indexOf("AF_initDataCallback(", idx);
      if (start === -1) break;
      const dataKey = text.indexOf("data:", start);
      if (dataKey === -1) break;

      let i = dataKey + 5;
      while (i < text.length && (text[i] === " " || text[i] === "\n" || text[i] === "\r" || text[i] === "\t")) {
        i++;
      }

      const json = sliceBalanced(text, i);
      if (json) {
        try {
          blobs.push(JSON.parse(json));
        } catch (_err) {
          // Ignore malformed blobs and keep scanning.
        }
        idx = i + json.length;
      } else {
        idx = start + 20;
      }
    }
    return blobs;
  }

  function isRecord(value) {
    return (
      Array.isArray(value) &&
      value.length > 14 &&
      typeof value[0] === "string" &&
      ID_RE.test(value[0]) &&
      typeof value[2] === "string"
    );
  }

  function recordToItem(record) {
    return {
      id: record[0],
      icon: typeof record[1] === "string" ? record[1] : "",
      name: record[2],
      rating: typeof record[3] === "number" ? record[3] : null,
      reviews: typeof record[4] === "number" ? record[4] : null,
      summary: typeof record[6] === "string" ? record[6] : "",
      users: typeof record[14] === "number" ? record[14] : null,
      url: `https://chromewebstore.google.com/detail/${record[0]}`
    };
  }

  function collectItemsFromValue(value, items, seen) {
    if (Array.isArray(value)) {
      if (isRecord(value) && !seen.has(value[0])) {
        seen.add(value[0]);
        items.push(recordToItem(value));
      }
      for (const item of value) collectItemsFromValue(item, items, seen);
    } else if (value && typeof value === "object") {
      for (const item of Object.values(value)) collectItemsFromValue(item, items, seen);
    }
  }

  function findContinuation(value) {
    if (!Array.isArray(value)) return { nextToken: null, total: null };
    if (
      value.length >= 4 &&
      typeof value[0] === "string" &&
      !ID_RE.test(value[0]) &&
      /^[A-Za-z0-9+/=_-]{30,}$/.test(value[0]) &&
      (value[1] == null) &&
      (value[2] == null) &&
      typeof value[3] === "number" &&
      Number.isInteger(value[3])
    ) {
      return { nextToken: value[0], total: value[3] };
    }
    for (const item of value) {
      const found = findContinuation(item);
      if (found.nextToken) return found;
    }
    return { nextToken: null, total: null };
  }

  function parsePayload(value) {
    const items = [];
    collectItemsFromValue(value, items, new Set());
    const page = findContinuation(value);
    return { items, nextToken: page.nextToken, total: page.total };
  }

  function collectStatsFromText(text, out) {
    const map = out || new Map();
    for (const blob of extractAfData(text)) {
      for (const item of parsePayload(blob).items) {
        map.set(item.id, item);
      }
    }
    return map;
  }

  function parseSearchHtml(html) {
    const items = [];
    const seen = new Set();
    let nextToken = null;
    let total = null;

    for (const blob of extractAfData(html)) {
      const parsed = parsePayload(blob);
      for (const item of parsed.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          items.push(item);
        }
      }
      if (!nextToken && parsed.nextToken) nextToken = parsed.nextToken;
      if (total == null && parsed.total != null) total = parsed.total;
    }

    return { items, nextToken, total };
  }

  function parseBatchExecute(text) {
    const cleaned = String(text || "").replace(/^\)\]\}'\s*/, "");
    const start = cleaned.indexOf("[");
    if (start === -1) return { items: [], nextToken: null, total: null };
    const json = sliceBalanced(cleaned, start);
    if (!json) return { items: [], nextToken: null, total: null };

    let outer;
    try {
      outer = JSON.parse(json);
    } catch (_err) {
      return { items: [], nextToken: null, total: null };
    }

    const items = [];
    const seen = new Set();
    let nextToken = null;
    let total = null;

    for (const row of outer) {
      if (!Array.isArray(row) || row[0] !== "wrb.fr" || typeof row[2] !== "string") continue;
      try {
        const parsed = parsePayload(JSON.parse(row[2]));
        for (const item of parsed.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            items.push(item);
          }
        }
        if (!nextToken && parsed.nextToken) nextToken = parsed.nextToken;
        if (total == null && parsed.total != null) total = parsed.total;
      } catch (_err) {
        // Skip a bad RPC row.
      }
    }

    return { items, nextToken, total };
  }

  function parseRatingFromCard(card) {
    const labeled = card.querySelector("[aria-label*='Average rating']");
    const label = labeled && labeled.getAttribute("aria-label");
    if (label) {
      const match = label.match(/Average rating\s+([0-9.]+)/i);
      if (match) return Number(match[1]);
    }
    const visible = card.querySelector(".Vq0ZA");
    if (visible && visible.textContent) {
      const n = Number(visible.textContent.trim());
      if (Number.isFinite(n)) return n;
    }
    return null;
  }

  const api = {
    ID_RE,
    extractAfData,
    collectStatsFromText,
    parseSearchHtml,
    parseBatchExecute,
    parsePayload,
    parseRatingFromCard,
    recordToItem
  };

  root.SearchParser = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
