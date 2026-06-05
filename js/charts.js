/* ============================================================================
   FUNCIONS DE RENDERITZACIÓ D3
   Cada gràfic és una funció pura que rep dades (ja filtrades) i un contenidor.
   Es re-renderitzen quan canvien els filtres globals.
   ========================================================================== */

/* Alçada de gràfic proporcional a l'amplada del contenidor (aspect ratio fluid) */
function chartH(W, ratio = 0.52, min = 300, max = 560) {
  return Math.round(Math.max(min, Math.min(max, W * ratio)));
}

const DOMAIN_COLORS = {
  "Language":         "var(--c-language)",
  "Multimodal":       "var(--c-multimodal)",
  "Vision":           "var(--c-vision)",
  "Image generation": "var(--c-image)",
  "Audio":            "var(--c-audio)",
};
function domainColor(d) { return DOMAIN_COLORS[d] || "var(--c-other)"; }

const tooltip = d3.select("#tooltip");
function showTip(html, event) {
  tooltip.html(html).style("opacity", 1)
    .style("left", Math.min(event.clientX + 14, window.innerWidth - 290) + "px")
    .style("top", Math.min(event.clientY + 14, window.innerHeight - 130) + "px");
}
function hideTip() { tooltip.style("opacity", 0); }

function fmtFlop(v) { return v >= 1 ? "10" + sup(Math.round(Math.log10(v))) + " FLOP" : "—"; }
function fmtUSD(v) {
  if (v >= 1e9) return "$" + (v/1e9).toFixed(1) + "B";
  if (v >= 1e6) return "$" + (v/1e6).toFixed(1) + "M";
  if (v >= 1e3) return "$" + (v/1e3).toFixed(0) + "k";
  return "$" + v;
}
function sup(n) {
  const map = {"-":"⁻","0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹"};
  return String(n).split("").map(c => map[c] || c).join("");
}

// Regressió lineal mínims quadrats → [slope, intercept]
function leastSquares(pairs) {
  const n = pairs.length;
  if (n < 2) return [0, pairs.length ? pairs[0][1] : 0];
  const sx = d3.sum(pairs, d => d[0]), sy = d3.sum(pairs, d => d[1]);
  const sxy = d3.sum(pairs, d => d[0] * d[1]), sxx = d3.sum(pairs, d => d[0] * d[0]);
  const denom = n * sxx - sx * sx;
  if (denom === 0) return [0, sy / n];
  const slope = (n * sxy - sx * sy) / denom;
  return [slope, (sy - slope * sx) / n];
}

/* --- CHART 1: Còmput al llarg del temps (scatter, y log) ----------------- */

// Moments clau de la historia de la IA per anotar al gràfic
const AI_MILESTONES = [
  { date: new Date("2012-10-01"), label: "AlexNet",      dy: 18 },
  { date: new Date("2017-06-12"), label: "Transformer",  dy: 38 },
  { date: new Date("2020-05-28"), label: "GPT-3",        dy: 58 },
  { date: new Date("2022-11-30"), label: "ChatGPT",      dy: 78 },
];

function renderComputeTime(data, mutedDomains) {
  const el = d3.select("#chart-compute-time");
  el.style("opacity", 0); el.selectAll("*").remove();
  const pts = data.filter(d => d.logCompute !== null && d.date);
  const W = el.node().clientWidth, H = chartH(W, 0.54, 340, 580);
  const m = { t: 30, r: 24, b: 44, l: 64 };

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Gràfic de dispersió: ${pts.length} models d'IA segons data de publicació i còmput d'entrenament en escala logarítmica. Tendència clarament creixent des d'AlexNet (2012) fins a l'era ChatGPT (2022).`);
  svg.append("title").text("Creixement del còmput d'entrenament (1950–2024)");

  const x = d3.scaleTime().domain(d3.extent(pts, d => d.date)).range([m.l, W - m.r]);
  const y = d3.scaleLinear()
    .domain([d3.min(pts, d => d.logCompute) - 0.5, d3.max(pts, d => d.logCompute) + 0.5])
    .range([H - m.b, m.t]);

  // Capa 1: grid
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(8).tickSize(-(H-m.t-m.b)).tickFormat(""))
    .select(".domain").remove();

  const [xMin, xMax] = x.domain();

  // Capa 2: línies d'anotació (darrere dels punts — ok)
  const annLinesG = svg.append("g");
  AI_MILESTONES.forEach(a => {
    if (a.date < xMin || a.date > xMax) return;
    const ax = x(a.date);
    annLinesG.append("line").attr("class", "annotation-line")
      .attr("x1", ax).attr("x2", ax).attr("y1", m.t).attr("y2", H - m.b);
  });

  // Capa 3: eixos
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(8));
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(8).tickFormat(d => "10" + sup(Math.round(d))));
  svg.append("text").attr("class", "axis-label")
    .attr("transform", "rotate(-90)").attr("x", -(H/2)).attr("y", 16)
    .attr("text-anchor", "middle").text("Còmput d'entrenament (FLOP, log)");

  // Capa 4a: línia de tendència (log compute vs any decimal)
  if (pts.length >= 4) {
    const xNum = d => d.date.getFullYear() + d.date.getMonth() / 12;
    const [slope, intercept] = leastSquares(pts.map(d => [xNum(d), d.logCompute]));
    const [tMin, tMax] = d3.extent(pts, d => xNum(d));
    const step = (tMax - tMin) / 50;
    const trendPts = d3.range(tMin, tMax + step / 2, step).map(t => ({
      date: new Date(Math.floor(t), Math.round((t % 1) * 12), 15),
      val: slope * t + intercept,
    })).filter(p => p.val >= y.domain()[0] && p.val <= y.domain()[1]);
    svg.append("path").datum(trendPts).attr("fill", "none")
      .attr("stroke", "var(--ink-soft)").attr("stroke-dasharray", "5 3")
      .attr("stroke-width", 1.5).attr("opacity", 0.45)
      .attr("d", d3.line().x(d => x(d.date)).y(d => y(d.val)));
    const oomPerYear = slope;
    if (oomPerYear > 0.05 && oomPerYear < 5) {
      const yrsPerOom = (1 / oomPerYear).toFixed(1);
      svg.append("text")
        .attr("x", W - m.r - 6).attr("y", m.t + 14)
        .attr("text-anchor", "end").attr("font-size", "10px")
        .attr("fill", "var(--ink-soft)").attr("opacity", 0.75)
        .text(`↗ +1 OOM cada ${yrsPerOom} anys`);
    }
  }

  // Capa 4b: punts de dades
  svg.append("g").selectAll("circle").data(pts).join("circle")
    .attr("cx", d => x(d.date)).attr("cy", d => y(d.logCompute))
    .attr("r", d => d.frontier ? 5 : 3)
    .attr("fill", d => domainColor(d.domain))
    .attr("opacity", d => mutedDomains.has(d.domain) ? 0.04 : (CONFIDENCE_OPACITY[d.confidence] ?? 0.3))
    .attr("stroke", d => d.frontier ? "var(--ink)" : "none")
    .attr("stroke-width", 0.6)
    .on("mouseenter", (e, d) => showTip(
      `<strong>${d.model}</strong><br>` +
      `<span class="tt-row">${d.org} · ${d.country} · ${d.year}</span><br>` +
      `<span class="tt-row">Còmput: ${fmtFlop(d.compute)}</span><br>` +
      `<span class="tt-row">Domini: ${d.domain} · Confiança: ${d.confidence}</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  // Capa 5: textos d'anotació SOBRE els punts (sempre llegibles)
  const annTextG = svg.append("g");
  AI_MILESTONES.forEach(a => {
    if (a.date < xMin || a.date > xMax) return;
    const ax = x(a.date);
    const tw = a.label.length * 6 + 6;
    // Fons blanc semitransparent per llegibilitat sobre punts solapats
    annTextG.append("rect")
      .attr("x", ax + 2).attr("y", m.t + a.dy - 10)
      .attr("width", tw).attr("height", 13)
      .attr("fill", "var(--paper)").attr("opacity", 0.78).attr("rx", 2);
    annTextG.append("text").attr("class", "annotation")
      .attr("x", ax + 5).attr("y", m.t + a.dy)
      .attr("font-size", "10px").text(a.label);
  });

  el.transition().duration(220).style("opacity", 1);
}

