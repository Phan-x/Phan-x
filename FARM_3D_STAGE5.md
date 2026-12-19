# Farm 3D scene – Stage 5

## Included
- Replaced the flat farm illustration on the farm home screen with a Three.js scene rendered through Expo GL on Android/iOS.
- Procedural 3D farm island, farmhouse, red barn, chicken coop, crop rows, beehives, fenced pasture, pond, trees, windmill, chickens, cattle/sheep-like livestock and pigs.
- Small ambient movement on animal body meshes and gentle scene drift.
- Web uses a labelled fallback illustration; the native GL scene is intended for the Android/iOS app.
- Added `expo-gl`, `three` and `@types/three` dependencies.

## Setup
The package registry was unreachable in this environment, so dependencies could not be installed and the pnpm lockfile could not be regenerated. After extracting this project, run:

```bash
corepack pnpm install
corepack pnpm exec expo install expo-gl
corepack pnpm check
corepack pnpm android
```

Then test on a physical Android device. Expo GL / Three.js can behave differently in remote debugging and emulators. Do not deploy until the native build and scene have been verified.

## Scope and limitations
This is a genuine realtime Three.js 3D scene made from procedural low-poly primitives, not a pre-rendered picture. It is an initial visual scene: animals are stylized primitive models, and there are not yet imported rigged animal models, walk cycles, touch-to-enter barn interactions, camera orbit controls, or production-ready asset optimization.


## Visual pass – reference-inspired farm island

The outdoor island composition has been expanded toward the supplied colorful isometric farm reference:
- rounded coastal island with a sandy shoreline and turquoise water;
- larger gabled farmhouse, red timber barn and separate animal shelters;
- denser wheat and vegetable plots, a sunflower field, orchard trees and flower borders;
- a taller farm viewport on mobile to show more of the environment.

These are still procedural Three.js meshes. They improve the composition but are not a pixel-exact reproduction and do not replace professionally rigged animal/building assets. Validate the scene on a physical Android device after installing dependencies.
