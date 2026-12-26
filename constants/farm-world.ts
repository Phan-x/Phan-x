/**
 * خريطة العالم المفتوح. كل المواضع بإحداثيات العالم (5016×2824)، مستقلة عن حجم الشاشة والتكبير.
 * لوحة المزرعة الأصلية (1672×941) تقع في وسط العالم عند (OX, OY).
 */
import { WORLD } from "@/components/farm-art";

export const OX = 1672, OY = 941;
export const WORLD_W = 5016, WORLD_H = 2824;
export const TILE_W = 836, TILE_H = 706;
export const WORLD_PREVIEW = require("../assets/farm/world/preview.jpg");
export const WORLD_TILES = [
  [require("../assets/farm/world/t_0_0.jpg"), require("../assets/farm/world/t_0_1.jpg"), require("../assets/farm/world/t_0_2.jpg"), require("../assets/farm/world/t_0_3.jpg"), require("../assets/farm/world/t_0_4.jpg"), require("../assets/farm/world/t_0_5.jpg")],
  [require("../assets/farm/world/t_1_0.jpg"), require("../assets/farm/world/t_1_1.jpg"), require("../assets/farm/world/t_1_2.jpg"), require("../assets/farm/world/t_1_3.jpg"), require("../assets/farm/world/t_1_4.jpg"), require("../assets/farm/world/t_1_5.jpg")],
  [require("../assets/farm/world/t_2_0.jpg"), require("../assets/farm/world/t_2_1.jpg"), require("../assets/farm/world/t_2_2.jpg"), require("../assets/farm/world/t_2_3.jpg"), require("../assets/farm/world/t_2_4.jpg"), require("../assets/farm/world/t_2_5.jpg")],
  [require("../assets/farm/world/t_3_0.jpg"), require("../assets/farm/world/t_3_1.jpg"), require("../assets/farm/world/t_3_2.jpg"), require("../assets/farm/world/t_3_3.jpg"), require("../assets/farm/world/t_3_4.jpg"), require("../assets/farm/world/t_3_5.jpg")],
];
/** نقطة بداية الكاميرا: المزرعة الأصلية. */
export const HOME = { x: OX + 836, y: OY + 500 };

const move = (p: number[]) => [p[0] + OX, p[1] + OY];
const old = WORLD.cats;
const pasture = WORLD.pasture.map(move);
const pigPen = WORLD.pen.map(move);
// الحظائر الجديدة (مرسومة في الخريطة)
const cowPen = [[866, 1604], [1368, 1409], [1733, 1615], [1231, 1810]];
const sheepPen = [[1004, 2155], [1487, 1968], [1835, 2164], [1352, 2351]];
const coopPen = [[1788, 2301], [2198, 2142], [2511, 2319], [2102, 2477]];
const keep = (key: string, area: number[][]) => ({ ...old[key], slots: old[key].slots.map(move), label: move(old[key].label), area });

export type WorldCat = { name: string; sprite: string; w: number; slots: number[][]; label: number[]; area: number[][] };
export const WORLD_CATS: Record<"chicken" | "sheep" | "goat" | "cow" | "pig" | "bee", WorldCat> = {
  chicken: { ...old.chicken, area: coopPen, slots: [[2060, 2310], [2170, 2360], [2180, 2265], [2285, 2320]], label: [2102, 2490] },
  sheep: { ...old.sheep, area: sheepPen, slots: [[1290, 2160], [1430, 2210], [1430, 2090], [1570, 2165]], label: [1352, 2368] },
  goat: keep("goat", pasture),
  cow: { ...old.cow, area: cowPen, slots: [[1170, 1610], [1330, 1665], [1270, 1540], [1460, 1630]], label: [1231, 1828] },
  pig: keep("pig", pigPen),
  bee: keep("bee", pasture),
};