/* --- CHART 2: Còmput vs Paràmetres (scatter log-log) --------------------- */
function renderComputeParams(data, mutedDomains) {
  const el = d3.select("#chart-compute-params");
  el.style("opacity", 0); el.selectAll("*").remove();
  const pts = data.filter(d => d.logCompute !== null && d.logParams !== null);
  const W = el.node().clientWidth, H = chartH(W, 0.54, 340, 580);
  const m = { t: 30, r: 24, b: 48, l: 64 };

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Dispersió log-log de còmput contra paràmetres per a ${pts.length} models, mostrant correlació positiva forta.`);
  svg.append("title").text("Còmput d'entrenament vs paràmetres (escala log-log)");

  const x = d3.scaleLinear().domain(d3.extent(pts, d => d.logParams)).nice().range([m.l, W-m.r]);
  const y = d3.scaleLinear().domain(d3.extent(pts, d => d.logCompute)).nice().range([H-m.b, m.t]);

  svg.append("g").attr("class","grid").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(7).tickSize(-(H-m.t-m.b)).tickFormat("")).select(".domain").remove();
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(7).tickFormat(d => "10"+sup(Math.round(d))));
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(7).tickFormat(d => "10"+sup(Math.round(d))));
  svg.append("text").attr("class","axis-label").attr("x", W/2).attr("y", H-8)
    .attr("text-anchor","middle").text("Paràmetres (log)");
  svg.append("text").attr("class","axis-label").attr("transform","rotate(-90)")
    .attr("x",-(H/2)).attr("y",16).attr("text-anchor","middle").text("Còmput (FLOP, log)");

  // Diagonal d'eficiència de referència (mediana de logCompute - logParams)
  const medRatio = d3.median(pts, d => d.logCompute - d.logParams);
  if (medRatio != null) {
    const [xd, yd] = [x.domain(), y.domain()];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const x1v = xd[0], y1v = x1v + medRatio;
    const x2v = xd[1], y2v = x2v + medRatio;
    svg.append("line")
      .attr("x1", x(x1v)).attr("y1", y(clamp(y1v, yd[0], yd[1])))
      .attr("x2", x(x2v)).attr("y2", y(clamp(y2v, yd[0], yd[1])))
      .attr("stroke", "var(--ink-soft)").attr("stroke-dasharray", "5 3")
      .attr("stroke-width", 1).attr("opacity", 0.45);
    const diagLabel = "↗ Eficiència típica (mediana)";
    const dlw = diagLabel.length * 6.1;
    const dlx = x(xd[1]) - 6;
    const dly = y(clamp(y2v, yd[0], yd[1])) - 8;
    svg.append("rect")
      .attr("x", dlx - dlw - 2).attr("y", dly - 10)
      .attr("width", dlw + 4).attr("height", 13)
      .attr("fill", "var(--paper)").attr("opacity", 0.82).attr("rx", 2);
    svg.append("text")
      .attr("x", dlx).attr("y", dly)
      .attr("text-anchor", "end").attr("font-size", "10px")
      .attr("fill", "var(--ink-soft)").attr("opacity", 0.75)
      .text(diagLabel);
  }

  svg.append("g").selectAll("circle").data(pts).join("circle")
    .attr("cx", d => x(d.logParams)).attr("cy", d => y(d.logCompute))
    .attr("r", 3.5).attr("fill", d => domainColor(d.domain))
    .attr("opacity", d => mutedDomains.has(d.domain) ? 0.04 : 0.55)
    .on("mouseenter", (e,d) => showTip(
      `<strong>${d.model}</strong><br>` +
      `<span class="tt-row">${d.org} · ${d.year}</span><br>` +
      `<span class="tt-row">Còmput/paràmetre: 10${sup(Math.round(d.logCompute - d.logParams))} FLOP/param</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  el.transition().duration(220).style("opacity", 1);
}

