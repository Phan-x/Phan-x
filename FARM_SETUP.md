# Farm game backend foundation

This change adds the server-side farm catalog, animal ownership, 24-hour production records, purchase debits, and collection credits to the existing USDT wallet. It does not replace authentication, deposits, withdrawals, or the existing wallet tables.

## Database migration

Before deploying the updated server, apply `drizzle/migrations/0002_farm_game.sql` to the same PostgreSQL database used by the app. The migration adds the farm tables, two transaction types, and seeds the 12 animal tiers. Do not run it against a different/new database.

## tRPC endpoints

- `farm.catalog`: active animal catalog.
- `farm.state`: the signed-in user's animals, due products, production history, and USDT wallet balance. Due products are materialized by the server using its clock.
- `farm.buyAnimal`: atomically debits USDT, records a `farm_purchase` transaction, and creates the animal with its first production due in 24 hours.
- `farm.collect`: atomically marks a pending product collected, credits USDT, advances that animal's next cycle by 24 hours, and records a `farm_earning` transaction. Repeated collection is rejected.
- `admin.farmOverview`: admin-only catalog/animal/production overview.
- `admin.updateFarmAnimal`: admin-only price, daily rate, and active-state update.

Prices and production amounts are stored as PostgreSQL `numeric`; the daily product amount is calculated from decimal strings using integer arithmetic, not JavaScript floating-point multiplication. The catalog rate defaults to 3.5% (`0.035000`). Existing animals retain the purchase price and production rate captured when they were bought; catalog changes apply to new purchases.

## Important release condition

`farm.collect` credits the existing USDT wallet directly, as requested. This creates a real USDT-denominated liability and must not be enabled for public users until the operator has verified a sufficient, segregated reward reserve and the applicable legal/compliance requirements. The code does not independently verify off-chain reserve funds.

## Scope not completed in this backend foundation

The 3D scene, animal models/animations, barn and warehouse screens, redesigned navigation, and admin UI for the new farm endpoints are not included yet. The uploaded images are visual references only; no 3D assets were present in the project archive. The existing trading UI is also not removed in this backend-only change.
