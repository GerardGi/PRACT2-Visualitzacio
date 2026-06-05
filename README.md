# La bombolla de la IA · Visualització de dades

Visualització interactiva sobre el creixement computacional, el cost energètic i
la inversió global en intel·ligència artificial. Projecte de la Part II de la
pràctica final de **Visualització de Dades** (Màster universitari en Ciència de
Dades, UOC).

**Autor:** Gerard Ginés Pérez · **Data:** Juny 2026

## Demostració

La visualització és una aplicació web d'una sola pàgina construïda amb **D3.js**.
Organitza deu preguntes de recerca en tres eixos narratius:

1. **Creixement computacional** — el còmput d'entrenament al llarg del temps
   (escala log) i la seva relació amb els paràmetres.
2. **Energia i infraestructura** — mapa mundial dels clústers de GPU i evolució
   del consum elèctric dels centres de dades.
3. **Economia i bombolla** — cost d'entrenament, concentració del poder
   tecnològic i ràtio de models oberts vs. tancats.

Inclou **8 gràfics D3** (scatter, mapa, línies, barres, àrea apilada, dual-eix),
filtres globals interactius (any, domini, confiança, models frontera),
llegendes clicables, anotacions de moments clau (AlexNet→ChatGPT), i un
diccionari de variables que distingeix **fets** (mesures) de **dimensions**.

## Execució local

Cal un servidor web local (els navegadors bloquegen la càrrega de CSV via
`file://`). Per exemple:

```bash
# Python
python3 -m http.server 8000
# o Node
npx serve
```

I obrir `http://localhost:8000`.

## Publicació (GitHub Pages)

1. Puja tot el repositori a GitHub.
2. Settings → Pages → Branch: `main`, carpeta `/ (root)`.
3. La visualització quedarà disponible públicament sense registre.

## Dades

Els quatre fitxers CSV de la carpeta `data/` provenen de les fonts originals (no mostres):

| Fitxer | Registres | Font | Llicència |
|---|---|---|---|
| `all_ai_models.csv` | ~3.500+ models (1950-2026) | [Epoch AI — All AI Models](https://epoch.ai/data/ai-models) | CC-BY-4.0 |
| `gpu_clusters.csv` | 50 clústers reals | [Epoch AI — Data Centers](https://epoch.ai/data/data-centers) | CC-BY-4.0 |
| `data-centers-share-electricity-demand.csv` | 6 regions × 4 anys | [OWID / IEA](https://ourworldindata.org/artificial-intelligence) | CC-BY |
| `newly-funded-artificial-intelligence-companies.csv` | 4 entitats × 13 anys (2013-2025) | [OWID / Stanford HAI](https://ourworldindata.org/artificial-intelligence) | CC-BY |

> Per actualitzar els CSV: `python extractor.py` (models) i els scripts a la
> carpeta arrel del projecte (`build_clusters.py`, `download_investment.py`).

## Estructura

```
.
├── index.html              # Pàgina principal (HTML + CSS)
├── js/
│   ├── dictionary.js       # Diccionari de variables (fets/dimensions)
│   ├── data.js             # Càrrega i neteja de dades
│   ├── charts.js           # Funcions de renderització D3
│   └── main.js             # Orquestració, filtres, navegació
├── data/                   # Els quatre CSV
└── LICENSE                 # MIT
```

## Accessibilitat

- Paleta de colors Okabe-Ito (segura per a daltonisme).
- Navegació per teclat i etiquetes ARIA a tots els controls i gràfics.
- Alternatives textuals (`aria-label`) descriptives per a cada visualització.
- Respecta `prefers-reduced-motion`.

## Llicència

Codi sota llicència MIT (vegeu `LICENSE`). Les dades mantenen les seves
llicències originals (CC-BY-4.0 / CC-BY).