/* --- CHART 3: Mapa de clústers (bombolla per país) --- */
async function renderClusterMap(clusters) {
  const el = d3.select("#chart-cluster-map"); el.selectAll("*").remove();

  // Normalització de noms de país inline (doble protecció — no depèn de canonCountry)
  const fixCountry = s => {
    if (!s) return null;
    s = s.trim();
    if (s === "United States of America" || s === "United States") return "United States";
    if (s === "Korea (Republic of)" || s === "South Korea") return "South Korea";
    if (s.startsWith("United Kingdom")) return "United Kingdom";
    if (s === "United Arab Emirates" || s === "UAE") return "UAE";
    if (s === "Russian Federation") return "Russia";
    return s;
  };

  // Llista de països amb coordenades verificades [lon, lat] i etiqueta curta
  const COUNTRY_LIST = [
    { name: "United States",  lon: -98.5, lat:  39.5, label: "EUA" },
    { name: "China",          lon: 104.2, lat:  35.9, label: "Xina" },
    { name: "Japan",          lon: 138.3, lat:  36.2, label: "Japó" },
    { name: "Germany",        lon:  10.5, lat:  51.2, label: "Alemanya" },
    { name: "France",         lon:   2.2, lat:  46.2, label: "França" },
    { name: "Italy",          lon:  12.8, lat:  42.8, label: "Itàlia" },
    { name: "Norway",         lon:   8.5, lat:  60.5, label: "Noruega" },
    { name: "Finland",        lon:  26.0, lat:  64.0, label: "Finlàndia" },
    { name: "Switzerland",    lon:   8.2, lat:  47.0, label: "Suïssa" },
    { name: "Saudi Arabia",   lon:  45.0, lat:  24.0, label: "A. Saudita" },
    { name: "South Korea",    lon: 127.8, lat:  36.0, label: "Corea S." },
    { name: "United Kingdom", lon:  -1.5, lat:  54.0, label: "Regne Unit" },
    { name: "Sweden",         lon:  18.1, lat:  59.3, label: "Suècia" },
    { name: "Brazil",         lon: -51.9, lat: -14.2, label: "Brasil" },
    { name: "Iceland",        lon: -19.0, lat:  64.9, label: "Islàndia" },
    { name: "India",          lon:  79.1, lat:  20.6, label: "Índia" },
    { name: "Spain",          lon:  -3.7, lat:  40.5, label: "Espanya" },
    { name: "Russia",         lon:  37.6, lat:  55.7, label: "Rússia" },
    { name: "Canada",         lon: -96.8, lat:  56.1, label: "Canadà" },
    { name: "Israel",         lon:  34.9, lat:  31.5, label: "Israel" },
    { name: "UAE",            lon:  54.4, lat:  24.5, label: "UAE" },
    { name: "Netherlands",    lon:   5.3, lat:  52.1, label: "P. Baixos" },
    { name: "Poland",         lon:  20.0, lat:  52.1, label: "Polònia" },
    { name: "Singapore",      lon: 103.8, lat:   1.4, label: "Singapur" },
    { name: "Thailand",       lon: 100.5, lat:  13.8, label: "Tailàndia" },
    { name: "Australia",      lon: 133.8, lat: -25.3, label: "Austràlia" },
  ];

  // Acumula potència per país amb JS pur (sense d3.rollup)
  const pow = {}, cnt = {}, nam = {};
  clusters.forEach(d => {
    const mw = d.powerMW;
    if (!mw || mw <= 0) return;
    const c = fixCountry(d.country) || "Altres";
    pow[c] = (pow[c] || 0) + mw;
    cnt[c] = (cnt[c] || 0) + 1;
    if (!nam[c]) nam[c] = [];
    if (nam[c].length < 3) nam[c].push(`${d.name || "?"} (${Math.round(mw)} MW)`);
  });

  // Dades per al mapa (un element per país de COUNTRY_LIST amb potència > 0)
  const mapData = COUNTRY_LIST
    .map(c => ({ ...c, power: pow[c.name] || 0, count: cnt[c.name] || 0, topNames: (nam[c.name] || []).join("<br>") }))
    .filter(d => d.power > 0)
    .sort((a, b) => b.power - a.power);

  // Dades per al ranking (tots els països, inclosos els no al mapa)
  const barData = Object.entries(pow)
    .map(([country, power]) => ({ country, power, count: cnt[country] || 0 }))
    .filter(d => d.country !== "Altres")
    .sort((a, b) => b.power - a.power);

  const W = el.node().clientWidth, H = chartH(W, 0.54, 340, 580);
  const mapW = Math.floor(W * 0.68), barW = W - mapW - 20;

  const totalPow = Object.values(pow).reduce((s, v) => s + v, 0);
  const usPow = pow["United States"] || 0;
  const pctUS = totalPow ? Math.round((usPow / totalPow) * 100) : 0;

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Mapa mundial de capacitat GPU per país. Els EUA concentren el ${pctUS}% del total documentat (${Math.round(usPow)} MW de ${Math.round(totalPow)} MW).`);
  svg.append("title").text("Mapa mundial de clústers GPU (capacitat en MW)");

  // Mapa base (TopoJSON local)
  const projection = d3.geoNaturalEarth1().scale(mapW / 5.8).translate([mapW / 2, H / 1.85]);
  const geoPath = d3.geoPath(projection);
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 4000);
    const resp = await fetch("data/countries-110m.json", { signal: ctrl.signal });
    clearTimeout(to);
    const world = await resp.json();
    svg.append("g").selectAll("path")
      .data(topojson.feature(world, world.objects.countries).features)
      .join("path").attr("d", geoPath)
      .attr("fill", "var(--paper-2)").attr("stroke", "var(--rule)").attr("stroke-width", 0.4);
  } catch(e) {
    svg.append("rect").attr("width", mapW).attr("height", H)
      .attr("fill", "var(--paper-2)").attr("opacity", 0.4);
  }

  // Bombolles per país — mida = sqrt(potència total)
  const maxPow = mapData[0]?.power || 1;
  const r = d3.scaleSqrt().domain([0, maxPow]).range([4, 42]);

  // Dibuixa grans primer (darrere), petits damunt
  svg.append("g").selectAll("circle")
    .data(mapData)
    .join("circle")
    .attr("cx", d => { const p = projection([d.lon, d.lat]); return p ? p[0] : -9999; })
    .attr("cy", d => { const p = projection([d.lon, d.lat]); return p ? p[1] : -9999; })
    .attr("r",  d => r(d.power))
    .attr("fill", "var(--accent)")
    .attr("fill-opacity", d => d.name === "United States" ? 0.38 : 0.22)
    .attr("stroke", "var(--accent)").attr("stroke-width", 1)
    .on("mouseenter", (e, d) => showTip(
      `<strong>${d.label} (${d.name})</strong><br>` +
      `<span class="tt-row"><strong>${Math.round(d.power).toLocaleString("ca")} MW</strong> · ${d.count} clústers</span><br>` +
      `<span class="tt-row">${((d.power / totalPow) * 100).toFixed(1)}% de la capacitat documentada</span><br>` +
      (d.topNames ? `<span class="tt-row" style="color:var(--ink-soft)">${d.topNames}</span>` : ""), e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  // Etiqueta fixa als EUA
  const usEntry = mapData.find(d => d.name === "United States");
  if (usEntry) {
    const pu = projection([usEntry.lon, usEntry.lat]);
    if (pu) {
      svg.append("text").attr("x", pu[0]).attr("y", pu[1] - r(usEntry.power) - 5)
        .attr("text-anchor", "middle").attr("font-size", "11px").attr("font-weight", "700")
        .attr("fill", "var(--accent)")
        .text(`EUA — ${pctUS}% (${(usEntry.power / 1000).toFixed(1)} GW)`);
    }
  }

  // Divisor mapa / ranking
  svg.append("line").attr("x1", mapW + 10).attr("x2", mapW + 10)
    .attr("y1", 24).attr("y2", H - 20).attr("stroke", "var(--rule)").attr("stroke-width", 1);

  // Ranking de barres horitzontals — top 10
  const bm = { t: 28, r: 8, b: 20, l: 8 };
  const topBar = barData.slice(0, 10);
  const bG = svg.append("g").attr("transform", `translate(${mapW + 20}, 0)`);
  bG.append("text").attr("x", (barW - bm.l - bm.r) / 2 + bm.l).attr("y", 17)
    .attr("text-anchor", "middle").attr("font-size", "10px").attr("font-weight", "600")
    .attr("fill", "var(--ink-soft)").text("Potència total per país (MW)");

  const bxScale = d3.scaleLinear()
    .domain([0, d3.max(topBar, d => d.power) || 1])
    .range([0, barW - bm.l - bm.r]);
  const byScale = d3.scaleBand()
    .domain(topBar.map(d => d.country))
    .range([bm.t, H - bm.b]).padding(0.2);

  const cLabel = c => {
    const found = COUNTRY_LIST.find(x => x.name === c);
    return found ? found.label : (c.length > 11 ? c.slice(0, 11) + "…" : c);
  };

  bG.append("g").selectAll("rect").data(topBar).join("rect")
    .attr("x", bm.l).attr("y", d => byScale(d.country))
    .attr("height", byScale.bandwidth()).attr("width", d => bxScale(d.power))
    .attr("fill", "var(--accent)")
    .attr("fill-opacity", d => d.country === "United States" ? 0.72 : 0.30)
    .on("mouseenter", (e, d) => showTip(
      `<strong>${cLabel(d.country)}</strong><br>` +
      `<span class="tt-row">${Math.round(d.power).toLocaleString("ca")} MW · ${d.count} clústers</span><br>` +
      `<span class="tt-row">${((d.power / totalPow) * 100).toFixed(1)}% del total</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  bG.append("g").selectAll("text.cn").data(topBar).join("text").attr("class", "cn")
    .attr("x", bm.l + 4).attr("y", d => byScale(d.country) + byScale.bandwidth() / 2)
    .attr("dy", "0.35em").attr("font-size", "10px").attr("fill", "var(--ink)")
    .text(d => cLabel(d.country));

  bG.append("g").selectAll("text.mw").data(topBar).join("text").attr("class", "mw")
    .attr("x", d => bm.l + bxScale(d.power) + 3)
    .attr("y", d => byScale(d.country) + byScale.bandwidth() / 2)
    .attr("dy", "0.35em").attr("font-size", "9px").attr("fill", "var(--ink-soft)")
    .text(d => d.power >= 1000 ? `${(d.power / 1000).toFixed(1)}k` : Math.round(d.power));
}

