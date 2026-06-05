/* ============================================================================
   ORQUESTRACIÓ PRINCIPAL
   ========================================================================== */

let DB = null;
const mutedDomains = new Set();
const mutedRegions = new Set();
let energyPalette = null, accessPalette = null;
let selectedOrg = null;  // filtre cross-chart per organització
let filterText = "";     // cerca de text lliure

const filters = { yearMax: 2026, domain: "all", confMin: 0, frontier: "all" };

/* --- Aplica filtres globals al dataset de models ------------------------- */
function filteredModels() {
  const q = filterText.toLowerCase();
  return DB.models.filter(d =>
    (!selectedOrg || d.org === selectedOrg) &&
    (d.year ? d.year <= filters.yearMax : true) &&
    (filters.domain === "all" || d.domain === filters.domain) &&
    (d.confRank >= filters.confMin) &&
    (filters.frontier === "all" || d.frontier) &&
    (!q || d.model.toLowerCase().includes(q) || d.org.toLowerCase().includes(q))
  );
}

/* --- Estadístiques animades al sidebar ---------------------------------- */
function animateStat(elId, target) {
  const el = document.getElementById(elId);
  const start = +(el.textContent.replace(/\D/g, "")) || 0;
  const diff = target - start;
  if (Math.abs(diff) < 2 || !diff) { el.textContent = target.toLocaleString("ca-ES"); return; }
  let t = 0; const steps = 12;
  const iv = setInterval(() => {
    t++;
    el.textContent = Math.round(start + diff * (t / steps)).toLocaleString("ca-ES");
    if (t >= steps) clearInterval(iv);
  }, 16);
}

function updateStats(models) {
  const orgs = new Set(models.map(d => d.org)).size;
  const countries = new Set(models.map(d => d.country).filter(Boolean)).size;
  const maxC = d3.max(models, d => d.compute);

  animateStat("stat-models", models.length);
  animateStat("stat-orgs", orgs);
  animateStat("stat-countries", countries);
  document.getElementById("stat-compute").textContent = maxC ? fmtFlop(maxC) : "—";

  // Pill de l'organització seleccionada
  const pill = document.getElementById("active-filter-pill");
  if (selectedOrg) {
    pill.style.display = "block";
    pill.textContent = `✕ ${selectedOrg}`;
    pill.onclick = () => { selectedOrg = null; rerender(); };
    pill.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { selectedOrg = null; rerender(); } };
  } else {
    pill.style.display = "none";
  }
}

/* --- URL state ---------------------------------------------------------- */
function updateURL() {
  const p = new URLSearchParams();
  if (filters.yearMax !== 2026) p.set("y", filters.yearMax);
  if (filters.domain !== "all") p.set("d", filters.domain);
  if (filters.confMin !== 0) p.set("c", filters.confMin);
  if (filters.frontier !== "all") p.set("f", "1");
  if (selectedOrg) p.set("o", encodeURIComponent(selectedOrg));
  if (filterText) p.set("q", encodeURIComponent(filterText));
  const qs = p.toString();
  window.history.replaceState(null, "", qs ? "?" + qs : location.pathname);
}

function loadFiltersFromURL() {
  const p = new URLSearchParams(location.search);
  if (p.has("y")) {
    filters.yearMax = +p.get("y");
    document.getElementById("f-year").value = filters.yearMax;
    document.getElementById("year-readout").textContent = filters.yearMax;
  }
  if (p.has("d")) {
    filters.domain = p.get("d");
    document.getElementById("f-domain").value = filters.domain;
  }
  if (p.has("c")) {
    filters.confMin = +p.get("c");
    document.getElementById("f-confidence").value = filters.confMin;
  }
  if (p.has("f")) {
    filters.frontier = "frontier";
    document.getElementById("f-frontier").value = "frontier";
  }
  if (p.has("o")) { selectedOrg = decodeURIComponent(p.get("o")); }
  if (p.has("q")) {
    filterText = decodeURIComponent(p.get("q"));
    const fs = document.getElementById("f-search");
    if (fs) fs.value = filterText;
  }
}

