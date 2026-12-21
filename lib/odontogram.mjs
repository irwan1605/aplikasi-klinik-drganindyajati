const surfaces = new Set(["car", "amf", "gif", "cof", "fis"]);
const codes = new Set(
  "sou non une pre imv imx ano dia att abr cfr nvt nv rrx mis mam inl onl fmc poc mpc gmc rct ipx meb pob pon abu prd fld acr".split(
    " ",
  ),
);

export function dentalMarks(number, note = "", condition) {
  const marks = [];
  // Read code groups only at the start or after a separator, never inside prose.
  for (let part of note.split(
    /[,;\n+\/–—]+|-(?!\s*(?:car|amf|gif|cof|fis)\b)/i,
  )) {
    part = part
      .trim()
      .replace(/^(?:gigi\s*)?\[?(\d{2})\]?\s*[:.]?\s*/i, (prefix, n) =>
        Number(n) === number ? "" : prefix,
      );
    while (part) {
      const match = part.match(
        /^(?:([MODVL]{1,5})[\s-]*(?=car|amf|gif|cof|fis))?([a-z]{2,3})\b/i,
      );
      if (!match) break;
      const code = match[2].toLowerCase();
      if (surfaces.has(code)) {
        marks.push({ code, faces: (match[1] || "O").toUpperCase() });
      } else if (!match[1] && codes.has(code)) {
        marks.push({ code });
      } else break;
      part = part.slice(match[0].length).trim();
    }
  }
  if (marks.length) return marks;
  if (condition === "Karies") return [{ code: "car", faces: "O" }];
  if (condition === "Hilang") return [{ code: "mis" }];
  return [];
}

export function facePoints(n) {
  const q = Math.floor(n / 10);
  const upper = [1, 2, 5, 6].includes(q);
  const right = [1, 4, 5, 8].includes(q);
  const y = n % 10 <= 3 ? 18 : 11,
    b = 40 - y;
  const top = `2,2 38,2 29,${y} 11,${y}`;
  const bottom = `2,38 38,38 29,${b} 11,${b}`;
  const left = `2,2 11,${y} 11,${b} 2,38`;
  const end = `38,2 29,${y} 29,${b} 38,38`;
  return {
    O: `11,${y} 29,${y} 29,${b} 11,${b}`,
    M: right ? end : left,
    D: right ? left : end,
    V: upper ? top : bottom,
    L: upper ? bottom : top,
  };
}