/* --- CHART 4: Energia al llarg del temps (línies) ------------------------ */
function renderEnergyTime(energy, mutedRegions) {
  const el = d3.select("#chart-energy-time"); el.selectAll("*").remove();
  const regions = ["North America (IEA)","Europe (IEA)","China","United States","Asia Pacific (IEA)","World"];
  const data = energy.filter(d => regions.includes(d.entity));
  const W = el.node().clientWidth, H = chartH(W, 0.50, 320, 520);
  const m = { t: 24, r: 130, b: 40, l: 50 };

  const svg = el.append("svg").attr("viewBox",`0 0 ${W} ${H}`)
    .attr("role","img")
    .attr("aria-label","Evolució del percentatge d'electricitat consumida per centres de dades per regió 2015-2025. EUA i Amèrica del Nord creixen més ràpidament.");
  svg.append("title").text("Quota d'electricitat dels centres de dades per regió (2015–2025)");

  const allYears = d3.extent(data, d => d.year);
  const x = d3.scaleLinear().domain([allYears[0], allYears[1] + 0.5]).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(data, d => d.share) * 1.12]).range([H - m.b, m.t]);

  svg.append("g").attr("class","grid").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(6).tickSize(-(H-m.t-m.b)).tickFormat("")).select(".domain").remove();
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")));
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat(d => d.toFixed(1) + "%"));

  const palette = d3.scaleOrdinal(regions, ["#0072b2","#009e73","#d55e00","#b5482e","#cc79a7","#999999"]);
  const line = d3.line().x(d => x(d.year)).y(d => y(d.share)).curve(d3.curveMonotoneX);
  const byRegion = d3.group(data, d => d.entity);

  // Recollim posicions finals per anti-col·lisió
  const labelItems = [];
  byRegion.forEach((vals, region) => {
    if (mutedRegions.has(region)) return;
    vals.sort((a, b) => a.year - b.year);
    const sw = region === "United States" ? 2.5 : 1.8;

    // Traça puntejada de fons per a tot el recorregut (inclou estimats)
    svg.append("path").datum(vals).attr("fill", "none")
      .attr("stroke", palette(region)).attr("stroke-width", sw)
      .attr("stroke-dasharray", "5 3").attr("opacity", 0.55)
      .attr("d", line);

    // Traça sòlida per als segments de dades reals (no estimades)
    const solidSegs = [];
    let inSolid = false, seg = [];
    vals.forEach((d, i) => {
      if (!d.estimated) {
        if (!inSolid) {
          seg = i > 0 ? [vals[i - 1]] : [];
          inSolid = true;
        }
        seg.push(d);
      } else {
        if (inSolid) {
          seg.push(d);
          solidSegs.push([...seg]);
          inSolid = false; seg = [];
        }
      }
    });
    if (inSolid && seg.length > 0) solidSegs.push(seg);
    solidSegs.forEach(s => {
      svg.append("path").datum(s).attr("fill", "none")
        .attr("stroke", palette(region)).attr("stroke-width", sw).attr("d", line);
    });

    const last = vals[vals.length - 1];
    const shortName = region.replace(" (IEA)", "").replace("Asia Pacific", "Asia-Pac.").replace("North America", "N. America");
    labelItems.push({ region, shortName, yPos: y(last.share), value: last.share });
  });

  // Anti-col·lisió: ordenar per posició Y i forçar separació mínima de 13px
  labelItems.sort((a, b) => a.yPos - b.yPos);
  const minGap = 13;
  for (let i = 1; i < labelItems.length; i++) {
    if (labelItems[i].yPos - labelItems[i - 1].yPos < minGap) {
      labelItems[i].yPos = labelItems[i - 1].yPos + minGap;
    }
  }
  labelItems.forEach(({ region, shortName, yPos }) => {
    svg.append("text")
      .attr("x", x(allYears[1]) + 6).attr("y", yPos)
      .attr("dy", "0.32em").attr("font-size", "10.5px").attr("fill", palette(region))
      .text(shortName);
  });

  return palette;
}

