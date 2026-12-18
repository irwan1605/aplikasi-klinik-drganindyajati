import { money } from "../../lib/clinic.mjs";
import { poliOf } from "../../lib/masters.mjs";
export default function Procedures({ db, v, items, set }) {
  const poli = poliOf(v);
  const options = db.procedures.filter(
    (x) => x.active && x.poli === poli && !items.some((i) => i.id === x.id),
  );
  return (
    <div className="rxBox">
      <h3>Tindakan · Poli {poli}</h3>
      {v.paid ? (
        <p>Tagihan sudah lunas. Tindakan terkunci.</p>
      ) : (
        <select
          aria-label="Tambah tindakan"
          value=""
          disabled={!options.length}
          onChange={(e) => {
            const id = e.target.value;
            const row =
              v.record?.procedures?.find((x) => x.id === id) ??
              options.find((x) => x.id === id);
            set([...items, { ...row, qty: 1 }]);
          }}
        >
          <option value="" disabled>
            {options.length
              ? "Pilih tindakan untuk ditambahkan"
              : "Tidak ada tindakan lain yang aktif"}
          </option>
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.code} · {x.name} ·{" "}
              {money(
                v.record?.procedures?.find((i) => i.id === x.id)?.price ??
                  x.price,
              )}
            </option>
          ))}
        </select>
      )}
      {items.map((x) => (
        <div className="row gap-2 mt-3" key={x.id}>
          <div className="flex-1">
            {x.name}
            <small>
              {money(x.price)} / {x.unit}
            </small>
          </div>
          <input
            style={{ width: 80 }}
            aria-label={"Jumlah " + x.name}
            type="number"
            required
            min={1}
            max={999}
            disabled={!!v.paid}
            value={x.qty}
            onChange={(e) =>
              set(
                items.map((i) =>
                  i === x
                    ? {
                        ...i,
                        qty:
                          e.target.value === "" ? "" : Number(e.target.value),
                      }
                    : i,
                ),
              )
            }
          />
          {!v.paid && (
            <button
              type="button"
              className="soft"
              onClick={() => set(items.filter((i) => i !== x))}
            >
              Hapus
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
