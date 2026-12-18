# Farm UI Stage 4 (prototype)

This stage adds Arabic farm navigation and client screens connected to the existing `farm` tRPC procedures:
- Farm home: reads `farm.state` and allows collecting pending production through `farm.collect`.
- Animal store: reads `farm.catalog`, confirms purchase, and calls `farm.buyAnimal`.
- Storage: displays collected production and production history.
- Bottom navigation: Farm, Store, Storage, Wallet, Profile; legacy trade/predict/messages tabs are hidden, not deleted.

Important:
- This is an illustrated 2.5D-style UI prototype using React Native layout and emoji artwork. It is NOT a real 3D scene, and it does not yet include animated 3D animal models or a 3D engine.
- Existing wallet and deposit/withdrawal screens were retained.
- Install dependencies and run `pnpm check`, `pnpm test`, and platform builds before deployment. This runtime did not have `node_modules`, so TypeScript/build tests could not be run.
- Apply the database migration from the preceding backend stage before using the farm endpoints.
