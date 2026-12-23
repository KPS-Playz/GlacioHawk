# GlacioHawk — AI-Powered UAV-Based GLOF Early Warning & 3D Terrain Mapping System

> **Research & Prototype Status:** GlacioHawk is currently a **research and engineering prototype**, **not** a certified life-safety warning system. It can be used now for **research, retrospective analysis, and operator/villager workflow testing** (`REAL DATA ONLY` by default, with `UNKNOWN` shown wherever physical gauges or processed satellite masks are absent). Transitioning to **automated operational warning** requires completing full `Glacial_Lake_Bench` training and connecting physical lake/river/moraine hardware sensors.

---

## 1. System Architecture

![GlacioHawk 4-Tier Architecture](docs/images/architecture.svg)

| Tier | Layer | Data & Tools | Role in Alert Logic |
|---|---|---|---|
| **Tier 1** | **Satellite & Weather Screening** | Sentinel-1 SAR / Sentinel-2 / Copernicus DEM U-Net, Glacial Lake Observatory (`Zenodo 17802333`), Element84 STAC, Open-Meteo & GloFAS | Raises **`WATCH`** on weather or lake-area anomaly; schedules a UAV survey |
| **Tier 2** | **UAV Verification & 3D Mapping** | 750 mm Carbon X-Quad (`4,354.8 g AUW`, TWR `3.09:1` SL / `1.96:1` @ `4,500 m`), Livox Mid-360 3D LiDAR (`25–35 m AGL`), Benewake TF03-100, RFD868x (`IN865`) | Inspects moraine freeboard/cracks/seepage; Admin confirms **`WARNING`** |
| **Tier 3** | **Ground Sensors & State Machine** | Lake water level, downstream river gauge, moraine tilt/vibration (`src/pipeline/alert_state_machine.py`) | Fires **`EVACUATE`** automatically on threshold breach; latches siren until Admin reset; sensor/link loss → **`UNKNOWN`** |
| **Tier 4** | **Village Nodes & Command Center** | ESP32-S3 + Ebyte E32-868T30D LoRa (`IN865`) + 120 dB Siren (Wokwi), React 19 + FastAPI Command Center + **1 Hz Python Data-Science Engine** | Dispatches village sirens & evacuation routes; computes live EWMA, Z-score, PDD melt, and basin risk |

---

## 2. Training Datasets & Live Data Sources

