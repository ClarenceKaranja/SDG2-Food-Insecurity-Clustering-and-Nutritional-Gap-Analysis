/* Small shared chart kit for the SDG dashboards. No libraries, no network. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "style") node.style.cssText = v;
      else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...kids.filter((x) => x !== null && x !== undefined));
    return node;
  };
  const svg = (tag, attrs, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function ticks(max, count) {
    const raw = max / count, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = 0; v <= max + step * 0.001; v += step) out.push(+v.toFixed(6));
    if (out[out.length - 1] < max) out.push(+(out[out.length - 1] + step).toFixed(6));
    return out;
  }

  /* Line chart. The key above the plot doubles as the read-out, so touch,
     mouse and arrow keys all show the same exact values. */
  function lineChart(host, options) {
    const key = el("ul", { class: "key" });
    const live = el("p", { class: "sr", "aria-live": "polite" });
    const plot = el("div", { class: "chart" });
    const table = el("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "Data table" });
    host.replaceChildren(key, plot, live,
      el("details", { class: "data" }, el("summary", {}, "Show the numbers"), table));
    let o = options, at = null;

    const years = () => [...new Set(o.series.flatMap((s) => s.values.map((v) => v[0])))].sort((a, b) => a - b);
    const value = (s, year) => { const p = s.values.find((v) => v[0] === year); return p ? p[1] : null; };

    function drawKey(year) {
      key.replaceChildren(year === undefined ? "" : el("li", { class: "when" }, String(year)), ...o.series.map((s) => {
        const v = value(s, year);
        return el("li", {}, el("i", { class: s.dash ? "dash" : null, style: `--k:${s.colour}` }),
          s.name + " ", el("b", {}, v === null ? "no figure" : o.format(v)));
      }));
    }
    function drawTable() {
      const head = el("tr", {}, el("th", { scope: "col" }, "Year"), ...o.series.map((s) => el("th", { scope: "col" }, s.name)));
      const rows = years().map((y) => el("tr", {}, el("th", { scope: "row" }, String(y)),
        ...o.series.map((s) => { const v = value(s, y); return el("td", {}, v === null ? "–" : o.format(v)); })));
      table.replaceChildren(el("table", {}, el("thead", {}, head), el("tbody", {}, ...rows)));
    }
    function draw() {
      const W = Math.max(260, plot.clientWidth), H = o.height || 320;
      const m = { l: 48, r: 14, t: 10, b: 30 };
      const xs = years();
      const ys = ticks(o.max || Math.max(1, ...o.series.flatMap((s) => s.values.map((v) => v[1]))), 4);
      const x0 = o.from ?? xs[0] ?? 1990, x1 = o.to ?? xs[xs.length - 1] ?? 2024, top = ys[ys.length - 1];
      const X = (v) => m.l + ((v - x0) / Math.max(1, x1 - x0)) * (W - m.l - m.r);
      const Y = (v) => H - m.b - (v / top) * (H - m.t - m.b);
      const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: "img",
        "aria-label": `${o.label} Use the left and right arrow keys to read each year.` });
      for (const t of ys) {
        root.append(svg("line", { class: "grid", x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }),
          svg("text", { x: m.l - 8, y: Y(t) + 4, "text-anchor": "end" }, o.tick ? o.tick(t) : t));
      }
      const gap = [1, 2, 5, 10, 20].find((s) => (x1 - x0) / s <= Math.max(3, (W - 60) / 60)) || 20;
      for (let y = Math.ceil(x0 / gap) * gap; y <= x1; y += gap)
        root.append(svg("text", { x: X(y), y: H - 8, "text-anchor": "middle" }, y));
      if (o.band) root.append(svg("path", { class: "band", d: [...o.band.map((b) => [b[0], b[2]]), ...[...o.band].reverse().map((b) => [b[0], b[1]])]
        .map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("") + "Z" }));
      if (o.target) root.append(svg("line", { class: "ref", x1: m.l, x2: W - m.r, y1: Y(o.target[0]), y2: Y(o.target[0]) }),
        svg("text", { x: m.l + 4, y: Y(o.target[0]) - 6 }, o.target[1]));
      const shown = o.series.map((s) => ({ ...s, values: s.values.filter((p) => p[0] >= x0 && p[0] <= x1) }));
      for (const s of shown) {
        if (!s.values.length) continue;
        root.append(svg("path", { class: "ln" + (s.dash ? " dash" : ""), style: `stroke:${s.colour}`,
          d: s.values.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("") }));
        if (s.dots) for (const p of s.values) root.append(svg("circle", { class: "dot", cx: X(p[0]), cy: Y(p[1]), r: 5, style: `fill:${s.colour}` }));
      }
      const mark = svg("g", {}); root.append(mark);
      const steps = xs.filter((y) => y >= x0 && y <= x1);
      const show = (year, speak) => {
        if (year === undefined) return;
        at = year; drawKey(year);
        mark.replaceChildren(svg("line", { class: "cross", x1: X(year), x2: X(year), y1: m.t, y2: H - m.b }));
        for (const s of shown) { const v = value(s, year);
          if (v !== null) mark.append(svg("circle", { class: "dot", cx: X(year), cy: Y(v), r: 5.5, style: `fill:${s.colour}` })); }
        if (speak) live.textContent = [...key.children].map((li) => li.textContent).join(", ");
      };
      const rest = () => { at = null; mark.replaceChildren(); drawKey(o.rest ?? steps[steps.length - 1]); };
      const near = (e) => { const box = root.getBoundingClientRect();
        const v = x0 + (((e.clientX - box.left) * W / box.width - m.l) / (W - m.l - m.r)) * (x1 - x0);
        return steps.length ? steps.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : undefined; };
      root.addEventListener("pointermove", (e) => show(near(e)));
      root.addEventListener("pointerdown", (e) => show(near(e)));
      root.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") rest(); });
      root.addEventListener("blur", rest);
      root.addEventListener("keydown", (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!steps.length || (!step && e.key !== "Home" && e.key !== "End")) return;
        e.preventDefault();
        const i = at === null ? steps.length - 1 : steps.indexOf(at);
        const to = e.key === "Home" ? 0 : e.key === "End" ? steps.length - 1 : at === null ? i : i + step;
        show(steps[Math.min(steps.length - 1, Math.max(0, to))], true);
      });
      plot.replaceChildren(root); rest();
    }
    let width = plot.clientWidth;
    new ResizeObserver(() => { if (plot.clientWidth !== width) { width = plot.clientWidth; draw(); } }).observe(plot);
    drawTable(); draw();
    return { update(next) { o = { ...o, ...next }; drawTable(); draw(); } };
  }

  /* A row of choices. Returns the fieldset; calls back with the chosen value. */
  function choices(legend, name, items, chosen, onChange) {
    const set = el("fieldset", { class: "seg" }, el("legend", {}, legend));
    for (const [value, text] of items) {
      const input = el("input", { type: "radio", name, value, checked: value === chosen });
      input.addEventListener("change", () => onChange(value));
      set.append(el("label", {}, input, text));
    }
    return set;
  }

  /* Scatter chart of countries. Move over it, or use the arrow keys, to read a
     country; click or press Enter to choose it. */
  function scatter(host, options) {
    const key = el("ul", { class: "key" });
    const read = el("p", { class: "read", "aria-live": "polite" });
    const plot = el("div", { class: "chart" });
    const table = el("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "Data table" });
    host.replaceChildren(key, read, plot, el("details", { class: "data" }, el("summary", {}, "Show the numbers"), table));
    let o = options;
    const say = (p) => { read.replaceChildren(el("b", {}, p.name), `: ${o.describe(p)}`); };
    function draw() {
      const W = Math.max(260, plot.clientWidth), H = o.height || 400, m = { l: 48, r: 14, t: 12, b: 48 };
      const fx = o.log ? Math.log : (v) => v;
      const X = (v) => m.l + ((fx(v) - fx(o.x[0])) / (fx(o.x[1]) - fx(o.x[0]))) * (W - m.l - m.r);
      const Y = (v) => H - m.b - ((fx(v) - fx(o.y[0])) / (fx(o.y[1]) - fx(o.y[0]))) * (H - m.t - m.b);
      const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: "img",
        "aria-label": `${o.label} Use the left and right arrow keys to move between countries, and Enter to choose one.` });
      for (const t of o.yTicks) root.append(svg("line", { class: "grid", x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }),
        svg("text", { x: m.l - 8, y: Y(t) + 4, "text-anchor": "end" }, o.yTick ? o.yTick(t) : t));
      for (const t of W < 480 && o.xTicksSmall ? o.xTicksSmall : o.xTicks) root.append(svg("text", { x: X(t), y: H - m.b + 20, "text-anchor": "middle" }, o.xTick ? o.xTick(t) : t));
      root.append(svg("text", { x: W - m.r, y: H - 6, "text-anchor": "end" }, o.xName));
      if (o.line) root.append(svg("path", { class: "ref", d: o.line.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("") }));
      const order = [...o.points].sort((a, b) => a.x - b.x);
      for (const p of order) root.append(svg("circle", { class: "dot thin", cx: X(p.x).toFixed(1), cy: Y(p.y).toFixed(1), r: 4.5, style: `fill:${p.colour}` }));
      const marks = svg("g", {}), hover = svg("g", {});
      const near = new Map((o.near || []).map((id) => [id, 1]));
      for (const p of order) if (near.has(p.id)) marks.append(svg("circle", { class: "ring soft", cx: X(p.x), cy: Y(p.y), r: 8 }));
      const tag = (g, p, cls) => {
        const x = X(p.x), right = x > W * 0.62;
        g.append(svg("circle", { class: `ring ${cls}`, cx: x, cy: Y(p.y), r: 9 }),
          svg("text", { class: "tag", x: x + (right ? -14 : 14), y: Y(p.y) + 4, "text-anchor": right ? "end" : "start" }, p.name));
      };
      const chosen = order.find((p) => p.id === o.chosen);
      if (chosen) tag(marks, chosen, "");
      root.append(marks, hover);
      let at = chosen ? order.indexOf(chosen) : 0;
      const show = (p) => { hover.replaceChildren(); if (p !== chosen) tag(hover, p, "soft"); say(p); };
      const rest = () => { hover.replaceChildren(); if (chosen) say(chosen); else read.textContent = o.empty || ""; };
      const find = (e) => { const b = root.getBoundingClientRect(), k = W / b.width, px = (e.clientX - b.left) * k, py = (e.clientY - b.top) * k;
        return order.reduce((a, p) => { const d = (X(p.x) - px) ** 2 + (Y(p.y) - py) ** 2; return d < a[0] ? [d, p] : a; }, [1600, null])[1]; };
      root.addEventListener("pointermove", (e) => { const p = find(e); if (p) show(p); else rest(); });
      root.addEventListener("pointerleave", rest);
      root.addEventListener("click", (e) => { const p = find(e); if (p) o.onPick(p.id); });
      root.addEventListener("blur", rest);
      root.addEventListener("keydown", (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (step) { e.preventDefault(); at = Math.min(order.length - 1, Math.max(0, at + step)); show(order[at]); }
        if (e.key === "Enter") { o.onPick(order[at].id); plot.querySelector("svg").focus(); }
      });
      plot.replaceChildren(root); rest();
      key.replaceChildren(...(o.key || []).map(([name, colour]) => el("li", {}, el("i", { class: "blob", style: `--k:${colour}` }), name)));
      key.hidden = !(o.key || []).length;
    }
    function drawTable() {
      table.replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, ...o.columns.map(([h]) => el("th", { scope: "col" }, h)))),
        el("tbody", {}, ...[...o.points].sort((a, b) => a.name.localeCompare(b.name)).map((p) => el("tr", {},
          ...o.columns.map(([, f], i) => el(i ? "td" : "th", i ? {} : { scope: "row" }, String(f(p)))))))));
    }
    let width = plot.clientWidth;
    new ResizeObserver(() => { if (plot.clientWidth !== width) { width = plot.clientWidth; draw(); } }).observe(plot);
    drawTable(); draw();
    return { update(next) { o = { ...o, ...next }; draw(); } };
  }

  /* Fill a country list, grouped by region. */
  function countryList(select, countries, regions, keep) {
    for (const code of ["SSF", "MEA", "SAS", "EAS", "ECS", "LCN", "NAC"]) {
      const group = el("optgroup", { label: regions[code] });
      Object.entries(countries).filter(([iso, c]) => c.region === code && keep(iso, c))
        .sort((a, b) => a[1].name.localeCompare(b[1].name)).forEach(([iso, c]) => group.append(el("option", { value: iso }, c.name)));
      if (group.children.length) select.append(group);
    }
  }

  /* "Last updated ... downloaded ..." from the source record. */
  function dates(sources) {
    const say = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const all = sources.map((s) => s.world_bank_last_updated).sort(), a = say(all[0]), b = say(all[all.length - 1]);
    return `Last updated by the World Bank ${a === b ? `on ${b}` : `between ${a} and ${b}`}; downloaded on ${say(sources[0].retrieved)}.`;
  }

  window.SDGKit = { el, svg, lineChart, scatter, choices, countryList, dates };
})();
