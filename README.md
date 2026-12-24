# GridPulse — Dhaka EV Network Operations Command Center

Operational analytics dashboard and 3D spatial digital twin for monitoring 40 EV charging stations (172 chargers) across 8 Dhaka hubs using `public/data/gridpulse-data.json`.

## Tech Stack

- **Framework**: Next.js 16 (App Router, React 19, TypeScript)
- **Styling**: Tailwind CSS v4 with Dark & Light theme CSS tokens
- **3D Mapping**: MapLibre GL JS (CARTO Dark Matter / Voyager basemaps + raster fallback) with a 2D high-DPI crystal prism canvas overlay
- **Icons**: Lucide React

## Local Setup

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Verification & Production Build

```bash
pnpm lint
pnpm build
pnpm start
```

## Key Operational Views

- **Executive KPI Strip**: Gross Revenue (BDT), Energy Delivered (kWh), Charging Sessions, and Network Availability with real Week-over-Week deltas.
- **Incident Triage Queue**: Ranked by Urgency Score (`0–100`) with Urgent/Warning/All filters and a live Technician Tickets dispatch log.
- **Dhaka 3D Digital Twin**: Interactive 3D station prisms mapped by real `lat`/`lng` coordinates with heat overlay, critical grid energy arcs, fullscreen toggle (`F` / `Esc`), and HUD inspection card.
- **Demand & Capacity Analytics**: 7×24 Day × Hour session heatmap, auto-scaled Week-over-Week performance spline, and ranked Capacity Utilization bars by Dhaka area.
- **Data Hygiene & Station Drill-Down**: URL-synced `?station=ST-XXX` detail drawer and an Anomaly Inspector modal to toggle anomaly exclusion live.
