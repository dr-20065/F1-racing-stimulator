<<<<<<< HEAD
# ApexLab — Racing Engineering Simulator

ApexLab is an interactive, beginner-friendly browser-based racing engineering simulator featuring the fictional **Valkyrie Motorsport VX-26** open-wheel chassis and **Valmont International Circuit** (4.35 km). Users step into the role of a race engineer to explore aerodynamics, vehicle setup, live telemetry, and race strategy using one unified simulation model.

> **Educational Simulation Notice:** All telemetry, aerodynamic coefficients, lap times, and tire models in ApexLab are simulated for educational visualization and do not represent real Formula 1 telemetry or real team/car designs.

---

## Tech Stack

- **React 18 + TypeScript + Vite** — Fast client-side static web application
- **Three.js / React Three Fiber / Drei** — Real-time procedural 3D chassis, circuit environment, and CFD-style wind tunnel visuals
- **Recharts** — Live 10 Hz speed, pedal trace, tire temperature, and lap-by-lap strategy gap charts
- **Tailwind CSS & Lucide Icons** — Dark motorsport engineering dashboard UI

---

## Installation & Local Development

### Prerequisites

- **Node.js** 18+ (tested on Node v24)
- **npm** 9+

### Run Locally

```bash
npm install
npm run dev
```

Open the local Vite URL (default `http://localhost:5173`) in your browser.

### Production Build & Preview

```bash
npm run build
npm run preview
```

The compiled static site outputs to `dist/`.

---

## Architecture

```text
src/
├── types/
│   └── simulation.ts               # Shared TypeScript interfaces for setup, telemetry, aero & strategy
├── sim/
│   ├── track.ts                    # 4.35 km Valmont GP closed Catmull-Rom spline & curvature solver
│   ├── physicsModel.ts             # Single unified physics engine (aero, tires, fuel, brakes, strategy)
│   └── carParts.ts                 # Plain-English educational descriptions for 7 clickable car parts
├── components/
│   ├── three/
│   │   └── RaceCar3D.tsx           # Procedural 3D VX-26 race car with articulated wings, steering & brake glow
│   ├── panels/
│   │   ├── SetupPanel.tsx          # Persistent left setup sliders, compound selector & baseline delta
│   │   ├── TelemetryPanel.tsx      # Persistent right telemetry readout (speed, RPM, gears, temps, sectors)
│   │   └── TelemetryGraphs.tsx     # Persistent bottom 10 Hz Recharts live traces
│   ├── views/
│   │   ├── GarageView.tsx          # Rotatable 3D inspection bay with 7 clickable components
│   │   ├── CircuitView.tsx         # Real-time AI-driven lap loop (1x/2x/4x, 4 cameras, rain, minimap)
│   │   ├── WindTunnelView.tsx      # Streamline/smoke airflow particles colored by speed + force arrows
│   │   └── StrategyView.tsx        # 3-plan strategy builder, weather timeline, gap chart & optimizer
│   └── GuidedDemoOverlay.tsx       # Automated 6-chapter interactive walkthrough
└── App.tsx                         # Master layout, single 60 FPS rAF physics loop & 10 Hz chart sync
```

### Simulation & Performance Design

- **Single Physics Loop Outside React State:** `RacePhysicsEngine` in `src/sim/physicsModel.ts` updates inside one `requestAnimationFrame` loop via `useRef`, sub-stepping cleanly for `1x`, `2x`, and `4x` speeds without triggering per-frame React re-renders.
- **10 Hz Chart Sync & Bounded History:** Telemetry snapshots and Recharts arrays sync every 100 ms (`10 Hz`) with a rolling 120-point history cap (`12 seconds`) to maintain smooth 60 FPS rendering.
- **Unified Physics Rules:**
  1. **Wings & Corner vs. Straight Trade-off:** Higher front/rear wing angles increase downforce ($C_L$) and aerodynamic drag ($C_D$).
  2. **Speed-Squared Aero Law:** Downforce and drag both scale proportionally to $v^2$ across Circuit, Setup Predictor, and Wind Tunnel.
  3. **Compound Grip vs. Wear:** Softer compounds generate higher dry grip and degrade faster.
  4. **Thermal Window:** Tires lose grip below or above their compound-specific operating temperature window.
  5. **Fuel Mass Penalty:** Higher fuel weight reduces acceleration and dilutes aerodynamic downforce per kilogram.
  6. **Front Brake Lockup:** Excess forward brake balance triggers front wheel lockups, increasing stopping distance and front tire temperatures/wear.
  7. **Rain & Wet Compounds:** Track wetness sharply reduces slick tire grip while favoring treaded Intermediate and Full Wet compounds.

---

## Static Site Deployment

Because ApexLab is 100% client-side with `base: './'` configured in `vite.config.ts`, the `dist/` folder produced by `npm run build` can be deployed directly to any static host:

- **Vercel / Netlify / Cloudflare Pages:** Connect the repository with build command `npm run build` and output directory `dist`.
- **GitHub Pages / Static Web Server:** Upload the contents of `dist/` directly to your bucket, CDN, or `gh-pages` branch.
=======
# F1-racing-stimulator
>>>>>>> 44d4207f9d4214b9e7421053e42816ddbccbf44a
