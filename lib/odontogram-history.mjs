// Chart and notes are immutable React state. A batch shares a single snapshot.
function same(a, b) {
  return (
    a === b ||
    (Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((key) => a[key] === b[key]))
  );
}
function equal(a, b) {
  return same(a.chart, b.chart) && same(a.notes, b.notes);
}
export function recordChange(history, before, after, group) {
  if (equal(before, after)) return history;
  const previous = history.past.at(-1);
  if (group && previous?.group === group) {
    return equal(previous, after)
      ? { ...history, past: history.past.slice(0, -1) }
      : history;
  }
  return {
    past: [...history.past.slice(-99), { ...before, group }],
    future: [],
  };
}
export function moveHistory(history, current, redo = false) {
  const from = redo ? "future" : "past",
    to = redo ? "past" : "future";
  const target = history[from].at(-1);
  if (!target) return null;
  return {
    target,
    history: {
      [from]: history[from].slice(0, -1),
      [to]: [...history[to], current],
    },
  };
}

// Each step stores only changed teeth, from the current state outwards.
export function packHistory(history, current) {
  function pack(stack) {
    let source = current;
    return [...stack].reverse().map((target) => {
      const delta = {};
      for (const field of ["chart", "notes"]) {
        const from = source[field],
          to = target[field];
        for (const id of new Set([...Object.keys(from), ...Object.keys(to)])) {
          if (from[id] !== to[id]) (delta[field] ??= {})[id] = to[id] ?? null;
        }
      }
      source = target;
      return delta;
    });
  }
  return { past: pack(history.past), future: pack(history.future) };
}
export function unpackHistory(data, current) {
  function unpack(stack) {
    let state = current;
    return stack
      .map((delta) => {
        const next = { chart: { ...state.chart }, notes: { ...state.notes } };
        for (const field of ["chart", "notes"]) {
          for (const [id, value] of Object.entries(delta[field] || {})) {
            if (value === null) delete next[field][id];
            else next[field][id] = value;
          }
        }
        state = next;
        return state;
      })
      .reverse();
  }
  return { past: unpack(data.past), future: unpack(data.future) };
}
