# Known Limitations & Scope Notes

1. **Procedural Terrain & Assets (No Real DEM/Photogrammetry)**:
   - Bisheh-Kouh, Veys Nazr Shrine, and Bireymond Plain are modeled via deterministic procedural height functions (`src/sim/terrain.ts`) and procedural Three.js geometry/canvas textures rather than real SRTM DEM satellite tiles, external `.glb` meshes, or HDRI photos.
2. **Arcade/Simplified Aerodynamics**:
   - The flight physics model (`src/sim/physics.ts`) is an approachable 6-DoF-inspired approximation (polar sink curve, thermal columns, slope lift, stall threshold, and scripted turbulence collapses) suitable for browser gameplay—it is **not** a certified aerodynamic CFD model or real-world flight training tool.
3. **Typography Fallback**:
   - CSS specifies `'IRANSansX', 'Vazirmatn', system-ui, sans-serif`. Because `IRANSansX` is commercial/non-Google-hosted, it renders via local system installation if present and cleanly falls back to `Vazirmatn` loaded in `index.html` without introducing network 404 errors.
4. **Software WebGL / Headless Rendering**:
   - Under software rasterizers (`SwiftShader` / `llvmpipe`), `resolveGraphicsProfile` in `auto` mode disables shadows and post-processing bloom (`EffectComposer`) to keep interactive responsiveness and prevent GPU stalls.
5. **Single-Player Only**:
   - Other paragliders and highway traffic in the valley are local ambient actors (`AI`); there is no multiplayer networking or real-time live weather feed.
