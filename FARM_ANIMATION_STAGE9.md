# Farm Animation Stage 9

This stage builds on the stage 8 farm scene and adds lightweight procedural animal motion:

- Indoor chickens: independent head movement, wing flapping, and alternating leg motion.
- Indoor sheep, goats, cows, and pigs: gentle body movement, head motion, and leg movement; cows receive simple horn details.
- Bee area: hovering bees and animated wings.
- Outdoor livestock: subtle head and leg movement while retaining the existing farm layout and tap targets.

Implementation is local to `components/farm-3d-scene.tsx`. No wallet, authentication, database, API, or admin code was intentionally changed.

## Validation

The edited TSX file passed TypeScript `transpileModule` syntax diagnostics. A full project typecheck/build was not completed: dependencies are not installed, and the existing `app/(tabs)/store.tsx` in the stage 8 source has TypeScript parse errors unrelated to this stage. Android device testing remains required.
