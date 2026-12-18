# Farm Interaction Stage 6

## Added
- Barn selection from six quick-access buttons over the native 3D scene.
- Barn cards on the farm screen are now pressable and open a barn detail panel.
- Barn detail panel lists the user's animals in that barn, identifies ready production, and exposes the existing server-backed collect action.
- Shows the next production countdown based on each animal's server-returned `nextProductionAt`; the countdown is display-only and does not authorize collection.
- Collect success continues to invalidate farm state, wallet balances, and wallet transactions.

## Security boundary
All purchase/collection decisions and wallet mutations remain on the existing server procedures. The client-side countdown is informational only.

## Not yet included
- Touching a 3D barn mesh directly in the GL scene (the quick-access controls open the corresponding barn panel).
- Camera orbit/pinch controls, rigged animal models, detailed walk/feeding animations, and full-screen barn interiors.
- Native device build and runtime testing. `node_modules` was absent in this environment, so `pnpm check`, Android build, and on-device GL tests could not be run.
