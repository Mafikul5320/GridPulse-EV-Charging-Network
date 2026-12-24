# GridPulse Engineering Notes

## 1. Layout & Operational Questions

The dashboard uses a viewport-fitted 12-column operations layout (`UtilityRail`, `CommandHeader`, `ExecutiveKpiStrip`, and a three-column workbench) so dispatchers and business operators get answers without scrolling on desktop:

- **Network health & urgent dispatch**: Top status pills (`15/40 Healthy`, `16 Critical`, `9 Warning`), the KPI availability tile (`76.7%` across `172` chargers with `47` open faults), the left `Incident Triage Queue` ranked by `0–100` Urgency Score, and the `Technician Tickets` breakdown (`12` open, `19` active, `61` closed of `92` total) surface which hubs need field crews first alongside the central Dhaka 3D map.
- **Business performance**: The top KPI strip shows cleaned 30-day totals (`৳19.56M` revenue, `637.4 MWh` energy, `16,531` sessions) with real Week-over-Week deltas (`last 7 days vs prior 7 days`), paired with an auto-scaled `Rev / kWh / Sess` spline chart in the right column.
- **Peak hours vs underused capacity**: The bottom-center `7×24` heatmap highlights exact hourly demand (peaking `Fri 18:00–19:00` with `272` sessions), while `Capacity Utilization by Area` contrasts top hubs (`Bashundhara` `10.6%`, `Mohakhali` `10.4%`) against quieter zones (`Motijheel` `8.2%`, `Mirpur` `7.2%`) around the `~8.9%` area mean. Clicking any station opens a URL-synced `?station=ST-XXX` drawer without resetting active date or area filters.

## 2. Key Design Decisions & Trade-offs

- **MapLibre GL JS + 2D prism overlay instead of pure procedural canvas**: A custom vector/canvas city grid looked synthetic and hid real Dhaka road corridors and lakes (`Hatirjheel`, `Gulshan Lake`). Pairing CARTO Dark Matter / Voyager styles (plus automatic raster tile fallback) with a high-DPI 2D prism canvas gives real geography at 60fps. The trade-off is bundling `maplibre-gl` and its static worker file in `public/workers/`.
- **Keeping raw source coordinates intact**: Several synthetic `Banani` (`23.7805–23.7881°N`) and `Mohakhali` (`ST-015` at `23.7694°N`) pins sit slightly south/west of their nominal neighborhoods. I rendered the exact `lat`/`lng` values rather than manually shifting points so telemetry and coordinates stay consistent.
- **Subtle `3px` severity bars over heavy red cards**: With `16` stations critical at once, painting every card solid red blurs priority. Using `3px` colored left accents keeps scanability high while reserving ruby highlights for the active selection.

## 3. Data Anomalies Found & Handling

Running `cleanGridPulseSessions` in `lib/data-cleaner.ts` flags **31 anomalous sessions** out of `16,562` raw rows (`16,531` clean):

- **Duplicate Session IDs (`12`)**: Repeated webhook/gateway payloads adding `347.3 kWh` and `৳11,062.51` to raw totals.
- **Missing Revenue (`9`)**: Rows with `revenue_bdt: null` despite logging `272.2 kWh` delivered.
- **Zero Duration / Impossible Power (`4`)**: Sessions ending at start time (`0m` duration) while logging `15.5–44.28 kWh` (`119.5 kWh`, `৳3,786.90`), triggering both zero-duration and over-capacity power checks.
- **Negative Energy / Revenue Mismatch (`6`)**: Negative meter readings (`-21.14` to `-75.00 kWh`; `-218.6 kWh` net) paired with `৳6,714.48` positive billed revenue.

Anomalies are **excluded by default** (`excludeAnomalies = true`) across all KPIs, charts, and heatmaps, with an interactive **Anomaly Inspector** modal to audit grouped rules and toggle inclusion live.

## 4. Use of AI Tools

AI coding tools assisted with Next.js TypeScript scaffolding, CSS dark/light token authoring, and debugging MapLibre canvas rendering and React 19 lint rules. Dataset inspection, anomaly rules (`data-cleaner.ts`), urgency/utilization formulas (`analytics.ts`), and all build/type verification were reviewed manually against `public/data/gridpulse-data.json`.