/* --- CHART 5: Cost d'entrenament al llarg del temps ---------------------- */
function renderCostTime(data) {
  const el = d3.select("#chart-cost-time");
  el.style("opacity", 0); el.selectAll("*").remove();
  const pts = data.filter(d => d.cost && d.cost > 0 && d.date);
  const W = el.node().clientWidth, H = chartH(W, 0.50, 320, 520);
  const m = { t: 30, r: 24, b: 42, l: 70 };

  const svg = el.append("svg").attr("viewBox",`0 0 ${W} ${H}`)
    .attr("role","img").attr("aria-label",`Cost d'entrenament en escala logarítmica per a ${pts.length} models amb cost estimat, creixent al llarg del temps.`);
  svg.append("title").text("Cost d'entrenament estimat per model (USD 2023)");

  if (!pts.length) {
    svg.append("text").attr("x",W/2).attr("y",H/2).attr("text-anchor","middle")
      .attr("class","axis-label").text("Cap model amb cost estimat sota els filtres actuals.");
    return;
  }

  const x = d3.scaleTime().domain(d3.extent(pts, d=>d.date)).range([m.l, W-m.r]);
  const y = d3.scaleLog().domain([d3.min(pts,d=>d.cost)*0.7, d3.max(pts,d=>d.cost)*1.4]).range([H-m.b, m.t]);

  svg.append("g").attr("class","grid").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(6).tickSize(-(H-m.t-m.b)).tickFormat("")).select(".domain").remove();
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(0,${H-m.b})`)
    .call(d3.axisBottom(x).ticks(6));
  svg.append("g").attr("class","axis-tick").attr("transform",`translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4, ".0s").tickValues(
      d3.range(Math.ceil(Math.log10(d3.min(pts,d=>d.cost))), Math.ceil(Math.log10(d3.max(pts,d=>d.cost)))+1)
        .map(e => Math.pow(10, e)))
      .tickFormat(d => fmtUSD(d)));

  svg.append("g").selectAll("circle").data(pts).join("circle")
    .attr("cx", d=>x(d.date)).attr("cy", d=>y(d.cost)).attr("r", d=>d.frontier?5.5:3.5)
    .attr("fill", d=>domainColor(d.domain)).attr("opacity",0.7)
    .attr("stroke", d=>d.frontier?"var(--ink)":"none").attr("stroke-width",0.6)
    .on("mouseenter",(e,d)=>showTip(
      `<strong>${d.model}</strong><br><span class="tt-row">${d.org} · ${d.year}</span><br>`+
      `<span class="tt-row">Cost estimat: ${fmtUSD(d.cost)}</span>`, e))
    .on("mousemove", e=>showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  // Etiquetes GPT-3 i GPT-4 directament al gràfic
  const toLabel7 = ["GPT-3", "GPT-4"];
  pts.filter(d => toLabel7.some(n => d.model.toLowerCase().includes(n.toLowerCase()))).forEach(d => {
    const lx = x(d.date) + 7, ly = y(d.cost) - 6;
    svg.append("text")
      .attr("x", lx).attr("y", ly)
      .attr("font-size", "10px").attr("font-weight", "700")
      .attr("fill", domainColor(d.domain))
      .text(d.model.length > 8 ? d.model.slice(0, 8) : d.model);
  });

  // Línia de tendència (regressió lineal en escala log)
  if (pts.length >= 4) {
    const xNum = d => d.date.getFullYear() + d.date.getMonth() / 12;
    const [slope, intercept] = leastSquares(pts.map(d => [xNum(d), Math.log10(d.cost)]));
    const [tMin, tMax] = d3.extent(pts, d => xNum(d));
    const step = (tMax - tMin) / 40;
    const trendPts = d3.range(tMin, tMax + step / 2, step).map(t => ({
      date: new Date(Math.floor(t), Math.round((t % 1) * 12), 15),
      val: Math.pow(10, slope * t + intercept),
    })).filter(p => p.val >= y.domain()[0] && p.val <= y.domain()[1]);
    svg.append("path").datum(trendPts).attr("fill", "none")
      .attr("stroke", "var(--ink-soft)").attr("stroke-dasharray", "5 3")
      .attr("stroke-width", 1.6).attr("opacity", 0.5)
      .attr("d", d3.line().x(d => x(d.date)).y(d => y(d.val)));
    // Anotació de la taxa: temps per doblar el cost
    const doublingYrs = Math.log10(2) / slope;
    if (doublingYrs > 0.3 && doublingYrs < 15) {
      svg.append("text")
        .attr("x", W - m.r - 4).attr("y", m.t + 12)
        .attr("text-anchor", "end").attr("font-size", "10px")
        .attr("fill", "var(--ink-soft)").attr("opacity", 0.75)
        .text(`↗ cost dobla cada ${doublingYrs.toFixed(1)} anys`);
    }
  }

  el.transition().duration(220).style("opacity", 1);
}

/* --- CHART 6: Concentració per organització (barres + orgType) ------------ */
const ORG_TYPE_COLOR = {
  "Industry":   "var(--accent)",
  "Academia":   "var(--c-vision)",
  "Government": "var(--c-audio)",
  "Collective": "var(--c-language)",
};
function orgTypeColorFn(t) { return ORG_TYPE_COLOR[t] || "var(--c-other)"; }