- **Glacial-Lake-Bench & Glacial-Lake-Challenge (Satellite U-Net Training/Evaluation):** [Zenodo Record 17917359](https://zenodo.org/records/17917359) (`Glacial-Lake-Challenge.zip` 2.59 GB used for Step 1 v6; full `Glacial_Lake_Bench.zip` 44.27 GB staged via Kaggle CPU).
- **Glacial Lake Observatory (GLO v1.02, 2017–2024 S1 Nepal Lake Baselines):** [Zenodo DOI 10.5281/zenodo.17802333](https://doi.org/10.5281/zenodo.17802333) (`data/glo_nepal_lakes.gpkg` — real areas & annual trends for `Thame_Tarn`, `Tsho_Rolpa`, `Imja_Tsho`).
- **Live Nepal Weather & River Discharge:** [Open-Meteo Weather & GloFAS Flood API](https://open-meteo.com/) (real current temperature, 48h rain/temp forecast, and Dudh Koshi GloFAS discharge).
- **Live Satellite Pass Metadata:** [Element84 Earth-Search STAC v1](https://earth-search.aws.element84.com/v1) (`sentinel-2-l2a` cloud cover & `sentinel-1-grd` pass timestamps).
- **3D Terrain Elevation Grid:** Open-Meteo Copernicus DEM (`30 m` grid around `27.858N, 86.588E`).

---

## 3. Selective Stitch UI Design Previews

| Primary Operator Overview | UAV & 3D Terrain HUD | Off-Grid Villager Portal |
|---|---|---|
| ![Overview UI](docs/images/stitch_overview.png) | ![Drone UI](docs/images/stitch_drone.png) | ![Villager UI](docs/images/stitch_villager.png) |

---

## 4. Drone Circuit Diagram (`Proposed, Untested`)

> **Schematic Note:** `GlacioHawk schematic | proposed, untested | 23-12-2026` — 12S 16 Ah propulsion (`4× U8 Lite` + `60 A ESC`), `Pixhawk 6C` flight controller, `M10 GPS`, `SiK radio`, `Rangefinder`, `Jetson Orin NX`, `A8 Mini camera`, `MK15 air unit`, Ethernet switch, and thermal heaters.

![GlacioHawk Drone Circuit Diagram](docs/images/drone_circuit_diagram.png)

### Gazebo & RViz Survey Simulation (`south_lhonak.world`)
Highlight clip (`12×` speed, `90s–270s` lawnmower survey path + `/hawk/camera/image` feed). Full compressed recording: [gazebo_simulation.mp4](docs/gazebo_simulation.mp4) (`3.9 MB`).

![GlacioHawk Gazebo Simulation](docs/images/gazebo_simulation.gif)

---

## 5. Honest Benchmark & Test Report

### 5.1 Step 1 Satellite Lake Segmentation (`REAL` Data — `Glacial-Lake-Challenge.zip`)
Fixed MGRS-tile split: **Train = 595 patches (35 tiles)**, **Val = 94 patches (7 tiles)**, **Test = 416 patches (10 unseen held-out tiles)**. Post-processing parameters were chosen on **Validation only** before running the test set once.

| Configuration | Val IoU | Test IoU (Unseen) | Test Precision | Test Recall | Test F1 |
|---|---|---|---|---|---|
| Baseline (`thr=0.50`) | `0.8284` | `0.4910` | `0.5852` | `0.7530` | `0.6586` |
| Val-Selected (`thr=0.55`, `slope_cap=0.55`, `min_px=100`) | `0.8304` | **`0.4934`** | **`0.5958`** | `0.7416` | **`0.6608`** |

- **Honest Review:** Unseen-tile generalization (`0.4934` IoU) is much lower than validation (`0.8304` IoU) because training used only `35` MGRS tiles (`595` patches). Therefore, the satellite model is **for screening (`WATCH`) and research only** — never standalone automated evacuation. *(Previously audited synthetic/clamped scores from `early_warning.py` and `breach_predictor.py` were removed.)*

### 5.2 2024 Thame Retrospective Replay (`RETROSPECTIVE`)
- **Coordinates:** `27.858N, 86.588E` (Thame Tarn / Dudh Koshi basin).
- **Result:** A post-event rule raised `WATCH` on 15 August 2024 (`98.4 mm`, `10.1 °C`) and raised no `WATCH` in 6 tested early-August windows from other years. Illustrative only, **not validated**; no `EVACUATE` alert was possible without ground sensors.

### 5.3 Downstream Arrival Estimates (`SIMULATION`)
- Physics wave-speed estimate along `Thame_Tarn → Thame_Village → Namche_Confluence → Jorsalle → Phakding → Lukla_Valley` (low/medium/high flow scenarios).

### 5.4 Real-Time 1 Hz Python Data Science (`backend/realtime_ds.py`)
- Streams `1 Hz` updates over `/ws/telemetry` (`GET /api/v1/analytics/live`): `RingBuffer` + `EWMAFilter` + rolling Z-score anomaly detection on GloFAS discharge, `48h` Positive Degree-Day (`PDD`) melt index, 7-day rain ratio, and `PriorityQueue` basin risk ranking.
- Protected by `TTLCache` (`Open-Meteo` 30s, `STAC` 300s, `DEM/GLO` 3600s) and `RouteRateLimiter` (`429` on burst abuse).

---

## 6. Repository Structure & Quick Start

```text
my-glof-pipeline/
├── backend/                  # FastAPI server, 1 Hz DS engine, GLO loader, TTL cache & rate limiter
├── frontend/                 # React 19 + Vite + TypeScript + Tailwind Command Center
├── docs/images/              # Architecture SVG & selective Stitch UI screenshots
├── src/pipeline/             # Alert state machine, change detection, past-event replay
├── src/models/               # Experimental LightGBM & RiverGNN prototypes
├── notebooks/                # Kaggle Step 1 segmentation & GLB dataset stager notebooks
├── wokwi/                    # ESP32-S3 village siren & sensor-fault simulation
├── data/                     # Glacial Lake Observatory GeoPackage (glo_nepal_lakes.gpkg)
└── tests/                    # Pytest suite (backend, alert logic, automation, DS primitives)
```

### Run Locally
```bash
# 1. Backend (http://127.0.0.1:8000)
pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (http://localhost:5173)
cd frontend && npm install && npm run dev -- --port 5173

# 3. Automated Tests
python -m pytest tests/test_backend.py tests/test_glaciohawk_logic.py tests/test_automation.py tests/test_ds_and_v1.py -v
cd frontend && npm test && npm run build
```