/* --- Re-renderitza tots els gràfics dependents de filtres ---------------- */
function rerender() {
  const fm = filteredModels();
  updateStats(fm);
  renderComputeTime(fm, mutedDomains);
  renderComputeParams(fm, mutedDomains);
  renderCostTime(fm);
  renderInvestmentModels(fm, DB.investment);
  renderConcentration(fm);
  accessPalette = renderOpenClosed(fm);
  buildAccessLegend();
  updateURL();
}

/* --- Re-renderitza tots els gràfics (incl. mapa i energia) --------------- */
function rerenderAll() {
  if (!DB) return;
  rerender();
  renderClusterMap(DB.clusters);
  energyPalette = renderEnergyTime(DB.energy, mutedRegions);
  buildEnergyLegend();
  renderTrainingEnergy(DB.trainingEnergy);
}

/* --- Sidebar col·lapsable ------------------------------------------------- */
function setupSidebarCollapse() {
  const btn = document.getElementById("sidebar-toggle");
  if (!btn) return;

  // Restaura estat guardat
  if (localStorage.getItem("sidebar-collapsed") === "1") {
    document.body.classList.add("sidebar-collapsed");
    btn.setAttribute("aria-expanded", "false");
  }

  btn.addEventListener("click", () => {
    const isCollapsed = document.body.classList.toggle("sidebar-collapsed");
    btn.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
    localStorage.setItem("sidebar-collapsed", isCollapsed ? "1" : "0");
    // Re-renderitza gràfics quan l'àrea de content canvia d'amplada
    clearTimeout(window._collapseRt);
    window._collapseRt = setTimeout(rerenderAll, 280);
  });
}

/* --- Sidebar redimensionable (sidebar és fixed: canvia --sidebar-w) ------- */
function setupSidebarResize() {
  const resizer = document.getElementById("sidebar-resizer");
  if (!resizer) return;

  // Restaura amplada guardada
  const saved = localStorage.getItem("sidebar-width");
  if (saved) {
    const w = Math.max(180, Math.min(480, +saved));
    document.documentElement.style.setProperty("--sidebar-w", w + "px");
  }

  resizer.addEventListener("mousedown", e => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w")
    ) || 272;

    resizer.classList.add("is-dragging");
    document.body.style.cursor     = "col-resize";
    document.body.style.userSelect = "none";

    function onMove(ev) {
      const w = Math.max(180, Math.min(480, startW + ev.clientX - startX));
      document.documentElement.style.setProperty("--sidebar-w", w + "px");
      clearTimeout(window._sidebarRt);
      window._sidebarRt = setTimeout(rerenderAll, 150);
    }

    function onUp() {
      resizer.classList.remove("is-dragging");
      document.body.style.cursor     = "";
      document.body.style.userSelect = "";
      const finalW = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w")
      );
      localStorage.setItem("sidebar-width", Math.round(finalW));
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup",   onUp);
    }

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup",   onUp);
  });
}

/* --- Modal fullscreen + descàrrega SVG ---------------------------------- */
function closeModal() {
  document.getElementById("chart-modal").classList.remove("open");
}

function setupChartControls() {
  // Fullscreen
  document.querySelectorAll(".fs-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".chart-card");
      const svgEl = card.querySelector("svg");
      if (!svgEl) return;
      const titleEl = card.querySelector(".chart-title");
      const title = titleEl ? titleEl.textContent : "";
      const inner = document.getElementById("chart-modal-content");
      inner.innerHTML = "";
      const clone = svgEl.cloneNode(true);
      clone.style.cssText = "width:100%;height:auto;max-height:80vh;";
      inner.appendChild(clone);
      const modalTitle = document.getElementById("chart-modal-title");
      if (modalTitle) modalTitle.textContent = title;
      document.getElementById("chart-modal").classList.add("open");
    });
  });

  document.getElementById("chart-modal-close").addEventListener("click", closeModal);
  document.getElementById("chart-modal").addEventListener("click", e => {
    if (e.target === document.getElementById("chart-modal")) closeModal();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  // Download SVG
  document.querySelectorAll(".dl-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".chart-card");
      const svgEl = card.querySelector("svg");
      if (!svgEl) return;
      const titleEl = card.querySelector(".chart-title");
      const name = titleEl
        ? titleEl.textContent.slice(0, 40).replace(/\s+/g, "-").toLowerCase()
        : "chart";
      const serializer = new XMLSerializer();
      const svgStr = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(svgEl);
      const blob = new Blob([svgStr], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = name + ".svg";
      a.click(); URL.revokeObjectURL(url);
    });
  });
}

