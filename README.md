# Stop Impôts NE (`stop-impots-ne.ch`)

Independent, open-source civic web application estimating direct income and wealth taxes across all **24 municipalities of the Canton of Neuchâtel** in 5 seconds, comparing them against all **26 Swiss cantons** as well as neighboring municipalities in the Jura Arc and Three-Lakes region, and breaking down how cantonal tax revenue is allocated across public services.

- **Live Website**: [https://stop-impots-ne.ch](https://stop-impots-ne.ch)
- **Methodology & Official Sources**: [https://stop-impots-ne.ch/methodologie](https://stop-impots-ne.ch/methodologie)

---

## Key Features

- **Instant 2026 Tax Calculator**: Select any of the 24 post-Laténa merger (`01.01.2025`) Neuchâtel municipalities, household status (*Single*, *Married*, *Family with 2 children*), gross annual income, Pillar 3a deduction (up to `7,258 CHF` in 2026), and net wealth (`50,000 CHF` Neuchâtel tax-free threshold).
- **Full Swiss Comparison (`📊 Comparer` & `🗺️ Carte suisse`)**: National ranking across all **26 Swiss cantons** (official cantonal capitals) plus proximity comparisons against 5 nearby cross-cantonal municipalities within 25 minutes (*Murten/Morat, La Neuveville, Concise, Biel/Bienne, Yverdon-les-Bains*), with an optional toggle to include **average net rent (FSO/OFS)** and **mandatory health insurance premiums (`LAMal 2026`, FOPH/OFSP)**.
- **Tax Freedom Calendar & 13th-Month Salary (`📅 Calendrier`)**: Personalized calculation of your *Tax Freedom Day* and the share of a standard Swiss 13th-month salary absorbed by direct taxes.
- **20-Year Compound Opportunity Cost (`📈 Patrimoine 20 ans`)**: Long-term projection of the annual tax differential saved or invested (`0%` cash, `5%` Pillar 3a / balanced portfolio, `10%` historical S&P 500).
- **Tax Reform Simulator (`📉 Simuler une baisse`)**: Household savings and national cantonal rank impact under simulated cuts (`-10%`, `-12%`, `-15%`, `-20%`) to cantonal and municipal tax burden.
- **Taxpayer Receipt (`🧾 Mon ticket de caisse`)**: Exact integer franc-by-franc allocation (Hare-Niemeyer largest remainder method) across the cantonal share (`124%`), municipal share (`63%`–`79%`), and direct federal tax (`IFD`), mapped to the **MCH2 functional classification of the 2025 State Accounts** of the Republic and Canton of Neuchâtel.
- **Privacy-First Story / WhatsApp Export**: Client-side `9:16` visual share card generator with **salary masking enabled by default** (translating the annual tax gap into everyday Swiss equivalents without exposing any CHF income figure).

---

## Official Public Data Sources

All static datasets in [`src/data/`](./src/data) are derived exclusively from official Swiss public publications:

1. **Swiss Federal Tax Administration (FTA / ESTV / AFC)** — *Swiss Tax Calculator 2026* & Direct Federal Tax schedules (`Art. 36 LIFD`, `SR 642.119.2`): [swisstaxcalculator.estv.admin.ch](https://swisstaxcalculator.estv.admin.ch)
2. **Republic and Canton of Neuchâtel (DFFI / SFIN)** — Statutory `LCdir` base schedule (`Art. 40bquater`), 2026 municipal tax coefficients across all 24 municipalities, and **2025 State Accounts** (`MCH2` harmonized accounting model): [ne.ch — State Accounts](https://www.ne.ch/autorites/DFFI/SFIN/gestion-financiere/Pages/comptes.aspx)
3. **Federal Statistical Office (FSO / OFS)** — Structural survey of average monthly net rents by canton: [bfs.admin.ch](https://www.bfs.admin.ch)
4. **Federal Office of Public Health (FOPH / OFSP)** — 2026 cantonal average mandatory health insurance premiums (`LAMal`): [bag.admin.ch](https://www.bag.admin.ch)

---

## Privacy & Swiss Data Protection Compliance (`nLPD` / `FADP`)

Engineered with *Privacy by Design* in accordance with the Swiss Federal Act on Data Protection (`nLPD` / `FADP`):

- **100% Client-Side Execution**: All tax calculations and PNG image exports run locally in your browser. Zero income or personal figures are ever transmitted to a server.
- **Zero Cookies, Zero Trackers, Zero Persistent Storage**: No third-party analytics, no `localStorage` or `sessionStorage`, and zero external network requests (all `.woff2` fonts and SVG maps are self-hosted).
- **Hardened Static Delivery**: Strict security headers (`Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`) served by Azure Static Web Apps through `staticwebapp.config.json`. The optional Docker image runs non-root Nginx (`port 8080`) with access logging disabled (`access_log off`).

---

## Tech Stack & Project Structure

- **Framework**: [Astro 5](https://astro.build/) (100% static generation across all 26 HTML routes) + [React 19](https://react.dev/) interactive islands
- **Styling & Typography**: [Tailwind CSS v4](https://tailwindcss.com/) + self-hosted `@fontsource` fonts (*Space Grotesk*, *Inter*, *JetBrains Mono*)
- **Verification**: Node.js (`>= 22`), statutory calibration scripts, and an opaque-box End-to-End test suite

```text
├── docker/nginx.conf          # Non-root Nginx config (strict CSP, zero IP access logs)
├── public/                    # Favicon, OpenGraph image, robots.txt & Static Web Apps headers config
├── scripts/                   # 2026 ESTV/AFC statutory tax calibration & audit scripts
├── src/
│   ├── components/            # React 19 UI components (calculator, Swiss SVG map, tabs)
│   ├── data/                  # Auditable 2025/2026 static JSON datasets
│   ├── layouts/               # Global Astro layout, header/footer & OpenGraph metadata
│   ├── lib/                   # Pure TypeScript engines (tax, insights, MCH2 receipt)
│   └── pages/                 # Static routes (/, /methodologie, /commune/[slug])
└── tests/e2e/                 # Full End-to-End test suite (Tiers 1 to 4)
```

---

## Local Development & Verification

### Prerequisites
- **Node.js 22+** and `npm`

### Install & Start Dev Server
```bash
npm ci
npm run dev
```
The local development server runs at `http://localhost:4321`.

### Typecheck, Calibrate, Build & Run E2E Tests
```bash
npm run check

node scripts/calibrate-taxes.mjs
node scripts/verify-10-profiles.mjs

npm run build

node tests/e2e/run-e2e.mjs --tier=all
```

### Build & Run with Docker
```bash
docker build -t stop-impots-ne:local .
docker run --rm -p 8080:8080 stop-impots-ne:local
```
Then open `http://localhost:8080` (health probe available at `http://localhost:8080/healthz`).

---

## Deployment

Every push to `main` runs the GitHub Actions pipeline: typecheck, static build, calibration scripts and the full E2E suite. Once everything passes, the pipeline:

- publishes the static `dist/` to **Azure Static Web Apps** (always on, no cold start) using a short-lived deployment token fetched through GitHub OIDC, so no long-lived secret is stored;
- builds and pushes the Docker image to **GHCR** (`ghcr.io/<owner>/<repo>`) for local or self-hosted use.

---

## Disclaimer

Independent civic and informational tool, **not affiliated with the Republic and Canton of Neuchâtel or any municipal or federal authority**. Displayed figures are estimates based on 2026 statutory schedules and standard flat-rate deductions; they do not constitute an official tax assessment or personalized tax advice.
