/**
 * خريطة المزرعة المفتوحة (5016×2824) مقسّمة إلى 24 قطعة: assets/farm/world/t_صف_عمود.jpg
 * المواضع بإحداثيات العالم = بكسل التصميم (1672×941) × 3.
 */
export const WORLD_W = 5016, WORLD_H = 2824;
export const TILE_W = 836, TILE_H = 706;
export const WORLD_PREVIEW = require("../assets/farm/world/preview.jpg");
export const WORLD_TILES = [
  [require("../assets/farm/world/t_0_0.jpg"), require("../assets/farm/world/t_0_1.jpg"), require("../assets/farm/world/t_0_2.jpg"), require("../assets/farm/world/t_0_3.jpg"), require("../assets/farm/world/t_0_4.jpg"), require("../assets/farm/world/t_0_5.jpg")],
  [require("../assets/farm/world/t_1_0.jpg"), require("../assets/farm/world/t_1_1.jpg"), require("../assets/farm/world/t_1_2.jpg"), require("../assets/farm/world/t_1_3.jpg"), require("../assets/farm/world/t_1_4.jpg"), require("../assets/farm/world/t_1_5.jpg")],
  [require("../assets/farm/world/t_2_0.jpg"), require("../assets/farm/world/t_2_1.jpg"), require("../assets/farm/world/t_2_2.jpg"), require("../assets/farm/world/t_2_3.jpg"), require("../assets/farm/world/t_2_4.jpg"), require("../assets/farm/world/t_2_5.jpg")],
  [require("../assets/farm/world/t_3_0.jpg"), require("../assets/farm/world/t_3_1.jpg"), require("../assets/farm/world/t_3_2.jpg"), require("../assets/farm/world/t_3_3.jpg"), require("../assets/farm/world/t_3_4.jpg"), require("../assets/farm/world/t_3_5.jpg")],
];
/** نقطة بداية الكاميرا: الأحواض في الوسط. */
export const HOME = { x: 2508, y: 1380 };

/** أحواض الزراعة الستة بترتيب plotIndex: [أعلى-يسار، أعلى-يمين، أسفل-يمين، أسفل-يسار] */
export const BEDS: ReadonlyArray<ReadonlyArray<readonly number[]>> = [[[1800, 828], [2030, 878], [1730, 1118], [1485, 1075]], [[2115, 872], [2340, 915], [2030, 1175], [1788, 1130]], [[2410, 910], [2588, 945], [2310, 1205], [2085, 1175]], [[2650, 945], [2818, 982], [2540, 1215], [2370, 1175]], [[2890, 982], [3132, 1032], [2835, 1315], [2580, 1265]], [[3200, 1030], [3440, 1075], [3150, 1377], [2898, 1325]]];

export type WorldCat = { name: string; sprite: string; w: number; slots: number[][]; label: number[]; area: number[][] };
export const WORLD_CATS: Record<"chicken" | "sheep" | "goat" | "cow" | "pig" | "bee", WorldCat> = {"chicken": {"name": "حظيرة الدجاج", "sprite": "chicken", "w": 105, "slots": [[3960, 1284], [4125, 1341], [4155, 1215], [4290, 1296]], "label": [4134, 1452], "area": [[3810, 1266], [3984, 1164], [4185, 1194], [4410, 1326], [4260, 1404], [4080, 1386]]}, "sheep": {"name": "حظيرة الأغنام", "sprite": "sheep", "w": 155, "slots": [[1050, 1995], [1245, 2055], [1230, 1890], [1440, 1980]], "label": [1215, 2208], "area": [[825, 1956], [1215, 1785], [1620, 1950], [1215, 2136]]}, "goat": {"name": "حظيرة الماعز", "sprite": "goat", "w": 135, "slots": [[3225, 1770], [3420, 1836], [3330, 1674], [3525, 1755]], "label": [3315, 1944], "area": [[3015, 1728], [3270, 1602], [3666, 1728], [3405, 1884]]}, "cow": {"name": "حظيرة الأبقار", "sprite": "cow", "w": 185, "slots": [[945, 1425], [1140, 1485], [1080, 1320], [1335, 1410]], "label": [1116, 1656], "area": [[735, 1365], [1101, 1260], [1530, 1398], [1125, 1560]]}, "pig": {"name": "حظيرة الخنازير", "sprite": "pig", "w": 165, "slots": [[2190, 2256], [2430, 2355], [2355, 2115], [2610, 2244]], "label": [2400, 2526], "area": [[1995, 2232], [2304, 2016], [2835, 2190], [2514, 2418]]}, "bee": {"name": "منطقة النحل", "sprite": "beehive", "w": 150, "slots": [[4155, 1875], [4155, 1875], [4155, 1875], [4155, 1875]], "label": [4155, 2106], "area": [[3786, 1866], [4155, 1680], [4515, 1875], [4155, 2076]]}};