/* --- Llegendes interactives --------------------------------------------- */
function buildDomainLegend() {
  const doms = Array.from(new Set(DB.models.map(d => d.domain)))
    .filter(d => DOMAIN_COLORS[d]).concat(["Altres"]);
  const el = d3.select("#legend-domains"); el.selectAll("*").remove();
  doms.forEach(dom => {
    const item = el.append("div").attr("class", "legend-item").attr("tabindex", "0")
      .attr("role", "button").attr("aria-pressed", "false")
      .on("click", () => toggleDomain(dom, item))
      .on("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleDomain(dom, item); }
      });
    item.append("span").attr("class", "legend-swatch").style("background", domainColor(dom));
    item.append("span").text(dom);
  });
}
function toggleDomain(dom, item) {
  if (mutedDomains.has(dom)) {
    mutedDomains.delete(dom); item.classed("muted", false).attr("aria-pressed", "false");
  } else {
    mutedDomains.add(dom); item.classed("muted", true).attr("aria-pressed", "true");
  }
  const fm = filteredModels();
  renderComputeTime(fm, mutedDomains);
  renderComputeParams(fm, mutedDomains);
}
function buildAccessLegend() {
  if (!accessPalette) return;
  const el = d3.select("#legend-access"); el.selectAll("*").remove();
  accessPalette.domain().forEach(cat => {
    const item = el.append("div").attr("class", "legend-item");
    item.append("span").attr("class", "legend-swatch").style("background", accessPalette(cat));
    item.append("span").text(cat);
  });
}
function buildEnergyLegend() {
  if (!energyPalette) return;
  const el = d3.select("#legend-energy"); el.selectAll("*").remove();
  energyPalette.domain().forEach(region => {
    const item = el.append("div")
      .attr("class", "legend-item" + (mutedRegions.has(region) ? " muted" : ""))
      .attr("tabindex", "0").attr("role", "button")
      .attr("aria-pressed", mutedRegions.has(region) ? "true" : "false")
      .style("cursor", "pointer");
    item.append("span").attr("class", "legend-swatch").style("background", energyPalette(region));
    item.append("span").text(region.replace(" (IEA)", ""));

    const toggle = () => {
      if (mutedRegions.has(region)) {
        mutedRegions.delete(region);
        item.classed("muted", false).attr("aria-pressed", "false");
      } else {
        mutedRegions.add(region);
        item.classed("muted", true).attr("aria-pressed", "true");
      }
      energyPalette = renderEnergyTime(DB.energy, mutedRegions);
    };
    item.on("click", toggle)
        .on("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  });
}

/* --- Diccionari de variables --------------------------------------------- */
function renderDictionary() {
  const container = d3.select("#dict-container");
  Object.values(DATA_DICTIONARY).forEach(ds => {
    const card = container.append("div");
    const table = card.append("table").attr("class", "dict-table");
    table.append("caption").text(ds.label);
    card.insert("p", ".dict-table + *").attr("class", "dict-grain").text("Gra: " + ds.grain);
    const head = table.append("thead").append("tr");
    ["Variable", "Rol", "Descripció"].forEach(h => head.append("th").text(h));
    const tb = table.append("tbody");
    ds.fields.forEach(f => {
      const tr = tb.append("tr");
      tr.append("td").html(`<code>${f.col}</code>` +
        (f.complete ? `<br><small style="color:var(--ink-soft)">${f.complete} complet</small>` : ""));
      tr.append("td").append("span").attr("class", `role-pill role-${f.role}`).text(f.role);
      tr.append("td").text(f.desc);
    });
  });
}

/* --- Navegació sticky al sidebar ---------------------------------------- */
function setupNav() {
  const links = document.querySelectorAll(".sidebar-nav a");
  // Recull totes les seccions que tinguin id referenciats als links + #intro
  const sectionIds = ["intro", "axis1", "axis2", "axis3", "reflection", "dictionary"];
  const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean);
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        links.forEach(l => l.classList.toggle("active",
          l.getAttribute("href") === "#" + en.target.id));
      }
    });
  }, { rootMargin: "-20% 0px -70% 0px" });
  sections.forEach(s => obs.observe(s));
}

