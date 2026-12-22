# Farm game backend foundation

This change adds the server-side farm catalog, animal ownership, 24-hour production records, purchase debits, and collection credits to the existing USDT wallet. It does not replace authentication, deposits, withdrawals, or the existing wallet tables.

## Database migration

Before deploying the updated server, apply `drizzle/migrations/0002_farm_game.sql` to the same PostgreSQL database used by the app. The migration adds the farm tables, two transaction types, and seeds the 12 animal tiers. Do not run it against a different/new database.

## tRPC endpoints

- `farm.catalog`: active animal catalog.
- `farm.state`: the signed-in user's animals, due products, production history, and USDT wallet balance. Due products are materialized by the server using its clock.
- `farm.buyAnimal`: atomically debits USDT, records a `farm_purchase` transaction, and creates the animal with its first production due in 24 hours.
- `farm.collect`: atomically marks a pending product collected and advances that animal's next cycle by 24 hours. The product is stored in the warehouse only — **no coins are credited on collect**. Repeated collection is rejected.
- `farm.sell`: sells a quantity of one product type from the warehouse (collected and not yet sold). Deducts stock, credits farm coins (COIN), and records a `farm_earning` transaction.
- `admin.farmOverview`: admin-only catalog/animal/production overview.
- `admin.updateFarmAnimal`: admin-only price, daily rate, and active-state update.

Prices and production amounts are stored as PostgreSQL `numeric`; the daily product amount is calculated from decimal strings using integer arithmetic, not JavaScript floating-point multiplication. The catalog rate defaults to 3.5% (`0.035000`). Existing animals retain the purchase price and production rate captured when they were bought; catalog changes apply to new purchases.

## Important release condition

Coins are only credited when the player **sells** products from the warehouse (`farm.sell`), not when collecting from animals. This still creates an in-game COIN liability; verify reserves and compliance before enabling for public users. The code does not independently verify off-chain reserve funds.

On first boot after this change, any production that was already `collectedAt` (and thus previously paid under the old auto-credit flow) is backfilled with `soldAt = collectedAt` so it cannot be sold a second time.

## Scope not completed in this backend foundation

The 3D scene, animal models/animations, barn and warehouse screens, redesigned navigation, and admin UI for the new farm endpoints are not included yet. The uploaded images are visual references only; no 3D assets were present in the project archive. The existing trading UI is also not removed in this backend-only change.
