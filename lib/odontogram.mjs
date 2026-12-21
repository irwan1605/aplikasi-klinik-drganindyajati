export const meanings = {
  sou: "Gigi sehat",
  non: "Tidak ada / tidak diketahui",
  une: "Belum erupsi",
  pre: "Erupsi sebagian",
  imv: "Impaksi terlihat",
  imx: "Impaksi tidak terlihat",
  ano: "Anomali",
  dia: "Diastema",
  att: "Atrisi",
  abr: "Abrasi",
  car: "Karies",
  cfr: "Fraktur mahkota",
  nvt: "Gigi non-vital",
  rrx: "Sisa akar",
  mis: "Gigi hilang",
  mam: "Hilang sebelum kematian",
  amf: "Tambalan amalgam",
  gif: "Tambalan ionomer kaca",
  cof: "Tambalan komposit",
  fis: "Fissure sealant",
  inl: "Inlay",
  onl: "Onlay",
  fmc: "Mahkota logam",
  poc: "Mahkota porselen",
  mpc: "Mahkota logam porselen",
  gmc: "Mahkota logam emas",
  rct: "Perawatan saluran akar",
  ipx: "Implan",
  meb: "Jembatan logam",
  pob: "Jembatan porselen",
  pon: "Pontik",
  abu: "Gigi penyangga",
  prd: "Gigi tiruan sebagian",
  fld: "Gigi tiruan lengkap",
  acr: "Akrilik",
  "←": "Ke kiri",
  "→": "Ke kanan",
  "↑": "Ke atas",
  "↓": "Ke bawah",
  "↶": "Rotasi ke kiri",
  "↷": "Rotasi ke kanan",
};
export function describeTooth(n, note) {
  if (!note) return "";
  const names = dentalMarks(n, note).map(({ code }) => meanings[code]);
  return names.length ? note + " · " + names.join(", ") : note;
}

