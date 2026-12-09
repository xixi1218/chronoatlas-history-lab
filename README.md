# ChronoAtlas (史纬) · Multi-Civilization History Lab & xAI Grok Resonance Studio

> **30-Second Summary:** A zero-CDN comparative history workbench covering **217 curriculum-aligned historical events** across 8 civilizations and 5 high-school textbook volumes, featuring synchronized multi-track timelines, an offline vector world map, an Ebbinghaus 6-stage spaced-repetition error notebook, and an **xAI Grok (`api.x.ai/v1`) Historical Resonance & Exam-to-JSON Studio**.

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-b91c1c?style=for-the-badge)](https://xixi1218.github.io/chronoatlas-history-lab/)
[![xAI Grok API](https://img.shields.io/badge/xAI_Grok-api.x.ai%2Fv1-4f46e5?style=for-the-badge)](./js/views/nlm-hub-view.js)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](./LICENSE)

> **中文简介：** 史纬 ChronoAtlas 是一款零外部 CDN 依赖的高考历史时空对比与备考工作台，覆盖统编五册教材 **217 个核心与冷门黑马节点**、8 大文明分区、多轨共时/跨期自由对比轴、离线世界历史地图、艾宾浩斯 6 阶遗忘曲线错题本，以及直连 **xAI Grok API** 的「跨文明共振分析 + 真题一键转时间轴节点」AI 工坊。

---

## Visual Preview

| Synchronized Multi-Track Timeline (`中国` vs `西欧`) | xAI Grok Resonance & Event Parser (`api.x.ai/v1`) |
| :---: | :---: |
| ![ChronoAtlas Timeline](./docs/screenshot-timeline.png) | ![ChronoAtlas Grok Studio](./docs/screenshot-grok.png) |

---

## Who Uses It & What Problem It Solves

- **Target Users:** High-school history students preparing for comparative essay and multiple-choice questions (Gaokao), history teachers building synchronized world-vs-China lesson timelines, and self-learners drilling spaced-repetition mistake logs offline.
- **Concrete Problem:** History exams constantly test *chronological cross-civilization traps* (e.g., matching 1689 *Bill of Rights* with the *Treaty of Nerchinsk*, or 1861 *Zongli Yamen* / *Russian Emancipation* / *US Civil War*). Linear chapter-by-chapter textbooks scatter these synchronous events across 5 separate volumes, and generic chatbots frequently hallucinate dates or mix university-level trivia into high-school answers.
- **Grounded Solution:** ChronoAtlas pairs a curated 217-node dataset with a client-side resonance detector (`detectResonances` in [`js/data/db.js`](./js/data/db.js)) and grounds **xAI Grok** directly on those verified nodes.

---

## How It Uses xAI Grok (Live Code & Grok for Builders Plan)

### 1. Live Grok API Integration ([`js/views/nlm-hub-view.js`](./js/views/nlm-hub-view.js) & [`js/data/db.js`](./js/data/db.js))
- **First-Class Provider Preset (`js/data/db.js`):** Added `xai` (`https://api.x.ai/v1`, `grok-4`, `grok-3-mini`, `grok-3`) alongside DeepSeek/Gemini/local fallback, with automatic static-host fallback when deployed on GitHub Pages (no Python relay required).
- **Mode 1 — Grounded Cross-Civilization Resonance Analyzer (`nlm-hub-view.js`):** Filters verified nodes from `HistoryDB` by year window and selected regions, sends the grounded context to `https://api.x.ai/v1/chat/completions`, and generates a 4-dimension comparison (Politics / Economy / Thought & Tech / Diplomacy) plus exam distractor traps.
- **Mode 2 — Exam / Textbook Passage → Timeline JSON (`nlm-hub-view.js`):** Extracts a schema-validated `ChronoAtlas` node (handling negative BCE years, `region`, `tier`, `textbook`, `coords`) and imports it directly into the live timeline via `HistoryDB.addCustomEvents`.

### 2. Concrete Problems We Plan to Solve with Grok API & Grok Build
- **Problem A — Chronological & Textbook-Scope Hallucinations across 217+ Nodes:** Adding new provincial mock exams or elective chapters risks duplicate IDs, out-of-range BCE/CE era tags, or anachronistic distractors.
  - *Plan:* Use **Grok Build** to expand [`scripts/validate_timeline.py`](./scripts/validate_timeline.py) into a full schema + era-range + coordinate CI test suite, and use **Grok API (`grok-4`)** to audit newly parsed exam questions against the 5-volume canonical event bank before importing.
- **Problem B — Automated Cognitive Diagnosis & Variant Quiz Generation:** Connect the Ebbinghaus 6-stage SRS error log (`buildCognitiveProfile` in `db.js`) to **Grok API** to generate targeted variant questions that specifically attack a student's recurring error tags (`时空错位` / `概念混淆`).

---

## Architecture

```mermaid
flowchart TD
    DATA["Curated 5-Volume Dataset<br/>217 Events (China / World / Elective)"] --> DB["HistoryDB Engine (db.js)<br/>Resonance Detector + 6-Stage SRS"]
    DB --> VIEWS["Interactive Views<br/>Multi-Track Axis / Compare / Map / Quiz / Errorbook"]
    DB -->|"Filtered Ground-Truth Nodes"| GROK_UI["AI Studio (nlm-hub-view.js)<br/>Resonance Analyzer & Passage Parser"]
    GROK_UI -->|"POST api.x.ai/v1/chat/completions"| GROK["xAI Grok (grok-4 / grok-3-mini)"]
    GROK -->|"Validated Event JSON"| DB
    DATA --> BUILD["Standalone Bundler<br/>(build_nlm_and_standalone.py)"]
```

| Component | Key Files | Responsibility |
| :--- | :--- | :--- |
| **Core Engine & AI Transport** | [`js/data/db.js`](./js/data/db.js) | 217-node index, resonance detector, Ebbinghaus SRS, `xai` provider & static fallback |
| **xAI Grok & NLM Studio** | [`js/views/nlm-hub-view.js`](./js/views/nlm-hub-view.js) | Grounded resonance synthesis, passage-to-JSON parser, Markdown export |
| **Curriculum Datasets** | [`js/data/events-china.js`](./js/data/events-china.js), [`events-world.js`](./js/data/events-world.js), [`events-elective-darkhorse.js`](./js/data/events-elective-darkhorse.js), [`exam-bank.js`](./js/data/exam-bank.js) | 5 textbook volumes, 8 civilization tracks, high-frequency & dark-horse exam items |
| **Interactive Views** | [`js/views/axis-view.js`](./js/views/axis-view.js), [`compare-view.js`](./js/views/compare-view.js), [`map-view.js`](./js/views/map-view.js), [`quiz-view.js`](./js/views/quiz-view.js), [`review-hub-view.js`](./js/views/review-hub-view.js) | Vertical/horizontal split timelines, hide-for-recall mode, offline map, SRS drills |
| **Validation & Bundling** | [`scripts/validate_timeline.py`](./scripts/validate_timeline.py), [`scripts/build_nlm_and_standalone.py`](./scripts/build_nlm_and_standalone.py) | Validates all 217 IDs/assets and compiles single-file offline HTML |

---

## Quick Start

1. **Try Live Demo:** Open **[https://xixi1218.github.io/chronoatlas-history-lab/](https://xixi1218.github.io/chronoatlas-history-lab/)** (no install needed).
2. **Run Locally:**
   ```powershell
   python -m http.server 8770 --bind 127.0.0.1
   ```
   Open `http://127.0.0.1:8770/` in your browser.
3. **Test xAI Grok Integration:**
   - Click **`🤖 AI 工坊 (Grok & NLM)`** in the left navigation rail.
   - Enter your `xai-...` API key (stored in `sessionStorage` only), pick a year range (e.g. `1500`–`1800`) and 2+ regions, and click **`⚡ Analyze Resonance with Grok`** — or paste any historical passage into Mode 2 and click **`⚡ Parse Event JSON`**.
4. **Run Automated Dataset Validation:**
   ```powershell
   python scripts/validate_timeline.py
   ```
