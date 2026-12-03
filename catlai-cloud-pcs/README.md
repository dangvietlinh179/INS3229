# Cat Lai Cloud PCS & Truck Appointment System (INS3229 — Group 12)

Multi-tenant **Cloud Port Community System (Cloud PCS)** & **Truck Appointment System (TAS)** prototype for **Tan Cang – Cat Lai Terminal (Saigon Newport Corporation)**, built for the INS3229 Final Project at **International School – Vietnam National University, Hanoi (VNU-IS)**.

- **Live Web App:** https://catlai-cloud-pcs.linhct-dss.workers.dev
- **Quick User Guide (Vietnamese Word):** [Huong_Dan_Su_Dung_CatLai_Cloud_PCS.docx](./Huong_Dan_Su_Dung_CatLai_Cloud_PCS.docx)
- **Group 12:** Trần Hà Anh (`23070526`) · Lưu Bảo Châu (`23070252`) · Tống Thị Thanh Tuyền (`23070002`)
- **Lecturer:** Dr. Giap Van Tien

---

## Core Modules & Screens

| Tab | Screen | Key Capabilities |
| --- | --- | --- |
| `01` | **Overview (`Tổng quan`)** | 5-KPI impact summary, 6-stage As-Is vs. To-Be flow, 5-layer hybrid cloud architecture, 5×5 information-flow matrix, downloadable Excel & `.drawio` diagrams |
| `02` | **PCS Portal (`Cổng PCS`)** | Multi-tenant RBAC views (Shipping Line, Forwarder, Customs, Trucker, Terminal), ISO 6346 check-digit gatekeeper, UN/EDIFACT (`COPRAR`/`BAPLIE`) → JSON translator, VASSCM status & payment callbacks |
| `03` | **TAS & Gate (`Đặt lịch & Cổng`)** | 16 hourly slots (`06:00–22:00`, `153 trucks/h` quota), Eq. (6) nearest-slot suggestions, 3-condition QR lock, free slot cancellation & T−4h soft-hold release, Gate C QR+OCR scanner with Offline 4h Edge Cache & Cloudflare R2 signed `e-EIR` download |
| `04` | **Simulation (`Mô phỏng KPI`)** | Interactive 4-scenario comparison (`S0–S3`) with live 5-KPI spotlight, What-If lab (`N`, `L` lanes, `s`, TAS toggle) running live **200-day browser DES**, hourly queue/arrival charts, sensitivity & verification tables |
| `05` | **Cost–Benefit (`Chi phí – Lợi ích`)** | 10-year financial CBA simulator (`VND`/`USD`), NPV/BCR/payback charts, Table 30 (PCS vs. Bilateral EDI/Email), 8 technology trends (2027–2031) |
| `06` | **Roadmap & Q&A (`Lộ trình & Hỏi đáp`)** | 36-month rollout plan, interactive 5×5 risk register (`R1–R10`), Vietnam Laws 91 & 116/2025 governance, live Viva Q&A calculator & flashcards, AI Transparence (Table 37) & 50 APA references |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, `qrcode.react` (bilingual `EN | VI`)
- **Edge Backend:** Cloudflare Workers + Hono REST API
- **Cloudflare Platform Services:**
  - **D1 (`catlai-pcs-db`):** Multi-tenant SQL storage (`tenants`, `containers`, `webhook_events`, `eir_records`)
  - **Durable Objects (`SlotCoordinatorDO`):** Strongly consistent SQLite slot quota ledger + T−4h Alarms
  - **Queues (`catlai-pcs-events`):** Asynchronous event bus & webhook delivery
  - **R2 (`catlai-edocs-bucket`):** Immutable SHA-256 signed JSON `e-EIR` archive (`GET /api/eir/:eirNo`)
- **Simulation & Analytics:** Python SimPy / DES scripts (`catlai-cloud-pcs/scripts/`) + browser-side DES engine (`src/shared/queueModel.ts`)

---

## Run Locally & Deploy

> Requires **Node.js ≥ 20**

```bash
cd catlai-cloud-pcs
npm install

# Run unit, math, worker API, and client UI tests
npm test

# Local full-stack development (run in 2 terminals)
npm run dev:worker   # Terminal 1: Cloudflare Worker + local D1/DO/R2 on port 8787
npm run dev          # Terminal 2: Vite frontend on http://localhost:5173

# Build & deploy to Cloudflare Workers
npm run deploy
```

---

## Repository Structure

```text
INS3229/
├── Huong_Dan_Su_Dung_CatLai_Cloud_PCS.docx   # Concise Vietnamese Word user manual
├── mid_term_report_group12.pdf               # Mid-term report
├── INS3229_final_project_topics_by_group_edited.pdf
└── catlai-cloud-pcs/
    ├── migrations/0001_init_pcs_schema.sql   # D1 multi-tenant schema
    ├── public/                               # Final Excel workbook, CSV, SimPy JSON, draw.io diagrams
    ├── scripts/                              # Python DES & SimPy models
    ├── src/
    │   ├── client/                           # React SPA (Layout, UiPrimitives, 6 pages)
    │   ├── shared/                           # ISO 6346 validator, queue/DES & CBA math
    │   └── worker/                           # Hono API, SlotCoordinatorDO, EDIFACT parser
    └── wrangler.jsonc                        # Cloudflare Workers bindings
```
