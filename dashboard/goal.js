/* SDG 2 dashboard. Every figure shown comes from data.js, which src/build.py writes. */
(function () {
  "use strict";
  const { el, lineChart, scatter, choices, countryList, dates } = window.SDGKit;
  const D = window.SDG_DATA, H = D.head;
  const $ = (id) => document.getElementById(id);
  const pct = (v) => `${v.toFixed(1)}%`, whole = (v) => `${Math.round(v)}%`;
  const GROUP = ["", "Lower burden", "Middle burden", "Higher burden"];
  const TINT = ["", "var(--c3)", "var(--c2)", "var(--c4)"];
  const last = (s) => (s && s.length ? s[s.length - 1] : null);

  $("finding").replaceChildren("Food insecurity and child stunting usually go together, but in Kenya they have moved apart since 2015: ",
    el("b", {}, `food insecurity rose from ${whole(H.kenya_insecure_2015)} to ${whole(H.kenya_insecure_last)} while stunting fell from ${whole(H.kenya_stunted_2015)} to ${whole(H.kenya_stunted_last)}`), ".");

  /* Guess first */
  $("ask").textContent = `Between 2015 and ${H.year}, the share of Kenyans without reliable access to enough food rose from ${whole(H.kenya_insecure_2015)} to ${whole(H.kenya_insecure_last)}. What happened to the share of young children who are stunted?`;
  for (const b of document.querySelectorAll("[data-guess]")) b.addEventListener("click", () => {
    document.querySelectorAll("[data-guess]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("answer").replaceChildren(b.dataset.guess === "fell" ? "Right. " : "Not this time. ",
      el("b", {}, `It fell, from ${pct(H.kenya_stunted_2015)} to ${pct(H.kenya_stunted_last)}.`),
      " Stunting builds up over years and also depends on health care, clean water and mothers’ health, so it can improve while food gets harder to afford. It may also react late.");
  });

  /* Country lines, the scatter and the closest matches share one chosen country */
  const picker = $("country");
  countryList(picker, D.countries, Object.fromEntries(Object.entries(D.regions).map(([k, r]) => [k, r.name])), (iso, c) => Object.keys(c.s).length > 0);
  const SERIES = [["insecure", "Food insecure", "var(--c1)"], ["hungry", "Undernourished", "var(--c2)"], ["stunted", "Children stunted", "var(--c3)"]];
  const points = Object.entries(D.groups).map(([id, [group, near]]) => {
    const c = D.countries[id];
    return { id, name: c.name, x: last(c.s.insecure)[1], y: last(c.s.stunted)[1], hungry: last(c.s.hungry)[1], group, near, colour: TINT[group] };
  });
  let lines, plot;
  const lineView = (iso) => {
    const c = D.countries[iso];
    return { series: SERIES.map(([k, name, colour]) => ({ name, colour, values: c.s[k] || [] })).filter((s) => s.values.length),
      format: pct, tick: (t) => `${t}%`, max: 100, from: 2000, to: H.year, height: 300,
      label: `${c.name}: share of people who are food insecure, undernourished, and children under five who are stunted.` };
  };
  function change(iso) {
    const c = D.countries[iso], parts = [];
    for (const [k, name] of SERIES) {
      const s = (c.s[k] || []).filter((p) => p[0] >= 2015);
      if (s.length > 1) parts.push(`${name.toLowerCase()} ${pct(s[0][1])} to ${pct(last(s)[1])} (${s[0][0]}–${last(s)[0]})`);
    }
    return parts.length ? `Since 2015: ${parts.join("; ")}.` : "There are too few recent figures to describe a change.";
  }
  function pick(iso) {
    picker.value = iso;
    const c = D.countries[iso], g = D.groups[iso];
    $("country-name").textContent = c.name;
    $("change").textContent = change(iso);
    if (lines) lines.update(lineView(iso)); else lines = lineChart($("lines"), lineView(iso));
    plot.update({ chosen: iso, near: g ? g[1] : [], empty: `${c.name} lacks one of the three measures, so it is not on this chart.` });
    $("near").replaceChildren(...(g
      ? [`${c.name} is in the ${GROUP[g[0]].toLowerCase()} group. Closest matches on all three measures: `,
        ...g[1].flatMap((id, i) => { const b = el("button", { type: "button", class: "chip" }, D.countries[id].name); b.addEventListener("click", () => pick(id)); return i ? [" ", b] : [b]; })]
      : ["Closest matches need all three measures."]));
  }
  plot = scatter($("scatter"), {
    points, chosen: "KEN", x: [0, 100], y: [0, 60], xTicks: [0, 20, 40, 60, 80, 100], yTicks: [0, 15, 30, 45, 60],
    xTick: (t) => `${t}%`, yTick: (t) => `${t}%`, xName: "People who are food insecure", height: 420,
    key: [1, 2, 3].map((g) => [GROUP[g], TINT[g]]),
    describe: (p) => `${pct(p.x)} food insecure, ${pct(p.y)} of children stunted, ${p.hungry <= 2.5 ? "2.5% or fewer" : pct(p.hungry)} undernourished. ${GROUP[p.group]}.`,
    columns: [["Country", (p) => p.name], ["Food insecure", (p) => pct(p.x)], ["Undernourished", (p) => pct(p.hungry)], ["Stunted", (p) => pct(p.y)], ["Group", (p) => GROUP[p.group]]],
    label: `Scatter chart of ${points.length} countries. Countries with more food insecurity usually have more child stunting. Kenya has high food insecurity but less stunting than most countries like it.`,
    onPick: pick,
  });
  picker.addEventListener("change", () => pick(picker.value));
  pick("KEN");

  /* World and regions */
  (function () {
    const set = [["SSF", "var(--c1)"], ["SAS", "var(--c3)"], ["LCN", "var(--c2)"], ["WLD", "var(--c4)"]];
    const NAMES = { hungry: "undernourished", insecure: "food insecure", stunted: "stunted (children under five)" };
    const view = (k) => ({
      series: set.filter(([c]) => D.regions[c].s[k]).map(([c, colour]) => ({ name: D.regions[c].name, colour, values: D.regions[c].s[k] })),
      format: pct, tick: (t) => `${t}%`, height: 320, label: `Share of people who are ${NAMES[k]}, by region.`,
    });
    const chart = lineChart($("regions"), view("hungry"));
    $("regions-tools").append(choices("Show", "measure", [["hungry", "Undernourished"], ["insecure", "Food insecure"], ["stunted", "Children stunted"]], "hungry", (k) => {
      chart.update(view(k));
      $("gap").hidden = k !== "insecure";
    }));
  })();

  const three = D.tests.find((t) => t.groups === 3);
  $("method").textContent = `The groups come from k-means clustering on all three measures for ${H.countries} countries. They are a convenience, not separate worlds: countries sit along a slope, and the groups overlap at the edges (silhouette ${three.silhouette.toFixed(2)}, where 1 is a clean split). When countries were resampled 30 times, the groups mostly stayed the same (average agreement ${three.stability_mean.toFixed(2)} out of 1).`;
  $("dates").textContent = dates(D.sources);
})();
