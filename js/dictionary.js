/* ============================================================================
   DICCIONARI DE VARIABLES — Model multidimensional (fets vs dimensions)
   ----------------------------------------------------------------------------
   Aquest mòdul respon directament al feedback del professor (Part I):
   "El diccionari de variables podria ser més explícit diferenciant fets i
   dimensions."

   Adoptem el vocabulari del modelatge dimensional (Kimball):
     · FET (measure):    allò que es MESURA. Numèric, agregable. L'objecte
                         d'anàlisi. Respon "quant?".
     · DIMENSIÓ:         allò que CONTEXTUALITZA el fet. Categòric/temporal.
                         Els eixos pels quals tallem i agrupem. Respon
                         "qui? on? quan? de quin tipus?".
   ========================================================================== */

const DATA_DICTIONARY = {
  // -------------------------------------------------------------------------
  // DATASET PRINCIPAL: Epoch AI — All AI Models (3.509 registres × 57 cols)
  // Granularitat (gra): un registre = un model d'IA publicat.
  // -------------------------------------------------------------------------
  models: {
    label: "Epoch AI — All AI Models",
    grain: "Un registre per model d'IA publicat (1950 → actualitat)",
    fields: [
      // --- FETS (mesures) -------------------------------------------------
      { col: "Training compute (FLOP)", role: "fet", type: "quantitatiu",
        unit: "FLOP", complete: "40%",
        desc: "Operacions de coma flotant emprades per entrenar el model. Mesura central del cost computacional. Rang de 10¹ a 5×10²⁶ → escala log obligatòria." },
      { col: "Parameters", role: "fet", type: "quantitatiu",
        unit: "nombre", complete: "65%",
        desc: "Nombre de paràmetres entrenables. Proxy de la mida del model." },
      { col: "Training compute cost (2023 USD)", role: "fet", type: "quantitatiu",
        unit: "USD 2023", complete: "6%",
        desc: "Cost estimat d'entrenament. Baixa completesa per opacitat corporativa (és, en si mateix, una troballa)." },
      { col: "Training power draw (W)", role: "fet", type: "quantitatiu",
        unit: "watts", complete: "22%",
        desc: "Potència elèctrica de pic durant l'entrenament. Pont cap a l'eix energètic." },
      { col: "Training dataset size (total)", role: "fet", type: "quantitatiu",
        unit: "datapoints", complete: "41%",
        desc: "Mida del conjunt d'entrenament en nombre de mostres." },
      { col: "Training time (hours)", role: "fet", type: "quantitatiu",
        unit: "hores", complete: "16%",
        desc: "Durada de l'entrenament en hores de rellotge." },
      { col: "Hardware quantity", role: "fet", type: "quantitatiu",
        unit: "nombre xips", complete: "24%",
        desc: "Nombre de GPU/TPU emprades en paral·lel." },

      // --- DIMENSIONS -----------------------------------------------------
      { col: "Publication date", role: "dimensió", type: "temporal",
        complete: "99%",
        desc: "DIMENSIÓ TEMPORAL. Eix de tota anàlisi de tendència. Permet jerarquia any→mes." },
      { col: "Organization", role: "dimensió", type: "categòrica nominal",
        complete: "97%",
        desc: "Entitat desenvolupadora. Requereix homogeneïtzació (Google/DeepMind/Google DeepMind)." },
      { col: "Country (of organization)", role: "dimensió", type: "categòrica nominal",
        complete: "97%",
        desc: "DIMENSIÓ GEOGRÀFICA. Multivalor en col·laboracions. Base de l'anàlisi de concentració de poder." },
      { col: "Domain", role: "dimensió", type: "categòrica nominal",
        complete: "97%",
        desc: "Domini d'aplicació (Language, Vision, Multimodal…). 20 valors possibles." },
      { col: "Organization categorization", role: "dimensió", type: "categòrica nominal",
        complete: "97%",
        desc: "Indústria / Acadèmia / Govern / col·lectiu. Clau per a la concentració de poder (substitueix la perspectiva de gènere forçada)." },
      { col: "Model accessibility", role: "dimensió", type: "categòrica nominal",
        complete: "75%",
        desc: "Tipus d'accés (Open weights, API, Unreleased…). 6 categories. Base de la ràtio obert/tancat." },
      { col: "Frontier model", role: "dimensió", type: "booleana",
        complete: "—",
        desc: "Indica si el model era frontera en publicar-se. Filtre narratiu clau." },
      { col: "Confidence", role: "dimensió", type: "categòrica ordinal",
        complete: "100%",
        desc: "DIMENSIÓ ORDINAL d'incertesa: Confident > Likely > Speculative > Unknown. Permet codificar la fiabilitat visualment (opacitat/traç)." },
    ]
  },

  // -------------------------------------------------------------------------
  // DATASET COMPLEMENTARI: Epoch AI — GPU Clusters (482 × 20)
  // Granularitat: un registre = un clúster de GPU.
  // -------------------------------------------------------------------------
  clusters: {
    label: "Epoch AI — GPU Clusters",
    grain: "Un registre per clúster de GPU (482 total; 459 amb coordenades GPS)",
    fields: [
      { col: "Max OP/s (log)", role: "fet", type: "quantitatiu", unit: "log₁₀ OP/s",
        desc: "Capacitat computacional pic (ja en log). Fet principal del clúster." },
      { col: "Power Capacity (MW)", role: "fet", type: "quantitatiu", unit: "MW",
        desc: "Potència elèctrica del clúster. Pont amb l'eix energètic." },
      { col: "H100 equivalents", role: "fet", type: "quantitatiu", unit: "nombre",
        desc: "Capacitat normalitzada en GPU H100 equivalents." },
      { col: "Hardware Cost", role: "fet", type: "quantitatiu", unit: "USD",
        desc: "Cost del maquinari del clúster." },
      { col: "Country", role: "dimensió", type: "categòrica nominal",
        desc: "DIMENSIÓ GEOGRÀFICA. 37 països; concentració Xina/EUA/Japó." },
      { col: "Owner", role: "dimensió", type: "categòrica nominal",
        desc: "Organització propietària." },
      { col: "Status", role: "dimensió", type: "categòrica nominal",
        desc: "Operatiu / Planificat / Desmantellat." },
      { col: "latitude / longitude", role: "dimensió", type: "geoespacial",
        desc: "DIMENSIÓ GEOESPACIAL (coords GPS, 88% complet). Per al mapa." },
      { col: "First Operational Date", role: "dimensió", type: "temporal",
        desc: "DIMENSIÓ TEMPORAL d'entrada en servei." },
    ]
  },

  // -------------------------------------------------------------------------
  // CONTEXTUALS OWID
  // -------------------------------------------------------------------------
  energy: {
    label: "OWID / IEA — Data Centers Electricity",
    grain: "Un registre per entitat (país/regió) × any",
    fields: [
      { col: "Share of total electricity demand coming from data centers",
        role: "fet", type: "quantitatiu", unit: "%",
        desc: "Percentatge de la demanda elèctrica total atribuïble a centres de dades." },
      { col: "Entity", role: "dimensió", type: "categòrica nominal",
        desc: "País o regió (IEA)." },
      { col: "Year", role: "dimensió", type: "temporal",
        desc: "DIMENSIÓ TEMPORAL (2015–2025; valors 2015–2019 i 2021–2022 estimats a partir IEA/LBNL 2025)." },
    ]
  },
  investment: {
    label: "OWID / Stanford HAI — AI Investment",
    grain: "Un registre per país × any",
    fields: [
      { col: "Newly funded AI companies",
        role: "fet", type: "quantitatiu", unit: "nombre empreses",
        desc: "Empreses d'IA finançades per primera vegada." },
      { col: "Entity", role: "dimensió", type: "categòrica nominal",
        desc: "País." },
      { col: "Year", role: "dimensió", type: "temporal",
        desc: "DIMENSIÓ TEMPORAL (2013–2024)." },
    ]
  }
};
