# Photorealistic Lake Simulator

A free-roam boat game on a 5 × 5 km alpine lake, rendered with three.js (WebGPU, TSL shaders) and aiming
for the look of camera footage rather than a game.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
npm run check      # boat handling regression check (Node, no browser)
```

Use a browser with WebGPU (recent Chrome, Edge, Safari or Firefox). Without it the game falls back to WebGL2
(`?webgl` forces that). The first start generates the terrain in a worker (about 10 s) and caches it.

## Controls

| Key | Action |
|---|---|
| W / S, ↑ / ↓, gamepad triggers | throttle / reverse |
| A / D, ← / →, left stick | steer |
| C | camera: chase → helm (first person) → free |
| mouse drag, wheel | look around, zoom (chase) |
| L | lock the mouse (free camera: WASD to fly, Q / E down / up, Shift faster) |
| Tab | settings: time of day, time flow, weather, camera, exposure, render scale, quality, volume |
| H | hide the UI |
| M | mute |

## Quality and URL parameters

`?q=low|medium|high|ultra` (default `high`; also in the settings panel) sets the render-scale cap, shadow map,
forest density, reflection resolution and the post chain (low: FXAA instead of MSAA, motion blur and DoF).

Other parameters: `t=<hours>` start time, `w=clear|cloudy|overcast|fog|rain|windy`, `view=chase|helm|free`,
`ev=<stops>` exposure compensation, `exp=<n>` fixed exposure, `tm=agx|neutral` tone curve.
Debugging: `notrees`, `noprops`, `nowater`, `dbg` (terrain layer view), `wakedbg`, `dbgvel` (motion vectors),
and `shot=<frames>&sim=<s>&thr=<0..1>&steer=<-1..1>&cam=x,y,z,yaw,pitch` / `chase=dist,yaw,pitch` for headless
captures (frames go to an offscreen target read back with `window.__capture()`).

## What is simulated

- **Terrain**: ridged-noise ranges, bays, channels and islands from a seeded height function, droplet
  hydraulic erosion, CDLOD chunks streamed from a detail map (4 m) inside a far map (32 m). Height/slope/altitude
  layering of 1K PBR scans (rock, scree, forest floor, gravel, sand, mud, snow), biplanar rock with strata,
  fall-line gullies and couloirs, wet shoreline band, caustics, heightfield self-shadowing.
- **Water**: Gerstner wave spectrum driven by wind, planar reflection, depth-based refraction and absorption,
  Fresnel, sun glints, shoreline foam, rain ripples, and a GPU wave-equation simulation around the boat that
  produces its bow waves, Kelvin wake, hull ripples and foam.
- **Boat**: 6-DOF rigid body with strip-theory buoyancy on V sections, planing lift, trim, heave, banking,
  hull and lateral hydrodynamics, outboard thrust and prop ventilation, terrain contact. GPU spray particles
  (chine sheets, droplets, mist, rooster tail, slam bursts).
- **Vegetation**: procedural conifers and broadleaf trees placed by slope, altitude and clustering, wind sway,
  translucent shadowed leaves, baked impostors in the distance, Poly Haven rocks and reed beds on the shore.
- **Sky and weather**: physically based atmosphere with sun, moon and stars, volumetric-looking clouds and
  their shadows, height fog, six weather presets with eased transitions, rain streaks, lightning and thunder,
  sunrise to night.
- **Camera**: chase, helm and free cameras with inertia; MSAA, shutter motion blur, thin-lens depth of field,
  restrained glare, vignette, metered auto exposure with eye adaptation, ACES tone curve, sensor grain.
- **Audio** (Web Audio, synthesized): engine from rpm and load, hull hiss and slaps, wind, shore lapping, rain,
  leaves, birds by day, crickets at night, thunder delayed after the flash; engine and hull positioned in 3D.

## Performance notes

High preset in the default view: about 200 draw calls and 2–3 M triangles. Trees, impostors, rocks and reeds
are instanced, refilled each frame from precomputed matrices of 64 m cells that pass frustum (and mirrored
reflection-frustum) culling. Terrain detail is chosen per chunk by distance; terrain data is generated off the
main thread and cached. Spray, rain and the wake run on the GPU.

Not done: GPU occlusion culling (the forest relies on frustum and distance culling) and texture streaming
(textures are 1K arrays loaded at start). Frame rates were not measured on real GPUs: development captures ran
headless on a software WebGPU adapter.

Asset credits are in [CREDITS.md](CREDITS.md).