function renderConcentration(data) {
  const el = d3.select("#chart-concentration");
  el.style("opacity", 0); el.selectAll("*").remove();

  // Preservem orgType de cada org per colorar les barres
  const orgTypeMap = new Map(data.map(d => [d.org, d.orgType]));
  const counts = d3.rollups(data, v => v.length, d => d.org)
    .sort((a, b) => b[1] - a[1]).slice(0, 15)
    .map(([org, count]) => ({ org, count, orgType: orgTypeMap.get(org) || "Desconegut" }));

  const total = d3.sum(counts, d => d.count);
  const W = el.node().clientWidth, H = 30 * counts.length + 70;
  const m = { t: 20, r: 80, b: 50, l: 170 };

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Top 15 organitzacions per nombre de models. ${counts[0]?.org} lidera. Color indica tipus: indústria, acadèmia o govern.`);
  svg.append("title").text("Concentració de models per organització (top 15)");

  const x = d3.scaleLinear().domain([0, d3.max(counts, d => d.count)]).range([m.l, W - m.r]);
  const y = d3.scaleBand().domain(counts.map(d => d.org)).range([m.t, H - m.b]).padding(0.22);

  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(0,${m.t})`)
    .call(d3.axisTop(x).ticks(5)).select(".domain").remove();
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y)).select(".domain").remove();

  svg.append("g").selectAll("rect").data(counts).join("rect")
    .attr("x", m.l).attr("y", d => y(d.org)).attr("height", y.bandwidth())
    .attr("width", d => x(d.count) - m.l)
    .attr("fill", d => orgTypeColorFn(d.orgType))
    .attr("fill-opacity", d => !selectedOrg || selectedOrg === d.org ? 0.75 : 0.2)
    .attr("stroke", d => selectedOrg === d.org ? "var(--ink)" : "none")
    .attr("stroke-width", 1.8)
    .style("cursor", "pointer")
    .on("mouseenter", (e, d) => showTip(
      `<strong>${d.org}</strong><br>` +
      `<span class="tt-row">${d.count} models · ${((d.count/total)*100).toFixed(1)}% del total</span><br>` +
      `<span class="tt-row">Tipus: ${d.orgType}</span><br>` +
      `<span class="tt-row" style="color:#e0b090">${selectedOrg === d.org ? "Clica per eliminar el filtre" : "Clica per filtrar per aquesta org."}</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip)
    .on("click", (e, d) => {
      selectedOrg = selectedOrg === d.org ? null : d.org;
      rerender();
    });

  svg.append("g").selectAll("text.val").data(counts).join("text").attr("class", "val")
    .attr("x", d => x(d.count) + 5).attr("y", d => y(d.org) + y.bandwidth() / 2)
    .attr("dy", "0.32em").attr("font-size", "11px").attr("fill", "var(--ink-soft)")
    .text(d => `${d.count} (${((d.count/total)*100).toFixed(0)}%)`);

  el.transition().duration(220).style("opacity", 1);

  // Llegenda orgType
  const legendData = Object.entries(ORG_TYPE_COLOR);
  const lg = svg.append("g").attr("transform", `translate(${m.l}, ${H - m.b + 14})`);
  legendData.forEach(([type, color], i) => {
    const gx = i * 120;
    lg.append("rect").attr("x", gx).attr("y", 0).attr("width", 11).attr("height", 11)
      .attr("fill", color).attr("fill-opacity", 0.75).attr("rx", 2);
    lg.append("text").attr("x", gx + 16).attr("y", 5.5).attr("dy", "0.32em")
      .attr("font-size", "11px").attr("fill", "var(--ink-soft)").text(type);
  });
}

/* --- CHART 8: Inversió vs Models publicats per any (dual-eix) ------------ */
function renderInvestmentModels(models, investment) {
  const el = d3.select("#chart-investment");
  if (!el.node()) return;
  el.style("opacity", 0); el.selectAll("*").remove();
  if (!investment || !investment.length) return;

  const years = d3.range(2013, 2026);

  // Models publicats per any (dades filtrades)
  const modelsByYear = d3.rollup(
    models.filter(d => d.year >= 2013 && d.year <= 2025),
    v => v.length, d => d.year
  );
  const barsData = years.map(y => ({ year: y, count: modelsByYear.get(y) || 0 }));

  // Inversió per entitat — tres regions principals (World s'exclou per escala)
  const entities = ["United States", "China", "Europe"];
  const invPalette = d3.scaleOrdinal(entities, ["#b5482e", "#e69f00", "#009e73"]);
  const investByEntity = d3.group(
    investment.filter(d => entities.includes(d.entity) && d.year >= 2013 && d.year <= 2025),
    d => d.entity
  );

  const W = el.node().clientWidth, H = chartH(W, 0.50, 320, 520);
  const m = { t: 30, r: 110, b: 50, l: 55 };

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Gràfic dual: barres de models d'IA publicats per any (eix esquerre) i línies d'empreses d'IA fundades per país (eix dret, 2013-2025). Mostra correlació entre inversió i producció de models.`);
  svg.append("title").text("Inversió i producció de models d'IA per any (2013–2025)");

  const x = d3.scaleBand().domain(years).range([m.l, W - m.r]).padding(0.28);
  const yLeft = d3.scaleLinear()
    .domain([0, d3.max(barsData, d => d.count) * 1.18]).range([H - m.b, m.t]);
  const maxInv = d3.max(
    investment.filter(d => entities.includes(d.entity)),
    d => d.value
  ) || 1000;
  const yRight = d3.scaleLinear()
    .domain([0, maxInv * 1.15]).range([H - m.b, m.t]);

  // Grid horitzontal (basada en l'eix esquerre)
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(yLeft).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(""))
    .select(".domain").remove();

  // Eixos
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues(years.filter(y => y % 2 === 0)).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(yLeft).ticks(5));
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${W - m.r},0)`)
    .call(d3.axisRight(yRight).ticks(5));

  // Labels eixos
  svg.append("text").attr("class", "axis-label")
    .attr("transform", "rotate(-90)").attr("x", -(H / 2)).attr("y", 16)
    .attr("text-anchor", "middle").text("Models publicats (any)");
  svg.append("text").attr("class", "axis-label")
    .attr("x", W - m.r + 4).attr("y", m.t - 8)
    .attr("font-size", "11px").attr("text-anchor", "start").text("Empr. fundades →");

  // Barres (models per any, eix esquerre)
  svg.append("g").selectAll("rect").data(barsData).join("rect")
    .attr("x", d => x(d.year))
    .attr("y", d => yLeft(d.count))
    .attr("width", x.bandwidth())
    .attr("height", d => yLeft(0) - yLeft(d.count))
    .attr("fill", "var(--accent)").attr("fill-opacity", 0.22)
    .attr("stroke", "var(--accent)").attr("stroke-width", 0.8)
    .on("mouseenter", (e, d) => showTip(
      `<strong>${d.year}</strong><br><span class="tt-row">${d.count} models publicats</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  // Línies inversió per entitat (eix dret)
  const line = d3.line()
    .x(d => x(d.year) + x.bandwidth() / 2)
    .y(d => yRight(d.value))
    .curve(d3.curveMonotoneX);

  investByEntity.forEach((vals, entity) => {
    vals.sort((a, b) => a.year - b.year);
    svg.append("path").datum(vals)
      .attr("fill", "none")
      .attr("stroke", invPalette(entity))
      .attr("stroke-width", entity === "World" ? 2.2 : 1.6)
      .attr("stroke-dasharray", entity === "World" ? "5 3" : "none")
      .attr("d", line);
    const last = vals[vals.length - 1];
    if (!last) return;
    svg.append("circle")
      .attr("cx", x(last.year) + x.bandwidth() / 2).attr("cy", yRight(last.value))
      .attr("r", 3).attr("fill", invPalette(entity));
    svg.append("text")
      .attr("x", x(last.year) + x.bandwidth() / 2 + 6)
      .attr("y", yRight(last.value)).attr("dy", "0.32em")
      .attr("font-size", "10px").attr("fill", invPalette(entity))
      .text(entity === "United States" ? "EUA" : entity);
  });

  // Llegenda compacta (barres = models, línies = empreses)
  const lgG = svg.append("g").attr("transform", `translate(${m.l + 4}, ${m.t + 4})`);
  lgG.append("rect").attr("x", 0).attr("y", 0).attr("width", 12).attr("height", 12)
    .attr("fill", "var(--accent)").attr("fill-opacity", 0.22)
    .attr("stroke", "var(--accent)").attr("stroke-width", 0.8);
  lgG.append("text").attr("x", 17).attr("y", 6).attr("dy", "0.32em")
    .attr("font-size", "10px").attr("fill", "var(--ink-soft)").text("Models publicats (barres, eix esq.)");
  lgG.append("line").attr("x1", 0).attr("x2", 18).attr("y1", 22).attr("y2", 22)
    .attr("stroke", "#b5482e").attr("stroke-width", 1.6);
  lgG.append("text").attr("x", 23).attr("y", 22).attr("dy", "0.32em")
    .attr("font-size", "10px").attr("fill", "var(--ink-soft)").text("Empreses fundades / país (línies, eix dret)");

  el.transition().duration(220).style("opacity", 1);
  return invPalette;
}

