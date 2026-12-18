import { useState } from "react";
import { teeth, conditions } from "../lib/clinic.mjs";

const arches = [
  teeth.slice(0, 16),
  teeth.slice(32, 42),
  teeth.slice(42),
  teeth.slice(16, 32),
];
const colors = ["#fff", "#bcebd9", "#fcc0bb", "#acd7ff", "#dedde6", "#ffe29e"];
function SymbolFDI({ n, condition }) {
  const front = n % 10 <= 3;
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        fill={colors[conditions.indexOf(condition)] || "white"}
      />
      <path
        fill="none"
        d={
          front
            ? "M1 1L10 20H30L39 1M1 39L10 20M39 39L30 20"
            : "M1 1L10 10H30L39 1M1 39L10 30H30L39 39M10 10V30M30 10V30"
        }
      />
      {condition === "Hilang" && (
        <path d="M2 2L38 38M38 2L2 38" stroke="#703d57" strokeWidth="3" />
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
                {filled.map((x) => (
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
          ? " Pilih nomor atau gambar gigi untuk mengisi kondisi dan catatan."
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
                            "Gigi " + n + " " + (chart[n] || conditions[0]),
                          "aria-pressed": n === selected,
                          onClick: () => choose(n),
                        }
                      : {})}
                  >
                    {i < 2 && number}
                    <SymbolFDI n={n} condition={chart[n]} />
                    {i >= 2 && number}
                  </Tag>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="fdiLegend">
        {conditions.slice(1).map((c, i) => (
          <span key={c}>
            <i style={{ background: colors[i + 1] }} />
            {c}
          </span>
        ))}
      </div>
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
