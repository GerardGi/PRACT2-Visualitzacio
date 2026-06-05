/* ============================================================================
   CÀRREGA I NETEJA DE DADES
   ----------------------------------------------------------------------------
   Gestiona les imperfeccions reals documentades a la Part I:
   · Notació científica i valors buits en columnes numèriques
   · Homogeneïtzació de noms d'organització (Google/DeepMind → Google DeepMind)
   · Camps multivalor separats per comes (Country, Domain)
   · Escales log per a distribucions exponencials (>20 ordres de magnitud)

   NOTA SOBRE RUTES: els CSV s'esperen a ./data/. Si publiques a GitHub Pages,
   inclou-los al repo. Alternativament, descomenta les URL d'Epoch AI per
   càrrega remota (CORS permès per Epoch AI).
   ========================================================================== */

const DATA_PATHS = {
  models:         "data/all_ai_models.csv",
  clusters:       "data/gpu_clusters.csv",
  energy:         "data/data-centers-share-electricity-demand.csv",
  investment:     "data/newly-funded-artificial-intelligence-companies.csv",
  trainingEnergy: "data/ai-training-energy.csv",
};

// Alternativa remota (si no vols allotjar els CSV):
// models: "https://epoch.ai/data/epochdb/all_ai_models.csv",
// clusters: "https://epoch.ai/data/gpu_clusters.csv",

/* --- Helpers de parsing robust ------------------------------------------- */

// Converteix string a número gestionant notació científica, comes i buits.
function num(v) {
  if (v === undefined || v === null || v === "" || v === "NA") return null;
  const n = +String(v).replace(/,/g, "").trim();
  return Number.isFinite(n) ? n : null;
}

// Homogeneïtzació d'organitzacions (el cas documentat al feedback).
const ORG_CANON = {
  "deepmind": "Google DeepMind",
  "google deepmind": "Google DeepMind",
  "google": "Google",
  "google research": "Google",
  "google brain": "Google",
  "openai": "OpenAI",
  "meta ai": "Meta",
  "meta": "Meta",
  "facebook ai research": "Meta",
  "microsoft": "Microsoft",
  "microsoft research": "Microsoft",
};
function canonOrg(v) {
  if (!v) return "Desconegut";
  const first = v.split(",")[0].trim();
  return ORG_CANON[first.toLowerCase()] || first;
}

// Primer valor d'un camp multivalor (per a Country, Domain en col·laboracions).
function firstOf(v) {
  if (!v) return null;
  return v.split(",")[0].trim();
}

// Normalitza noms llargs de país (ISO 3166 verbose → nom curt estàndard).
const COUNTRY_NAME_MAP = {
  "united states of america": "United States",
  "korea (republic of)":      "South Korea",
  "united kingdom of great britain and northern ireland": "United Kingdom",
  "russian federation":        "Russia",
  "iran (islamic republic of)": "Iran",
  "taiwan, province of china": "Taiwan",
  "viet nam":                  "Vietnam",
  "united arab emirates":      "UAE",
};
function canonCountry(v) {
  if (!v) return "Desconegut";
  return COUNTRY_NAME_MAP[v.toLowerCase()] || v;
}

// Normalització d'accessibilitat a obert/tancat per a la ràtio narrativa.
function accessClass(v) {
  if (!v) return "Desconegut";
  const s = v.toLowerCase();
  if (s.includes("open weights") || s.includes("open source")) return "Obert";
  if (s.includes("api") || s.includes("hosted")) return "Tancat (API)";
  if (s.includes("unreleased")) return "No publicat";
  return "Altres";
}

// Ordre de la dimensió ordinal de confiança (per a codificació visual).
const CONFIDENCE_ORDER = { "Confident": 3, "Likely": 2, "Speculative": 1, "Unknown": 0 };
const CONFIDENCE_OPACITY = { "Confident": 0.9, "Likely": 0.6, "Speculative": 0.35, "Unknown": 0.2 };

/* --- Pipeline de neteja per dataset -------------------------------------- */

