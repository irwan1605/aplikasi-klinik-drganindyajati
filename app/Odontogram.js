import { dentalMarks, facePoints } from "../lib/odontogram.mjs";
import { useState } from "react";
import { teeth, conditions } from "../lib/clinic.mjs";

const arches = [
  teeth.slice(0, 16),
  teeth.slice(32, 42),
  teeth.slice(42),
  teeth.slice(16, 32),
];
const fills = {
  amf: "#000",
  gif: "#008653",
  cof: "#008653",
  fis: "#d51d2b",
  fmc: "#000",
  poc: "#008653",
  mpc: "#008653",
  gmc: "#d51d2b",
  inl: "#000",
  onl: "#000",
};
function SymbolFDI({ n, condition, note }) {
  const marks = dentalMarks(n, note, condition);
  const has = (...codes) => marks.some((m) => codes.includes(m.code));
  const faces = facePoints(n);
  const label = marks
    .filter(
      (m) =>
        !m.faces &&
        !fills[m.code] &&
        ![
          "sou",
          "mis",
          "mam",
          "nvt",
          "nv",
          "rct",
          "rrx",
          "cfr",
          "dia",
        ].includes(m.code),
    )
    .map((m) => m.code.toUpperCase())
    .join("/");
  const triangle = has("nvt", "nv", "rct");
  const cross = has("mis", "mam", "prd", "fld");
  const generic =
    !marks.length && (condition === "Tambalan" || condition === "Mahkota");
  return (
    <svg viewBox="0 -7 40 54" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" fill="white" />
      {Object.entries(faces).map(([face, points]) => {
        const material = marks.findLast(
          (m) => fills[m.code] && (!m.faces || m.faces.includes(face)),
        );
        return (
          <polygon
            key={face}
            points={points}
            fill={fills[material?.code] || "white"}
          />
        );
      })}
      {Object.entries(faces).map(
        ([face, points]) =>
          marks.some((m) => m.code === "car" && m.faces.includes(face)) && (
            <polygon
              key={face}
              points={points}
              fill="none"
              stroke="black"
              strokeLinejoin="round"
              strokeWidth="3.6"
            />
          ),
      )}
      {cross && (
        <path d="M3 3L37 37M37 3L3 37" stroke="black" strokeWidth="5" />
      )}
      {has("rrx") && <path d="M4 2L18 38M36 2L22 38" strokeWidth="4" />}
      {has("cfr") && <path d="M20 2L10 38M30 2L20 38" strokeWidth="2.5" />}
      {has("dia") && (
        <path d="M35 -3H6L12 -6M6 -3L12 0" fill="none" strokeWidth="2" />
      )}
      {triangle && (
        <path
          d="M14 38H26L20 46Z"
          stroke="black"
          fill={has("rct") ? "black" : "white"}
          strokeWidth="1.5"
        />
      )}
      {label && (
        <text
          x="20"
          y={has("prd", "fld") ? 46 : 0}
          textAnchor="middle"
          stroke="none"
          fontSize="9"
          fontWeight="bold"
        >
          {label}
        </text>
      )}
      {generic && (
        <text
          x="20"
          y="24"
          textAnchor="middle"
          stroke="white"
          strokeWidth="2"
          paintOrder="stroke"
          fontSize="12"
          fontWeight="bold"
        >
          {condition[0]}
        </text>
      )}
    </svg>
  );
}
export default function Odontogram({
  chart = {},
  notes = {},
  setChart,
  setNotes,
}) {
  const [selected, choose] = useState(11);
  const editable = !!setChart;
  function update(set, values, n, value) {
    const next = { ...values };
    if (value) next[n] = value;
    else delete next[n];
    set(next);
  }
  function table(top) {
    return (
      <div className="jaw">
        <h4>{top ? "Rahang atas" : "Rahang bawah"}</h4>
        {Array.from({ length: 8 }, (_, i) => {
          const index = top ? i + 1 : 8 - i;
          const left = (top ? 10 : 40) + index,
            right = (top ? 20 : 30) + index;
          const pair = (n) => (index <= 5 ? [n, n + 40] : [n]);
          function labels(n, reverse) {
            const entries = pair(n);
            if (reverse) entries.reverse();
            return (
              <div className="fdiLabels">
                {entries.map((x) => {
                  const label = x > 50 ? "[" + x + "]" : x;
                  return editable ? (
                    <button
                      key={x}
                      type="button"
                      aria-label={"Pilih gigi " + x}
                      aria-pressed={x === selected}
                      onClick={() => choose(x)}
                    >
                      {label}
                    </button>
                  ) : (
                    <span key={x}>{label}</span>
                  );
                })}
              </div>
            );
          }
          function entries(n) {
            const current = pair(n).includes(selected) ? selected : n;
            const filled = pair(n).filter((x) => chart[x] || notes[x]);
            return (
              <div className="fdiNote">
                {editable && (
                  <input
                    type="text"
                    aria-label={"Catatan gigi " + current}
                    placeholder={"Gigi " + current}
                    maxLength={300}
                    value={notes[current] || ""}
                    onFocus={() => choose(current)}
                    onChange={(e) =>
                      update(setNotes, notes, current, e.target.value)
                    }
                  />
                )}
                {editable && current === selected && notes[current] && (
                  <div className="fdiPreview" aria-live="polite">
                    <SymbolFDI
                      n={current}
                      condition={chart[current]}
                      note={notes[current]}
                    />
                    {dentalMarks(current, notes[current])
                      .map(({ faces, code }) =>
                        [faces, code].filter(Boolean).join(" "),
                      )
                      .join(" · ") || "Tidak ada kode terbaca"}
                  </div>
                )}
                {filled
                  .filter((x) => !editable || x !== current || chart[x])
                  .map((x) => (
                    <div key={x}>
                      {x} ·{" "}
                      {[chart[x], (!editable || x !== current) && notes[x]]
                        .filter(Boolean)
                        .join(" — ") || "Catatan"}
                    </div>
                  ))}
              </div>
            );
          }
          return (
            <div key={index} className="fdiLine">
              {labels(left, false)}
              {entries(left)}
              {entries(right)}
              {labels(right, true)}
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div className="odontogram">
      <h3>Odontogram FDI</h3>
      <small>
        Nomor dalam kurung siku menunjukkan gigi sulung.
        {editable
          ? " Ketik kode di baris gigi, misalnya car, MOD car atau DO car - nvt. Kode di awal catatan menentukan gambar. Tanpa lokasi, car memakai O (oklusal)."
          : ""}
      </small>
      {table(true)}
      <div
        className="toothScroll"
        tabIndex={0}
        aria-label="Odontogram permanen dan sulung"
      >
        <div>
          {arches.map((row, i) => (
            <div className="fdiArch" key={i}>
              {row.map((n) => {
                const Tag = editable ? "button" : "div";
                const number = <span>{n}</span>;
                return (
                  <Tag
                    key={n}
                    className="fdiTooth"
                    title={[n, chart[n], notes[n]].filter(Boolean).join(" · ")}
                    {...(editable
                      ? {
                          type: "button",
                          "aria-label":
                            "Gigi " +
                            n +
                            " " +
                            (notes[n] || chart[n] || conditions[0]),
                          "aria-pressed": n === selected,
                          onClick: () => choose(n),
                        }
                      : {})}
                  >
                    {i < 2 && number}
                    <SymbolFDI n={n} condition={chart[n]} note={notes[n]} />
                    {i >= 2 && number}
                  </Tag>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="fdiLegend">
        {[
          ["car", "Karies"],
          ["amf", "Amalgam"],
          ["cof", "Komposit / GIC"],
          ["fis", "Sealant"],
          ["mis", "Hilang"],
          ["nvt", "Non-vital"],
          ["rct", "Saluran akar"],
        ].map(([code, title]) => (
          <span key={code}>
            <SymbolFDI n={36} note={code} />
            {title}
          </span>
        ))}
      </div>
      {editable && (
        <details className="fdiGuide">
          <summary>Panduan kode dan lokasi permukaan</summary>
          <p>
            M mesial · O oklusal · D distal · V vestibular · L lingual / palatal
          </p>
          <p>
            car karies · amf amalgam · gif ionomer kaca · cof komposit · fis
            sealant. Contoh: OV amf, ML cof.
          </p>
          <p>
            nvt non-vital (segitiga kosong) · rct perawatan saluran akar
            (segitiga hitam) · mis / mam hilang · cfr fraktur · rrx sisa akar
          </p>
          <p>
            fmc mahkota logam · poc porselen · mpc logam porselen · gmc logam
            emas. T dan M di tengah gambar menunjukkan tambalan dan mahkota
            tanpa rincian bahan.
          </p>
          <p>
            Gunakan nomor sesuai baris. Pisahkan beberapa kode dengan tanda
            titik koma. Periksa gambar sebelum menyimpan.
          </p>
        </details>
      )}
      {editable && (
        <div className="fdiEditor">
          <label>
            Gigi
            <select
              aria-label="Nomor gigi"
              value={selected}
              onChange={(e) => choose(+e.target.value)}
            >
              {arches.flat().map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Kondisi
            <select
              aria-label={"Kondisi gigi " + selected}
              value={chart[selected] || conditions[0]}
              onChange={(e) =>
                update(
                  setChart,
                  chart,
                  selected,
                  e.target.value === conditions[0] ? "" : e.target.value,
                )
              }
            >
              {conditions.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Catatan gigi {selected}
            <textarea
              rows={2}
              maxLength={300}
              value={notes[selected] || ""}
              onChange={(e) =>
                update(setNotes, notes, selected, e.target.value)
              }
            />
          </label>
        </div>
      )}
      {table(false)}
    </div>
  );
}