/* --- CHART 6b: Energia d'entrenament per model (scatter log GWh) ---------- */
function renderTrainingEnergy(trainingEnergy) {
  const el = d3.select("#chart-training-energy");
  if (!el.node()) return;
  el.selectAll("*").remove();
  if (!trainingEnergy || trainingEnergy.length < 2) return;

  const W = el.node().clientWidth, H = chartH(W, 0.50, 320, 520);
  const m = { t: 28, r: 24, b: 44, l: 82 };

  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", `Scatter de l'energia d'entrenament de ${trainingEnergy.length} models d'IA en escala logarítmica. GPT-4 va consumir 50 GWh, 1.786 vegades més que GPT-2.`);
  svg.append("title").text("Energia d'entrenament per model (GWh, escala log)");

  const xMin = d3.min(trainingEnergy, d => d.year);
  const xMax = d3.max(trainingEnergy, d => d.year);
  const x = d3.scaleLinear()
    .domain([xMin - 0.5, xMax + 0.5])
    .range([m.l, W - m.r]);

  // Domini snapat a potències de 10 per a escala log neta
  const ghwMin = d3.min(trainingEnergy, d => d.ghw);
  const ghwMax = d3.max(trainingEnergy, d => d.ghw);
  const yLo = Math.pow(10, Math.floor(Math.log10(ghwMin)) - 0);
  const yHi = Math.pow(10, Math.ceil(Math.log10(ghwMax))  + 0) * 2;
  const y = d3.scaleLog().domain([yLo, yHi]).range([H - m.b, m.t]).clamp(true);

  // Ticks explícits: una potència de 10 per nivell → ZERO solapament
  const tickVals = [];
  for (let v = yLo; v <= yHi * 1.1; v *= 10) tickVals.push(v);
  const fmtY = v => {
    if (v >= 1)      return `${v >= 100 ? v : v} GWh`;
    if (v >= 0.001)  return `${Math.round(v * 1000)} MWh`;
    return `${Math.round(v * 1e6)} kWh`;
  };

  // Grid horitzontal (una línia per tick)
  svg.append("g").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues(tickVals).tickSize(-(W - m.l - m.r)).tickFormat(""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .attr("stroke", "var(--rule)").attr("stroke-dasharray", "3 2").attr("opacity", 0.6));

  // Eixos
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x)
      .ticks(Math.min(xMax - xMin + 1, 8))
      .tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues(tickVals).tickFormat(fmtY));
  svg.append("text").attr("transform", "rotate(-90)")
    .attr("x", -(H / 2)).attr("y", 16)
    .attr("text-anchor", "middle").attr("font-size", "11px").attr("fill", "var(--ink-soft)")
    .text("Energia d'entrenament (escala log)");

  // Cercles
  const rScale = d3.scaleSqrt()
    .domain([0, d3.max(trainingEnergy, d => d.params)])
    .range([4, 20]);

  svg.append("g").selectAll("circle").data(trainingEnergy).join("circle")
    .attr("cx", d => x(d.year)).attr("cy", d => y(d.ghw))
    .attr("r", d => rScale(d.params))
    .attr("fill", d => domainColor(d.domain)).attr("fill-opacity", 0.65)
    .attr("stroke", d => domainColor(d.domain)).attr("stroke-width", 1)
    .on("mouseenter", (e, d) => showTip(
      `<strong>${d.model}</strong><br>` +
      `<span class="tt-row">${d.org} · ${d.year}</span><br>` +
      `<span class="tt-row">Energia: ${d.ghw >= 1 ? d.ghw.toFixed(1) + " GWh" : (d.ghw * 1000).toFixed(0) + " MWh"}</span><br>` +
      `<span class="tt-row">Paràmetres: ${d.params >= 1 ? d.params.toFixed(0) + " B" : (d.params * 1000).toFixed(0) + " M"}</span>`, e))
    .on("mousemove", e => showTip(tooltip.html(), e))
    .on("mouseleave", hideTip);

  // Etiquetes amb evitació de col·lisió vertical (greedy pass)
  const toLabel = ["GPT-2", "GPT-3", "GPT-4", "Llama 3.1 405B", "Gopher"];
  const labeled = trainingEnergy
    .filter(d => toLabel.includes(d.model))
    .map(d => ({
      ...d,
      px: x(d.year), py: y(d.ghw), r: rScale(d.params),
    }))
    .sort((a, b) => a.py - b.py);  // ordenats de dalt (petit py) a baix

  // Posició inicial: damunt del cercle
  labeled.forEach(d => { d.ly = d.py - d.r - 5; });

  // Pas endavant: empeny cap amunt si massa a prop del de sobre
  const MIN_GAP = 13;
  for (let i = 1; i < labeled.length; i++) {
    const prev = labeled[i - 1], cur = labeled[i];
    if (cur.ly - prev.ly < MIN_GAP) cur.ly = prev.ly + MIN_GAP;
  }
  // Pas enrere: empeny cap avall si massa a prop del de sota
  for (let i = labeled.length - 2; i >= 0; i--) {
    const cur = labeled[i], next = labeled[i + 1];
    if (next.ly - cur.ly < MIN_GAP) cur.ly = next.ly - MIN_GAP;
  }
  // Limita als marges del SVG
  labeled.forEach(d => {
    d.ly = Math.max(m.t + 9, Math.min(H - m.b - 4, d.ly));
  });

  labeled.forEach(d => {
    // Línia de líder si l'etiqueta s'ha desplaçat
    if (Math.abs(d.ly - (d.py - d.r - 5)) > 3) {
      svg.append("line")
        .attr("x1", d.px).attr("y1", d.py - d.r)
        .attr("x2", d.px).attr("y2", d.ly + 2)
        .attr("stroke", domainColor(d.domain))
        .attr("stroke-width", 0.7).attr("opacity", 0.45);
    }
    const shortName = d.model === "Llama 3.1 405B" ? "Llama 405B" : d.model;
    svg.append("text")
      .attr("x", d.px + 5).attr("y", d.ly)
      .attr("font-size", "9.5px").attr("font-weight", "700")
      .attr("fill", domainColor(d.domain))
      .text(shortName);
  });

  // Llegenda de mida (paràmetres) — cantonada superior dreta
  const lgX = W - m.r - 90, lgY = m.t + 6;
  svg.append("text").attr("x", lgX).attr("y", lgY).attr("font-size", "9px")
    .attr("fill", "var(--ink-soft)").text("Mida: paràmetres");
  [{ p: 100, label: "100 B" }, { p: 500, label: "500 B" }, { p: 1600, label: "1.600 B" }]
    .forEach(({ p, label }, i) => {
      const r = rScale(p);
      const cx = lgX + 10 + r, cy = lgY + 20 + i * 26;
      svg.append("circle").attr("cx", cx).attr("cy", cy).attr("r", r)
        .attr("fill", "none").attr("stroke", "var(--ink-soft)").attr("stroke-width", 0.8);
      svg.append("text").attr("x", cx + r + 5).attr("y", cy)
        .attr("dy", "0.32em").attr("font-size", "9px").attr("fill", "var(--ink-soft)").text(label);
    });
}