/* --- Filtres ------------------------------------------------------------- */
function setupFilters() {
  const yEl = document.getElementById("f-year");
  const yRead = document.getElementById("year-readout");
  yEl.addEventListener("input", e => {
    filters.yearMax = +e.target.value; yRead.textContent = e.target.value; rerender();
  });
  document.getElementById("f-domain").addEventListener("change", e => {
    filters.domain = e.target.value; rerender();
  });
  document.getElementById("f-confidence").addEventListener("change", e => {
    filters.confMin = +e.target.value; rerender();
  });
  document.getElementById("f-frontier").addEventListener("change", e => {
    filters.frontier = e.target.value; rerender();
  });

  // Cerca de text
  const fsEl = document.getElementById("f-search");
  if (fsEl) {
    fsEl.addEventListener("input", e => { filterText = e.target.value.trim(); rerender(); });
  }

  // Botons step any ‹ ›
  const yearPrev = document.getElementById("year-prev");
  const yearNext = document.getElementById("year-next");
  if (yearPrev) {
    yearPrev.addEventListener("click", () => {
      if (filters.yearMax > 2010) {
        filters.yearMax--; yEl.value = filters.yearMax; yRead.textContent = filters.yearMax; rerender();
      }
    });
  }
  if (yearNext) {
    yearNext.addEventListener("click", () => {
      if (filters.yearMax < 2026) {
        filters.yearMax++; yEl.value = filters.yearMax; yRead.textContent = filters.yearMax; rerender();
      }
    });
  }

  document.getElementById("reset-filters").addEventListener("click", () => {
    filters.yearMax = 2026; filters.domain = "all"; filters.confMin = 0; filters.frontier = "all";
    selectedOrg = null; filterText = "";
    yEl.value = 2026; yRead.textContent = "2026";
    document.getElementById("f-domain").value = "all";
    document.getElementById("f-confidence").value = "0";
    document.getElementById("f-frontier").value = "all";
    if (fsEl) fsEl.value = "";
    mutedDomains.clear();
    buildDomainLegend();
    rerender();
  });
}

/* --- Animació temporal --------------------------------------------------- */
function setupAnimateButton() {
  const btn = document.getElementById("btn-animate");
  const yEl = document.getElementById("f-year");
  const yRead = document.getElementById("year-readout");
  let timer = null;
  btn.addEventListener("click", () => {
    if (timer) {
      clearInterval(timer); timer = null; btn.textContent = "▶ Anima"; return;
    }
    btn.textContent = "⏹ Atura";
    let y = 2010;
    filters.yearMax = y; yEl.value = y; yRead.textContent = y; rerender();
    timer = setInterval(() => {
      y++;
      filters.yearMax = y; yEl.value = y; yRead.textContent = y; rerender();
      if (y >= 2026) { clearInterval(timer); timer = null; btn.textContent = "▶ Anima"; }
    }, 480);
  });
}

/* --- Desplegable de dominis --------------------------------------------- */
function populateDomainFilter() {
  const sel = document.getElementById("f-domain");
  Array.from(new Set(DB.models.map(d => d.domain))).sort().forEach(dom => {
    const o = document.createElement("option"); o.value = dom; o.textContent = dom;
    sel.appendChild(o);
  });
}

/* --- Arrencada ----------------------------------------------------------- */
async function init() {
  try {
    DB = await loadAllData();
  } catch (err) {
    console.error(err);
    document.querySelector(".content").insertAdjacentHTML("afterbegin",
      `<div class="error-box"><strong>No s'han pogut carregar els CSV.</strong><br>
       Assegura't que els quatre fitxers són a la carpeta <code>data/</code>.
       Detall: ${err.message}</div>`);
    return;
  }

  // Amaga el loading overlay
  const overlay = document.getElementById("loading-overlay");
  if (overlay) overlay.remove();

  // Carrega filtres des de URL (abans del primer render)
  loadFiltersFromURL();

  populateDomainFilter();
  buildDomainLegend();
  renderDictionary();
  setupNav();
  setupFilters();
  setupAnimateButton();
  setupChartControls();
  setupSidebarCollapse();
  setupSidebarResize();

  // Render inicial
  rerenderAll();

  // Re-render responsiu (debounced)
  let rt;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(rerenderAll, 250);
  });
}

document.addEventListener("DOMContentLoaded", init);