function cleanModels(raw) {
  return raw.map(d => {
    const compute = num(d["Training compute (FLOP)"]);
    const params  = num(d["Parameters"]);
    const date    = d["Publication date"] ? new Date(d["Publication date"]) : null;
    return {
      model:       d["Model"],
      domain:      firstOf(d["Domain"]) || "Altres",
      org:         canonOrg(d["Organization"]),
      country:     canonCountry(firstOf(d["Country (of organization)"])) || "Desconegut",
      date,
      year:        date && !isNaN(date) ? date.getFullYear() : null,
      compute,
      params,
      logCompute:  compute ? Math.log10(compute) : null,
      logParams:   params ? Math.log10(params) : null,
      cost:        num(d["Training compute cost (2023 USD)"]),
      power:       num(d["Training power draw (W)"]),
      orgType:     firstOf(d["Organization categorization"]) || "Desconegut",
      access:      accessClass(d["Model accessibility"]),
      frontier:    (d["Frontier model"] === "True" || d["Frontier model"] === "Yes"),
      confidence:  d["Confidence"] || "Unknown",
      confRank:    CONFIDENCE_ORDER[d["Confidence"]] ?? 0,
    };
  }).filter(d => d.year && d.year >= 1950);  // descarta dates invàlides
}

function cleanClusters(raw) {
  return raw.map(d => ({
    name:     d["Name"],
    status:   d["Status"] || "Desconegut",
    country:  canonCountry(firstOf(d["Country"])) || "Desconegut",
    owner:    canonOrg(d["Owner"]),
    logOps:   num(d["Max OP/s (log)"]),
    powerMW:  num(d["Power Capacity (MW)"]),
    h100eq:   num(d["H100 equivalents"]),
    cost:     num(d["Hardware Cost"]),
    lat:      num(d["latitude"]),
    lon:      num(d["longitude"]),
    firstOp:  d["First Operational Date"],
  })).filter(d => d.lat !== null && d.lon !== null);  // només amb GPS per al mapa
}

function cleanEnergy(raw) {
  const valCol = "Share of total electricity demand coming from data centers";
  return raw.map(d => ({
    entity:    d["Entity"],
    code:      d["Code"],
    year:      num(d["Year"]),
    share:     num(d[valCol]),
    estimated: (d["Source"] || "").toLowerCase().includes("est"),
  })).filter(d => d.share !== null);
}

function cleanInvestment(raw, valCol) {
  // El nom exacte de la columna de valor el confirmem amb el CSV real;
  // aquí detectem la columna numèrica que no sigui Year.
  const cols = Object.keys(raw[0] || {});
  const detected = valCol || cols.find(c =>
    !["Entity", "Code", "Year"].includes(c));
  return raw.map(d => ({
    entity: d["Entity"],
    code:   d["Code"],
    year:   num(d["Year"]),
    value:  num(d[detected]),
  })).filter(d => d.value !== null);
}

function cleanTrainingEnergy(raw) {
  return raw.map(d => ({
    model:   d["Model"],
    org:     d["Organization"],
    year:    +d["Year"],
    ghw:     +d["Training_GWh"],
    params:  +d["Params_B"],
    domain:  d["Domain"] || "Language",
  })).filter(d => d.ghw > 0 && d.year && d.params > 0);
}

/* --- Càrrega orquestrada ------------------------------------------------- */

async function loadAllData() {
  const [models, clusters, energy, investment, trainingEnergy] = await Promise.all([
    d3.csv(DATA_PATHS.models),
    d3.csv(DATA_PATHS.clusters),
    d3.csv(DATA_PATHS.energy),
    d3.csv(DATA_PATHS.investment),
    d3.csv(DATA_PATHS.trainingEnergy),
  ]);
  return {
    models:         cleanModels(models),
    clusters:       cleanClusters(clusters),
    energy:         cleanEnergy(energy),
    investment:     cleanInvestment(investment),
    trainingEnergy: cleanTrainingEnergy(trainingEnergy),
  };
}
