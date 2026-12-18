# Farm stage 10 – ambient activity

Changes in `components/farm-3d-scene.tsx`:
- Added slow drifting motion for small butterflies in the outdoor flower area.
- Added subtle floating dust motes in the indoor barn scenes.
- Added a shared drift-animation list used by both outdoor and indoor render loops.
- Kept the existing farm layout, barn selection, camera controls, and backend untouched.

Validation:
- ZIP integrity checked after packaging.
- Changed TSX file transpiled with the globally available TypeScript compiler without syntax diagnostics.
- Full project typecheck, Expo build, and Android-device test were not run.
