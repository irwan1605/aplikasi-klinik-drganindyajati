export const days = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
export const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const clock = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const jakarta = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16);
export function validateHours(hours) {
  if (!Array.isArray(hours) || hours.length > 50)
    throw Error("Maksimal 50 sesi per minggu.");
  const valid = (t) =>
    typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const list = hours
    .map(({ day, start, end, duration }) => {
      if (
        !days[day] ||
        !Number.isInteger(day) ||
        !valid(start) ||
        !valid(end) ||
        !Number.isInteger(duration) ||
        duration < 5 ||
        duration > 480 ||
        minutes(end) - minutes(start) < duration
      )
        throw Error(
          "Periksa hari, jam praktik dan durasi per pasien (5–480 menit).",
        );
      return { day, start, end, duration };
    })
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  for (let i = 1; i < list.length; i++)
    if (list[i].day === list[i - 1].day && list[i].start < list[i - 1].end)
      throw Error("Sesi praktik pada hari yang sama bertumpang tindih.");
  return list;
}
export const describe = (hours) =>
  hours
    .map(
      (h) =>
        days[h.day] +
        " " +
        h.start +
        "–" +
        h.end +
        " (" +
        h.duration +
        " menit)",
    )
    .join(" · ");
export const sameDoctor = (v, d) =>
  v.doctorId ? v.doctorId === d.id : v.doctor === d.name;
export function slots(db, d, patient, date, edit, now = jakarta()) {
  if (!d?.active || date < now.slice(0, 10)) return [];
  const weekday = new Date(date + "T00:00Z").getUTCDay();
  const busy = db.visits.filter(
    (v) =>
      v !== edit &&
      v.date === date &&
      v.status !== 4 &&
      (sameDoctor(v, d) || v.patient === patient),
  );
  const result = [];
  for (const h of d.hours || []) {
    if (h.day !== weekday || !Number.isInteger(h.duration) || h.duration < 5)
      continue;
    for (
      let n = minutes(h.start);
      n + h.duration <= minutes(h.end);
      n += h.duration
    ) {
      const time = clock(n);
      if (
        date + "T" + time <= now ||
        busy.some(
          (v) =>
            n < minutes(v.time) + (v.duration ?? 30) &&
            minutes(v.time) < n + h.duration,
        )
      )
        continue;
      result.push({ time, duration: h.duration });
    }
  }
  return result;
}
export function availability(db, d, patient, month, edit) {
  const now = jakarta(),
    dates = {};
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return dates;
  for (let i = 1; i <= 31; i++) {
    const date = month + "-" + String(i).padStart(2, "0");
    if (new Date(date + "T00:00Z").toISOString().slice(0, 10) !== date) break;
    const choices = slots(db, d, patient, date, edit, now);
    if (choices.length) dates[date] = choices;
  }
  return dates;
}
