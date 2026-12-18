# Farm interaction and camera controls – Stage 7

## Changes
- Added real Three.js raycasting hit volumes for the chicken coop, sheep/goat/cow pasture zones, bee area and pig pen.
- Tapping a target in the 3D viewport selects the matching barn and opens the existing barn detail panel.
- Dragging the 3D viewport orbits the camera around the farm.
- Added zoom-in and zoom-out controls with distance limits.
- Kept the existing server-backed collect action and wallet invalidation flow unchanged.

## Important limitations
- This stage uses procedural low-poly geometry, not imported rigged animal assets.
- Barn selection uses invisible 3D hit volumes positioned over the visible areas; fine alignment and touch behavior need testing on a physical Android device.
- The current web fallback remains a static illustration.
- No production APK, TypeScript check, or device test was possible here because dependencies are not installed in this working copy.

## Verification
- ZIP archive integrity checked.
- Reviewed the changed component and screen integration statically.
- Run `pnpm install`, `pnpm check`, then `pnpm android` on a development machine before deployment.
