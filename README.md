# BCS Archive — Interactive BCS Preliminary Question Bank (10th–51st BCS)

A fast, 100% static/offline-ready interactive study & exam simulator web app for **all 6,149 BCS Preliminary questions (10th–51st BCS, 49 exams)** with detailed explanations, **805 Math & Mental Ability Shortcut Techniques + Formulas**, KaTeX equation rendering, 603 local diagrams, multi-facet syllabus/topic/serial filters, and a Timed Exam Simulator (`−0.5` BPSC negative marking).

## Quick Start (Local Development)

```powershell
cd bcs-question-bank-web
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Production Build & Free Static Deployment

```powershell
npm run build
```

Deploy the generated `dist/` folder directly to **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages** (`vite.config.ts` uses `base: './'`).

## Data & Enrichment Scripts

- `scripts/enrich_questions_gemini.py` — Checkpointed Gemini batch enricher (SQLite WAL cache) that generates Step-by-Step + Shortcut Technique + Formula for all 805 Math & Mental Ability questions and fills all missing/thin explanations.
- `scripts/build_web_dataset.py` — Merges `predictions/enriched_questions.jsonl`, `data/exams_index.json`, `predictions/52nd_bcs_topic_forecast.json`, `data/images/`, and `scripts/enrichment_cache.sqlite` into `public/data/meta.json`, `public/data/questions.json`, and `public/images/`.

```powershell
python scripts/build_web_dataset.py --verify
```
