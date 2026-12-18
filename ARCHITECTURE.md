# Veys Paragliding Simulator — Architecture

## Tech Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Three.js (`0.187.0`).
- **Backend (`server.ts`)**: Express server hosting Vite middleware in dev (port `3000`) and static `dist/` in production, plus `/api/gemini-graphics` (optional Gemini graphics preset endpoint).
- **Audio & Radio**: Procedural Web Audio wind/variometer synthesizer (`src/sim/audio.ts`) paired with pre-recorded Persian instructor VHF WAV clips in `public/audio/radio/` managed by `src/sim/RadioCommsManager.ts`.

## Core Simulation Modules (`src/sim/`)
- **`constants.ts`**: Site anchor coordinates (`TAKEOFF_POS`, `SHRINE_POS`, `LZ_POS`, `VILLAGE_POS`), weather presets (`WEATHER_PRESETS`), wing palettes (`WING_PALETTES`), and scalable graphics quality presets (`GRAPHICS_QUALITY_PRESETS`, `resolveGraphicsProfile`).
- **`terrain.ts`**: Deterministic analytic multi-ridge heightfield (`getTerrainHeight`, `getTerrainNormalTuple`) modeling Bisheh-Kouh takeoff (~1675m AMSL), the Veys Nazr Shrine terrace, Bireymond plain, and the Kermanshah–Ravansar road corridor.
- **`physics.ts`**: Dual-substep flight dynamics (`stepFlightPhysics`), ground inflation & slope-run takeoff, polar sink/glide response, thermal column lift & drift (`getWindAt`), turbulence/asymmetric collapse recovery, stall detection, and landing classification (`computeLandingOutcome`).
- **`paragliderModel.ts`**: 100% procedural 42-cell Shark-Nose canopy (`topGeo`, `botGeo`, and recessed 3D leading-edge cell intake cavities & internal vertical airfoil rib baffles), backlit ripstop translucency GLSL shader (`uSunDir` + `uTranslucency`), instanced 4-level Dyneema line cascades, articulated pilot with full-face helmet/visor/GoPro, 3-phalanx gloved hands, harness webbing/Cobra buckle, pod cocoon, and live GPS flight deck (`LiveGpsDisplay`).
- **`worldBuilder.ts`**: Sky dome with Rayleigh/Mie scattering & animated wispy cirrus shader, concentric high-resolution Zagros terrain shader, sculpted crags/cliffs/oaks, terraced launch deck, Seljuk Veys Nazr Shrine + mosque complex, expedition 4x4 SUVs, animated windsocks, highway traffic, hawks, and AI gliders.
- **`ParagliderEngine.ts`**: Orchestrates the Three.js `WebGLRenderer`, optional `EffectComposer` (`UnrealBloomPass` + `OutputPass`), dynamic outdoor sky-horizon `PMREMGenerator` environment lighting, live `MENU` takeoff showcase framing, 4 gameplay cameras (`Chase`, `First-Person`, `Wingtip GoPro`, `Equipment Close-Up`), fixed-budget HUD updates, and full GPU disposal.

## UI Layer (`src/components/`)
- **`SetupModal.tsx`**: Live 3D backdrop title experience with an RTL right-docked aviation control rail (`#081525` / `#10263D` / `#FF9100`), collapsible keybinds, graphics quality selector, and mobile bottom sheet layout.
- **`FlightHud.tsx`**: RTL aviation telemetry cluster (acoustic variometer, MSL/AGL, airspeed/groundspeed, brakes/speed-bar, minimap, VHF radio banner) with `[H]` HUD visibility cycling (`full | minimal | hidden`).
- **`PauseModal.tsx`**, **`ResultModal.tsx`**, **`ThermalGuideModal.tsx`**: Pause controls with live quality adjustment, Flight Report summary, and Persian thermal-flying guide.