// Link adjacent units only when the same bridge is explicitly recorded on each.
export function bridgeAt(row, index, notes) {
  const material = (i) =>
    dentalMarks(row[i], notes[row[i]]).find(
      (m) => m.code === "meb" || m.code === "pob",
    )?.code;
  const type = material(index);
  if (!type) return null;
  return {
    type,
    left: index > 0 && material(index - 1) === type,
    right: index < row.length - 1 && material(index + 1) === type,
  };
}
const surfaces = new Set(["car", "amf", "gif", "cof", "fis"]);
export const locations = {
  M: "Mesial",
  O: "Oklusal",
  D: "Distal",
  V: "Vestibular",
  L: "Lingual",
};
export function orderedFaces(selection) {
  return Object.keys(locations)
    .filter((key) => selection.includes(key))
    .join("");
}
export function addDentalCode(n, note, face, code) {
  const local = surfaces.has(code);
  const spans = [];
  const marks = dentalMarks(n, note, undefined, spans);
  const same = marks.filter((m) => m.code === code);
  if (!local && same.length) return note;
  const selection = orderedFaces(face);
  const missing = [...selection]
    .filter((f) => !same.some((m) => m.faces?.includes(f)))
    .join("");
  if (local && !missing) return note;
  if (local && selection.length > 1) {
    const index = marks.findIndex(
      (m) => m.code === code && [...selection].some((f) => m.faces.includes(f)),
    );
    if (index >= 0) {
      const { start, stop } = spans[index];
      return (
        note.slice(0, start) +
        orderedFaces(marks[index].faces + missing) +
        " " +
        code +
        note.slice(stop)
      );
    }
  }
  const entry = local ? missing + " " + code : code;
  return note ? note + "; " + entry : entry;
}
export const surfaceCodes = [...surfaces];
export function planToothBatch(numbers, notes, chart, faces, code) {
  const next = { ...notes };
  const tooLong = [];
  if (
    !Object.hasOwn(meanings, code) ||
    (surfaces.has(code) && !orderedFaces(faces))
  )
    return { notes, tooLong };
  for (const n of numbers) {
    let value = notes[n] || "";
    // Preserve conditions previously drawn from the general condition selector.
    if (!dentalMarks(n, value).length) {
      const legacy = dentalMarks(n, value, chart[n])[0];
      if (legacy) value = addDentalCode(n, value, "O", legacy.code);
    }
    next[n] = addDentalCode(n, value, faces, code);
    if (next[n].length > 300) tooLong.push(n);
  }
  return { notes: tooLong.length ? notes : next, tooLong };
}
export function reviseToothBatch(
  numbers,
  notes,
  chart,
  faces,
  code,
  replacement = "",
) {
  const next = { ...notes },
    nextChart = { ...chart };
  const changed = [],
    tooLong = [];
  const local = surfaces.has(code);
  const unchanged = { notes, chart, changed: [], tooLong };
  if (
    !Object.hasOwn(meanings, code) ||
    replacement === code ||
    (replacement &&
      (!Object.hasOwn(meanings, replacement) ||
        surfaces.has(replacement) !== local))
  )
    return unchanged;
  for (const n of numbers) {
    let value = notes[n] || "";
    const marks = dentalMarks(n, value, chart[n]);
    let matched = false,
      affected = "";
    // Work backwards so deleting a token never shifts the remaining indices.
    for (let i = marks.length - 1; i >= 0; i--) {
      const mark = marks[i];
      if (mark.code !== code) continue;
      const targets = local
        ? [...orderedFaces(faces)].filter((f) => mark.faces.includes(f))
        : [""];
      for (const face of targets) {
        matched = true;
        affected += face;
        value = changeDentalMark(n, value, face, i);
      }
    }
    if (!matched) continue;
    if (replacement)
      value = addDentalCode(n, value, orderedFaces(affected), replacement);
    if (value.length > 300) tooLong.push(n);
    if (value) next[n] = value;
    else delete next[n];
    // Clear matching legacy flags so a removed symbol cannot reappear.
    if (
      (code === "car" && affected.includes("O") && chart[n] === "Karies") ||
      (code === "mis" && chart[n] === "Hilang")
    )
      delete nextChart[n];
    changed.push(n);
  }
  return tooLong.length
    ? unchanged
    : { notes: next, chart: nextChart, changed, tooLong };
}
export function dentalMarks(number, note = "", condition, spans) {
  const marks = [];
  let cursor = 0;
  // Read code groups only at the start or after a separator, never inside prose.
  const segments = note.split(
    /([,;\n+\/–—]+|-(?!\s*(?:car|amf|gif|cof|fis)\b))/i,
  );
  for (let i = 0; i < segments.length; i += 2) {
    const segment = segments[i];
    const base = cursor;
    cursor += segment.length + (segments[i + 1]?.length || 0);
    let part = segment
      .trim()
      .replace(/^(?:gigi\s*)?\[?(\d{2})\]?\s*[:.]?\s*/i, (prefix, n) =>
        Number(n) === number ? "" : prefix,
      );
    const end = base + segment.trimEnd().length;
    while (part) {
      const start = end - part.length;
      if ("←→↑↓↶↷".includes(part[0])) {
        spans?.push({ start, stop: start + 1, base, end, i, segments });
        marks.push({ code: part[0] });
        part = part.slice(1).trim();
        continue;
      }
      const match = part.match(
        /^(?:([MODVL]{1,5})[\s-]*(?=car|amf|gif|cof|fis))?([a-z]{2,3})\b/i,
      );
      if (!match) break;
      const raw = match[2].toLowerCase();
      const code = raw === "nv" ? "nvt" : raw === "atr" ? "att" : raw;
      if (surfaces.has(code)) {
        marks.push({ code, faces: (match[1] || "O").toUpperCase() });
      } else if (!match[1] && Object.hasOwn(meanings, code)) {
        marks.push({ code });
      } else break;
      spans?.push({
        start,
        stop: start + match[0].length,
        base,
        end,
        i,
        segments,
      });
      part = part.slice(match[0].length).trim();
    }
  }
  if (marks.length) return marks;
  if (condition === "Karies") return [{ code: "car", faces: "O" }];
  if (condition === "Hilang") return [{ code: "mis" }];
  return [];
}

// Only rewrite the selected token. Keep other codes and free text verbatim.
export function changeDentalMark(n, note, face, index, replacement = "") {
  const spans = [];
  const mark = dentalMarks(n, note, undefined, spans)[index];
  if (
    !mark ||
    (mark.faces && !mark.faces.includes(face)) ||
    (replacement &&
      (!Object.hasOwn(meanings, replacement) ||
        surfaces.has(replacement) !== Boolean(mark.faces))) ||
    replacement === mark.code
  )
    return note;
  const { start, stop, base, end, i, segments } = spans[index];
  const rest = mark.faces?.replaceAll(face, "");
  const entries = [];
  if (rest) entries.push(rest + " " + mark.code);
  if (replacement)
    entries.push(mark.faces ? face + " " + replacement : replacement);
  if (entries.length)
    return note.slice(0, start) + entries.join("; ") + note.slice(stop);
  if (
    stop === end &&
    /^(?:(?:gigi\s*)?\[?\d{2}\]?\s*[:.]?)?$/i.test(
      note.slice(base, start).trim(),
    )
  ) {
    if (i > 0) {
      const before = note.slice(0, base - segments[i - 1].length).trimEnd();
      const after = note.slice(base + segments[i].length);
      return before + (/^[-–—]/.test(after) ? " " : "") + after;
    }
    return note
      .slice(segments[0].length + (segments[1]?.length || 0))
      .trimStart();
  }
  return (note.slice(0, start) + note.slice(stop).trimStart()).trim();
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
