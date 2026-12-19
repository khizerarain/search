(function (root) {
  function decodeQuotedPrintable(input) {
    const text = String(input || "").replace(/=\r?\n/g, "");
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "=" && i + 2 < text.length && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) {
        bytes.push(parseInt(text.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(ch.charCodeAt(0) & 0xff);
      }
    }
    return new TextDecoder("utf-8").decode(Uint8Array.from(bytes));
  }

  function htmlFromMhtml(mhtml) {
    const text = String(mhtml || "");
    const boundaryMatch = text.match(/boundary="([^"]+)"/i);
    if (!boundaryMatch) return text;

    const boundary = "--" + boundaryMatch[1];
    const parts = text.split(boundary);
    for (const part of parts) {
      if (!/Content-Type:\s*text\/html/i.test(part)) continue;
      const splitAt = part.search(/\r?\n\r?\n/);
      if (splitAt === -1) continue;
      const headers = part.slice(0, splitAt);
      let body = part.slice(splitAt).replace(/^\r?\n\r?\n/, "");
      body = body.replace(/\r?\n--$/, "");
      if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(headers)) {
        return decodeQuotedPrintable(body);
      }
      return body;
    }
    return text;
  }

  const api = { decodeQuotedPrintable, htmlFromMhtml };
  root.SearchMhtml = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
