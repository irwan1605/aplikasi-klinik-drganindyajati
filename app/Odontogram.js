import {
  dentalMarks,
  facePoints,
  meanings,
  describeTooth,
  bridgeAt,
  addDentalCode,
  orderedFaces,
  changeDentalMark,
  locations,
  surfaceCodes,
  planToothBatch,
  reviseToothBatch,
} from "../lib/odontogram.mjs";
import { useState, useRef, useEffect } from "react";
import { recordChange, moveHistory } from "../lib/odontogram-history.mjs";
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

  pob: "#008653",
};
const arrows = {
  "←": "M35 43H5L10 40M5 43L10 46",
  "→": "M5 43H35L30 40M35 43L30 46",
  "↑": "M20 46V39L16 43M20 39L24 43",
  "↓": "M20 39V46L16 42M20 46L24 42",
  "↶": "M34 46Q20 34 6 45L7 40M6 45H13",
  "↷": "M6 46Q20 34 34 45L33 40M34 45H27",
};
function SymbolFDI({ n, condition, note, bridge, interactive, activeFace }) {
  const marks = dentalMarks(n, note, condition);
  const has = (...codes) => marks.some((m) => codes.includes(m.code));
  const faces = facePoints(n);
  const above = marks
    .filter((m) =>
      ["non", "une", "pre", "imv", "imx", "ano", "ipx"].includes(m.code),
    )
    .map((m) => m.code.toUpperCase())
    .join("/");
  const below = has("prd") ? "PRD" : has("fld") ? "FLD" : "";
  const link = bridge || (has("meb", "pob") ? {} : null);
  const cross = has("mis", "mam", "prd", "fld");
  const solid = has("inl", "onl", "fmc") && !has("poc", "mpc", "gmc");
  const movement = marks.findLast((m) => arrows[m.code])?.code;
  const textMark = (value, y) => (
    <text
      x="20"
      y={y}
      textAnchor="middle"
      stroke="none"
      fill="black"
      fontSize="9"
      fontWeight="bold"
      textLength={Math.min(36, value.length * 7)}
      lengthAdjust="spacingAndGlyphs"
    >
      {value}
    </text>
  );
  return (
    <svg viewBox="0 -8 40 56" aria-hidden="true">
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
      {has("mpc") && (
        <rect x="3" y="3" width="34" height="34" fill="none" strokeWidth="3" />
      )}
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
        <path
          d="M3 3L37 37M37 3L3 37"
          stroke={solid ? "white" : "black"}
          strokeWidth="5"
        />
      )}
      {has("rrx") && <path d="M4 2L18 38M36 2L22 38" strokeWidth="4" />}
      {has("cfr") && <path d="M20 2L10 38M30 2L20 38" strokeWidth="2.5" />}
      {has("dia") && (
        <path d="M35 -3H6L12 -6M6 -3L12 0" fill="none" strokeWidth="2" />
      )}
      {link && (
        <path
          d={`M${link.left ? 0 : link.right ? 20 : 4} ${link.left ? -4 : 2}V-4H${link.right ? 40 : link.left ? 20 : 36}V${link.right ? -4 : 2}`}
          fill="none"
          strokeWidth="2.4"
        />
      )}
      {has("nvt", "rct") && (
        <path
          d="M14 38H26L20 46Z"
          stroke="black"
          fill={has("rct") ? "black" : "white"}
          strokeWidth="1.5"
        />
      )}
      {above && textMark(above, 0)}
      {below && textMark(below, 46)}
      {movement && <path d={arrows[movement]} fill="none" strokeWidth="2" />}
      {interactive &&
        Object.entries(faces).map(([face, points]) => (
          <polygon
            key={face}
            data-face={face}
            points={points}
            fill="transparent"
            stroke={activeFace?.includes(face) ? "#00a4bc" : "none"}
            strokeWidth="2.5"
            pointerEvents="all"
          >
            <title>{locations[face]}</title>
          </polygon>
        ))}
    </svg>
  );
}
function SurfacePicker({ n, initial, condition, note, dismiss, apply }) {
  const dialog = useRef(null);
  const [selection, setSelection] = useState(initial);
  function toggleFace(key) {
    setSelection((current) =>
      current.includes(key)
        ? current.replace(key, "")
        : orderedFaces(current + key),
    );
    setEditing(null);
    setError("");
  }
  const legacy =
    !dentalMarks(n, note).length && dentalMarks(n, note, condition)[0];
  const original = legacy ? addDentalCode(n, note, "O", legacy.code) : note;
  const [draft, setDraft] = useState(original);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function revise(next) {
    if (next.length > 300)
      return setError(
        "Catatan melebihi 300 karakter. Ringkas catatan terlebih dahulu.",
      );
    setDraft(next);
    setEditing(null);
    setError("");
  }
  function add(code) {
    revise(addDentalCode(n, draft, selection, code));
  }
  const marks = dentalMarks(n, draft);
  function rows(local, face = "") {
    return marks.map((mark, index) => {
      if (local ? !mark.faces?.includes(face) : mark.faces) return null;
      const name =
        (local ? face + " " : "") + mark.code + " · " + meanings[mark.code];
      return (
        <div key={face + index} className="surfaceMark">
          <span>{name}</span>
          <button
            type="button"
            aria-label={"Edit " + name}
            onClick={() =>
              setEditing(editing === face + index ? null : face + index)
            }
          >
            {editing === face + index ? "Tutup" : "Edit"}
          </button>
          <button
            type="button"
            aria-label={"Hapus " + name}
            onClick={() => revise(changeDentalMark(n, draft, face, index))}
          >
            Hapus
          </button>
          {editing === face + index && (
            <select
              autoFocus
              aria-label={"Ganti " + name}
              value={mark.code}
              onChange={(e) =>
                revise(changeDentalMark(n, draft, face, index, e.target.value))
              }
            >
              {Object.entries(meanings)
                .filter(([code]) => surfaceCodes.includes(code) === local)
                .map(([code, title]) => (
                  <option key={code} value={code}>
                    {code} · {title}
                  </option>
                ))}
            </select>
          )}
        </div>
      );
    });
  }
  return (
    <dialog
      className="surfacePicker"
      ref={dialog}
      onCancel={dismiss}
      aria-label={"Kondisi gigi " + n}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target.tagName === "INPUT")
          e.preventDefault();
      }}
    >
      <h3>
        Gigi {n} · {locations[selection] || selection || "Pilih permukaan"}
      </h3>
      <div className="surfaceBody">
        <small>
          Pilih satu atau beberapa permukaan, lalu pilih kode. Klik lagi untuk
          membatalkan pilihan.
        </small>
        <div className="surfaceTop">
          <button
            type="button"
            aria-label="Pilih permukaan pada gambar besar"
            onClick={(e) => {
              if (e.target.dataset.face) {
                toggleFace(e.target.dataset.face);
              }
            }}
          >
            <SymbolFDI
              n={n}
              condition={legacy ? undefined : condition}
              note={draft}
              interactive
              activeFace={selection}
            />
          </button>
          <div>
            {Object.entries(locations).map(([key, name]) => (
              <button
                key={key}
                type="button"
                aria-pressed={selection.includes(key)}
                onClick={() => toggleFace(key)}
              >
                {key} · {name}
              </button>
            ))}
            <button
              type="button"
              disabled={!selection}
              onClick={() => {
                setSelection("");
                setEditing(null);
              }}
            >
              Kosongkan pilihan
            </button>
          </div>
        </div>
        <b aria-live="polite">
          {selection
            ? "Tambah kondisi pada " + selection
            : "Pilih permukaan terlebih dahulu"}
        </b>
        <div className="surfaceChoices">
          {surfaceCodes.map((code) => (
            <button
              key={code}
              type="button"
              disabled={!selection}
              aria-pressed={
                !!selection &&
                [...selection].every((f) =>
                  marks.some((m) => m.code === code && m.faces.includes(f)),
                )
              }
              onClick={() => add(code)}
            >
              {code} · {meanings[code]}
            </button>
          ))}
        </div>
        {[...selection].map((f) => rows(true, f))}
        <b>Kondisi seluruh gigi</b>
        {rows(false)}
        <label>
          <select
            aria-label="Tambah kondisi seluruh gigi"
            value=""
            onChange={(e) => {
              if (e.target.value) add(e.target.value);
            }}
          >
            <option value="">Tambah kode untuk gigi {n}</option>
            {Object.entries(meanings)
              .filter(([code]) => !surfaceCodes.includes(code))
              .map(([code, name]) => (
                <option value={code} key={code}>
                  {code} · {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Kode dan catatan gigi {n}
          <textarea
            rows={2}
            maxLength={300}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setEditing(null);
              setError("");
            }}
          />
        </label>
        <small aria-live="polite">
          {error ||
            marks
              .map((m) =>
                [m.faces, meanings[m.code]].filter(Boolean).join(" · "),
              )
              .join(", ") ||
            "Pilih kode untuk menambahkannya ke catatan."}
        </small>
        {condition && !legacy && (
          <p>
            Kondisi sebelumnya: {condition}. Saat diterapkan, kode di atas
            menggantikan pilihan kondisi umum.
          </p>
        )}
      </div>
      <div className="surfaceActions">
        <button type="button" className="soft" onClick={dismiss}>
          Batal
        </button>
        <button
          type="button"
          disabled={!!error || draft === original || draft.length > 300}
          onClick={() => apply(draft)}
        >
          Terapkan
        </button>
      </div>
    </dialog>
  );
}
function ToothBatch({ numbers, notes, chart, cancel, apply }) {
  const [mode, setMode] = useState("Tambah");
  const [replacement, replace] = useState("");
  const adding = mode === "Tambah",
    editing = mode === "Edit";
  const [faces, setFaces] = useState("O");
  const [code, setCode] = useState("");
  const local = !code || surfaceCodes.includes(code);
  const ready =
    code &&
    (!local || faces) &&
    numbers.length > 0 &&
    (!editing || replacement);
  const plan = adding
    ? planToothBatch(numbers, notes, chart, faces, code)
    : reviseToothBatch(
        numbers,
        notes,
        chart,
        faces,
        ready ? code : "",
        editing ? replacement : "",
      );
  return (
    <div className="toothBatch">
      <b aria-live="polite">
        {numbers.length
          ? "Gigi terpilih (" + numbers.length + ") · " + numbers.join(", ")
          : "Klik gambar atau nomor gigi yang ingin dipilih."}
      </b>
      <small>
        Klik lagi untuk membatalkan pilihan gigi.{" "}
        {adding
          ? "Kode ditambahkan ke catatan yang sudah ada."
          : "Hanya kondisi yang cocok pada gigi terpilih yang akan berubah."}
      </small>
      <div
        className="batchFaces"
        role="group"
        aria-label="Tindakan beberapa gigi"
      >
        {["Tambah", "Edit", "Hapus"].map((action) => (
          <button
            type="button"
            key={action}
            aria-pressed={mode === action}
            onClick={() => {
              setMode(action);
              replace("");
            }}
          >
            {action}
          </button>
        ))}
      </div>
      {local && (
        <div className="batchFaces">
          {Object.entries(locations).map(([key, name]) => (
            <button
              type="button"
              key={key}
              aria-pressed={faces.includes(key)}
              title={name}
              onClick={() =>
                setFaces((prev) =>
                  prev.includes(key)
                    ? prev.replace(key, "")
                    : orderedFaces(prev + key),
                )
              }
            >
              {key}
            </button>
          ))}
        </div>
      )}
      <select
        aria-label="Kode kondisi beberapa gigi"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          replace("");
        }}
      >
        <option value="">
          {adding ? "Pilih kode kondisi" : "Pilih kondisi yang ada"}
        </option>
        <optgroup label="Permukaan gigi">
          {surfaceCodes.map((c) => (
            <option key={c} value={c}>
              {faces} {c} · {meanings[c]}
            </option>
          ))}
        </optgroup>
        <optgroup label="Seluruh gigi">
          {Object.entries(meanings)
            .filter(([c]) => !surfaceCodes.includes(c))
            .map(([c, name]) => (
              <option key={c} value={c}>
                {c} · {name}
              </option>
            ))}
        </optgroup>
      </select>
      {editing && code && (
        <select
          aria-label="Kode pengganti"
          value={replacement}
          onChange={(e) => replace(e.target.value)}
        >
          <option value="">Pilih kode pengganti</option>
          {Object.entries(meanings)
            .filter(([c]) => c !== code && surfaceCodes.includes(c) === local)
            .map(([c, title]) => (
              <option key={c} value={c}>
                {local ? faces + " " : ""}
                {c} · {title}
              </option>
            ))}
        </select>
      )}
      {!adding && ready && !plan.tooLong.length && (
        <div aria-live="polite" className="batchReview">
          {plan.changed.length ? (
            <>
              <b>Pratinjau perubahan</b>
              {plan.changed.map((n) => (
                <div key={n}>
                  Gigi {n} · {notes[n] || chart[n]} →{" "}
                  {plan.notes[n] || plan.chart[n] || "Tanpa kondisi"}
                </div>
              ))}
            </>
          ) : (
            "Tidak ada kondisi yang cocok."
          )}
          {plan.changed.length < numbers.length && (
            <small>
              Tidak berubah ·{" "}
              {numbers.filter((n) => !plan.changed.includes(n)).join(", ")}
            </small>
          )}
        </div>
      )}
      {local && !faces && <small>Pilih minimal satu permukaan.</small>}
      {plan.tooLong.length > 0 && (
        <small role="alert">
          Catatan melebihi 300 karakter pada gigi {plan.tooLong.join(", ")}.
          Ringkas catatan atau batalkan pilihan gigi tersebut.
        </small>
      )}
      <div className="batchActions">
        <button type="button" className="soft" onClick={cancel}>
          Batal
        </button>
        <button
          type="button"
          disabled={
            !ready || !!plan.tooLong.length || (!adding && !plan.changed.length)
          }
          onClick={() => apply(plan.notes, plan.chart)}
        >
          {mode === "Hapus" ? "Hapus" : "Terapkan"} {local && code ? faces : ""}{" "}
          {code}
          {editing && replacement
            ? " → " + (local ? faces + " " : "") + replacement
            : ""}
        </button>
      </div>
    </div>
  );
}
export default function Odontogram({
  savedHistory,
  onHistory,
  chart = {},
  notes = {},
  setChart,
  setNotes,
}) {
  const [selected, choose] = useState(11);
  const [surface, pick] = useState(null);
  const [batch, setBatch] = useState(null);
  function toggleTooth(n) {
    setBatch((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n],
    );
  }
  const editable = !!setChart;
  const [localHistory, setLocalHistory] = useState({ past: [], future: [] });
  const history = savedHistory ?? localHistory;
  const setHistory = onHistory ?? setLocalHistory;
  const typing = useRef(null);
  function commit(nextNotes, nextChart = chart, group = null) {
    const next = recordChange(
      history,
      { notes, chart },
      { notes: nextNotes, chart: nextChart },
      group,
    );
    setHistory(next);
    setNotes(nextNotes);
    setChart(nextChart);
  }
  function travel(redo) {
    const step = moveHistory(history, { notes, chart }, redo);
    if (!step) return;
    typing.current = null;
    setHistory(step.history);
    setNotes(step.target.notes);
    setChart(step.target.chart);
  }
  function shortcut(e) {
    if (
      !editable ||
      surface ||
      e.altKey ||
      !(e.ctrlKey || e.metaKey) ||
      e.nativeEvent.isComposing
    )
      return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    travel(key === "y" || e.shiftKey);
  }
  function withValue(values, n, value) {
    const next = { ...values };
    if (value) next[n] = value;
    else delete next[n];
    return next;
  }
  function typeNote(n, value) {
    typing.current ??= {};
    commit(withValue(notes, n, value), chart, typing.current);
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
                      aria-pressed={batch ? batch.includes(x) : x === selected}
                      onClick={() => (batch ? toggleTooth(x) : choose(x))}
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
                    onBlur={() => {
                      typing.current = null;
                    }}
                    onChange={(e) => typeNote(current, e.target.value)}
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
                        [faces, code, meanings[code]].filter(Boolean).join(" "),
                      )
                      .join(" · ") || "Tidak ada kode terbaca"}
                  </div>
                )}
                {filled
                  .filter((x) => !editable || x !== current || chart[x])
                  .map((x) => (
                    <div key={x}>
                      {x} ·{" "}
                      {[
                        chart[x],
                        (!editable || x !== current) &&
                          describeTooth(x, notes[x]),
                      ]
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
    <div className="odontogram" onKeyDown={editable ? shortcut : undefined}>
      <h3>Odontogram FDI</h3>
      <small>
        Nomor dalam kurung siku menunjukkan gigi sulung.
        {editable
          ? " Klik satu atau beberapa permukaan gigi untuk memilih kondisi atau ketik kode di tabel, misalnya MOD car atau DO car - nvt. Tanpa lokasi, car memakai O (oklusal)."
          : ""}
      </small>
      {editable && (
        <div
          className="dentalHistory"
          role="group"
          aria-label="Riwayat perubahan odontogram"
        >
          <button
            type="button"
            className="soft"
            title="Batalkan perubahan (Ctrl/Cmd + Z)"
            disabled={!history.past.length}
            onClick={() => travel(false)}
          >
            ↶ Undo
          </button>
          <button
            type="button"
            className="soft"
            title="Ulangi perubahan (Ctrl/Cmd + Shift + Z)"
            disabled={!history.future.length}
            onClick={() => travel(true)}
          >
            ↷ Redo
          </button>
          <small aria-live="polite">
            {history.past.length} langkah · {history.future.length} bisa diulang
          </small>
        </div>
      )}
      {table(true)}
      {editable &&
        (batch ? (
          <ToothBatch
            numbers={batch}
            notes={notes}
            chart={chart}
            cancel={() => setBatch(null)}
            apply={(next, nextChart) => {
              commit(next, nextChart);
              choose(batch[0]);
              setBatch(null);
            }}
          />
        ) : (
          <button
            type="button"
            className="batchStart"
            onClick={() => setBatch([])}
          >
            Pilih beberapa gigi
          </button>
        ))}
      <div
        className="toothScroll"
        tabIndex={0}
        aria-label="Odontogram permanen dan sulung"
      >
        <div>
          {arches.map((row, i) => (
            <div className="fdiArch" key={i}>
              {row.map((n, index) => {
                const Tag = editable ? "button" : "div";
                const number = <span>{n}</span>;
                return (
                  <Tag
                    key={n}
                    className="fdiTooth"
                    title={[n, chart[n], describeTooth(n, notes[n])]
                      .filter(Boolean)
                      .join(" · ")}
                    {...(editable
                      ? {
                          type: "button",
                          "aria-label":
                            "Gigi " +
                            n +
                            " " +
                            (notes[n] || chart[n] || conditions[0]),
                          "aria-pressed": batch
                            ? batch.includes(n)
                            : n === selected,
                          "aria-haspopup": batch ? undefined : "dialog",
                          onClick: (event) => {
                            if (batch) return toggleTooth(n);
                            choose(n);
                            pick(event.target.dataset.face || "O");
                          },
                        }
                      : {})}
                  >
                    {i < 2 && number}
                    <SymbolFDI
                      n={n}
                      condition={chart[n]}
                      note={notes[n]}
                      bridge={bridgeAt(row, index, notes)}
                      interactive={editable && !batch}
                    />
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
            Ketik kode pada baris gigi. Gunakan titik koma untuk memisahkan
            kode. Contoh: MOD car - nvt, ipx - poc, prd - acr.
          </p>
          <p>
            Untuk jembatan, tulis meb atau pob di setiap gigi yang terhubung.
            Tambahkan abu untuk penyangga atau mis - pon untuk pontik. Contoh:
            35 pob - abu, 36 pob - mis - pon, 37 pob - abu.
          </p>
          <p>
            Untuk migrasi, versi atau rotasi, gunakan tanda panah sesuai arah
            pada gambar. Klik panah untuk menambahkannya pada gigi {selected}.
          </p>
          <div className="fdiCodes">
            {Object.entries(meanings).map(([code, name]) => {
              const arrow = !!arrows[code];
              const example =
                code === "pon"
                  ? "mis - pon"
                  : code === "acr"
                    ? "prd - acr"
                    : code;
              const label = (
                <>
                  <SymbolFDI n={36} note={example} />
                  <b>{code}</b> {name}
                </>
              );
              return arrow ? (
                <button
                  key={code}
                  type="button"
                  disabled={(notes[selected]?.length || 0) > 297}
                  onClick={() =>
                    commit(
                      withValue(
                        notes,
                        selected,
                        [notes[selected], code].filter(Boolean).join("; "),
                      ),
                    )
                  }
                >
                  {label}
                </button>
              ) : (
                <div key={code}>{label}</div>
              );
            })}
          </div>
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
                commit(
                  notes,
                  withValue(
                    chart,
                    selected,
                    e.target.value === conditions[0] ? "" : e.target.value,
                  ),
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
              onBlur={() => {
                typing.current = null;
              }}
              onChange={(e) => typeNote(selected, e.target.value)}
            />
          </label>
        </div>
      )}
      {table(false)}
      {editable && surface && (
        <SurfacePicker
          n={selected}
          initial={surface}
          note={notes[selected] || ""}
          condition={chart[selected]}
          dismiss={() => pick(null)}
          apply={(value) => {
            const clearCondition =
              chart[selected] &&
              (dentalMarks(selected, value).length ||
                ["Hilang", "Karies"].includes(chart[selected]));
            commit(
              withValue(notes, selected, value),
              clearCondition ? withValue(chart, selected, "") : chart,
            );
            pick(null);
          }}
        />
      )}
    </div>
  );
}