/* --- CHART 7: Obert vs Tancat (àrea apilada normalitzada en %) ------------ */
function renderOpenClosed(data) {
  const el = d3.select("#chart-openclosed");
  el.style("opacity", 0); el.selectAll("*").remove();
  const cats = ["Obert","Tancat (API)","No publicat","Altres","Desconegut"];
  const palette = d3.scaleOrdinal(cats, ["#009e73","#d55e00","#999999","#cc79a7","#d8d2c4"]);
  const recent = data.filter(d => d.year >= 2015);
  const byYear = Array.from(d3.group(recent, d => d.year), ([year, vals]) => {
    const o = { year };
    cats.forEach(c => o[c] = vals.filter(v => v.access === c).length);
    return o;
  }).sort((a, b) => a.year - b.year);

  const W = el.node().clientWidth, H = chartH(W, 0.50, 320, 520);
  const m = { t: 20, r: 24, b: 40, l: 54 };
  const svg = el.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img")
    .attr("aria-label", "Àrea apilada normalitzada (%) de models per tipus d'accés i any (2015-2025), mostrant com la frontera s'ha privatitzat progressivament.");
  svg.append("title").text("Evolució dels models per tipus d'accés (obert vs tancat, 2015–2025)");

  if (!byYear.length) return palette;

  // Normalitzar a proporcions (0–1) per mostrar % en comptes de recompte absolut
  const byYearPct = byYear.map(d => {
    const total = cats.reduce((s, c) => s + (d[c] || 0), 0);
    const row = { year: d.year, _total: total };
    cats.forEach(c => row[c] = total ? (d[c] || 0) / total : 0);
    return row;
  });

  const x = d3.scaleLinear().domain(d3.extent(byYearPct, d => d.year)).range([m.l, W - m.r]);
  const stack = d3.stack().keys(cats)(byYearPct);
  const y = d3.scaleLinear().domain([0, 1]).range([H - m.b, m.t]);

  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).ticks(8).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis-tick").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(d => (d * 100).toFixed(0) + "%"));

  // Línies de referència 25 / 50 / 75%
  [0.25, 0.5, 0.75].forEach(pct => {
    svg.append("line")
      .attr("x1", m.l).attr("x2", W - m.r)
      .attr("y1", y(pct)).attr("y2", y(pct))
      .attr("stroke", "var(--ink)").attr("stroke-dasharray", "3 3").attr("opacity", 0.25);
    svg.append("text")
      .attr("x", m.l - 4).attr("y", y(pct)).attr("text-anchor", "end")
      .attr("dy", "0.32em").attr("font-size", "10px").attr("fill", "var(--ink-soft)")
      .text((pct * 100) + "%");
  });

  // Overlay per capturar moviment de ratolí i mostrar tooltip amb any+dades
  const bisect = d3.bisector(d => d.year).center;
  const area = d3.area().x(d => x(d.data.year)).y0(d => y(d[0])).y1(d => y(d[1]))
    .curve(d3.curveMonotoneX);

  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", area)
    .attr("fill", d => palette(d.key)).attr("fill-opacity", 0.85)
    .on("mouseenter", (e, d) => {
      // Calcula el % aproximat en el punt d'entrada
      const mx = x.invert(d3.pointer(e, svg.node())[0]);
      const idx = Math.max(0, Math.min(byYearPct.length - 1, bisect(byYearPct, mx)));
      const row = byYearPct[idx];
      const pct = row ? (row[d.key] * 100).toFixed(0) : "—";
      showTip(`<strong>${d.key}</strong><br>` +
        `<span class="tt-row">${row?._total || "?"} models · ${row?.year || ""}</span><br>` +
        `<span class="tt-row">${pct}% del total d'aquell any</span>`, e);
    })
    .on("mousemove", (e, d) => {
      const mx = x.invert(d3.pointer(e, svg.node())[0]);
      const idx = Math.max(0, Math.min(byYearPct.length - 1, bisect(byYearPct, mx)));
      const row = byYearPct[idx];
      const pct = row ? (row[d.key] * 100).toFixed(0) : "—";
      showTip(`<strong>${d.key}</strong><br>` +
        `<span class="tt-row">${row?._total || "?"} models · ${row?.year || ""}</span><br>` +
        `<span class="tt-row">${pct}% del total d'aquell any</span>`, e);
    })
    .on("mouseleave", hideTip);

  el.transition().duration(220).style("opacity", 1);
  return palette;
}
