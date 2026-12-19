/* أصول المزرعة: صور PNG شفافة مقصوصة من لوحة الأصول (assets/farm). */
import React from "react";
import { Image } from "react-native";

export type World = {
  W: number; H: number; aspect: Record<string, number>;
  scenery: { n: string; x: number; y: number; w: number }[];
  cats: Record<string, { name: string; sprite: string; w: number; slots: number[][]; label: number[] }>;
  pasture: number[][]; pen: number[][]; paths: string[]; dock: number[][]; trough: number[][];
};
/** مواضع عناصر عالم المزرعة (بإحداثيات 1672×941) ونسب أبعاد الصور. */
export const WORLD: World = {"W": 1672, "H": 941, "aspect": {"fence_white": 0.8232, "sheep": 1.0275, "silo": 1.6667, "wheat_field": 0.9895, "shed": 1.0, "milk": 1.8384, "btn_barn": 0.9914, "windmill": 1.435, "cheese": 1.0, "sunflowers": 1.5424, "gate": 0.9252, "gift": 1.0702, "gear": 1.0265, "well": 1.3261, "egg": 1.3125, "signpost": 1.5283, "lamp": 3.0377, "star": 0.9825, "honey": 1.0616, "tree_blossom": 1.1529, "pig": 0.8743, "sack": 1.0861, "btn_shop": 0.9048, "ham": 0.7654, "bread": 0.7006, "tree_apple": 1.1148, "chat": 0.9908, "mail": 0.955, "welcome": 0.6667, "goat": 1.2188, "crate": 1.0066, "barn": 0.9028, "btn_profile": 1.0381, "btn_up": 1.0, "chicken": 1.2839, "carrot_garden": 0.9172, "house": 0.8396, "btn_cart": 0.9008, "coin": 1.0177, "market": 1.1707, "tree_green": 1.1043, "cow": 0.9091, "beehive": 0.9212, "flower_bed": 0.9045, "cart": 0.8125, "rock": 0.848, "tree_pine": 1.2867}, "scenery": [{"n": "house", "x": 390, "y": 450, "w": 300}, {"n": "barn", "x": 700, "y": 245, "w": 200}, {"n": "windmill", "x": 955, "y": 240, "w": 140}, {"n": "sunflowers", "x": 1290, "y": 262, "w": 150}, {"n": "welcome", "x": 1165, "y": 350, "w": 115}, {"n": "market", "x": 1295, "y": 430, "w": 165}, {"n": "wheat_field", "x": 845, "y": 480, "w": 270}, {"n": "carrot_garden", "x": 1055, "y": 575, "w": 270}, {"n": "shed", "x": 935, "y": 668, "w": 140}, {"n": "flower_bed", "x": 1232, "y": 650, "w": 120}, {"n": "flower_bed", "x": 268, "y": 478, "w": 90}, {"n": "flower_bed", "x": 318, "y": 748, "w": 100}, {"n": "flower_bed", "x": 1335, "y": 700, "w": 90}, {"n": "tree_apple", "x": 225, "y": 268, "w": 105}, {"n": "tree_apple", "x": 520, "y": 248, "w": 105}, {"n": "tree_apple", "x": 335, "y": 138, "w": 95}, {"n": "tree_apple", "x": 680, "y": 908, "w": 150}, {"n": "tree_pine", "x": 185, "y": 445, "w": 110}, {"n": "tree_pine", "x": 105, "y": 678, "w": 150}, {"n": "tree_pine", "x": 222, "y": 745, "w": 125}, {"n": "tree_pine", "x": 450, "y": 828, "w": 115}, {"n": "tree_pine", "x": 1325, "y": 498, "w": 130}, {"n": "tree_pine", "x": 1395, "y": 575, "w": 90}, {"n": "tree_pine", "x": 1095, "y": 268, "w": 80}, {"n": "tree_pine", "x": 1170, "y": 165, "w": 85}, {"n": "tree_green", "x": 632, "y": 472, "w": 110}, {"n": "tree_green", "x": 1078, "y": 780, "w": 125}, {"n": "tree_green", "x": 120, "y": 510, "w": 100}, {"n": "tree_blossom", "x": 560, "y": 905, "w": 90}, {"n": "well", "x": 990, "y": 805, "w": 70}], "cats": {"chicken": {"name": "حظيرة الدجاج", "sprite": "chicken", "w": 64, "slots": [[300, 574], [356, 563], [284, 544], [332, 550]], "label": [215, 596]}, "sheep": {"name": "حظيرة الأغنام", "sprite": "sheep", "w": 100, "slots": [[484, 574], [432, 602], [540, 550], [500, 522]], "label": [470, 452]}, "goat": {"name": "حظيرة الماعز", "sprite": "goat", "w": 78, "slots": [[420, 652], [526, 664], [374, 616], [470, 622]], "label": [330, 690]}, "cow": {"name": "حظيرة الأبقار", "sprite": "cow", "w": 122, "slots": [[642, 614], [722, 578], [602, 562], [692, 542]], "label": [790, 524]}, "pig": {"name": "حظيرة الخنازير", "sprite": "pig", "w": 108, "slots": [[786, 754], [852, 727], [746, 722], [802, 702]], "label": [800, 806]}, "bee": {"name": "منطقة النحل", "sprite": "beehive", "w": 92, "slots": [[1215, 640], [1215, 640], [1215, 640], [1215, 640]], "label": [1215, 656]}}, "pasture": [[185, 555], [555, 410], [860, 545], [520, 742]], "pen": [[595, 748], [800, 622], [1038, 692], [790, 832]], "paths": ["M140,500 L560,468", "M880,566 L1185,692", "M600,880 L760,930"], "dock": [[1400, 322], [1560, 252], [1604, 278], [1444, 352]], "trough": [[440, 690], [500, 672], [545, 694], [486, 716]]};

const SPRITES = {
  house: require("../assets/farm/house.png"), barn: require("../assets/farm/barn.png"), windmill: require("../assets/farm/windmill.png"),
  shed: require("../assets/farm/shed.png"), market: require("../assets/farm/market.png"), silo: require("../assets/farm/silo.png"),
  chicken: require("../assets/farm/chicken.png"), sheep: require("../assets/farm/sheep.png"), goat: require("../assets/farm/goat.png"),
  cow: require("../assets/farm/cow.png"), pig: require("../assets/farm/pig.png"), beehive: require("../assets/farm/beehive.png"),
  egg: require("../assets/farm/egg.png"), milk: require("../assets/farm/milk.png"), honey: require("../assets/farm/honey.png"),
  ham: require("../assets/farm/ham.png"), cheese: require("../assets/farm/cheese.png"), bread: require("../assets/farm/bread.png"),
  sack: require("../assets/farm/sack.png"), crate: require("../assets/farm/crate.png"),
  tree_apple: require("../assets/farm/tree_apple.png"), tree_green: require("../assets/farm/tree_green.png"),
  tree_pine: require("../assets/farm/tree_pine.png"), tree_blossom: require("../assets/farm/tree_blossom.png"),
  sunflowers: require("../assets/farm/sunflowers.png"), wheat_field: require("../assets/farm/wheat_field.png"),
  carrot_garden: require("../assets/farm/carrot_garden.png"), flower_bed: require("../assets/farm/flower_bed.png"),
  welcome: require("../assets/farm/welcome.png"), fence_white: require("../assets/farm/fence_white.png"), gate: require("../assets/farm/gate.png"),
  cart: require("../assets/farm/cart.png"), well: require("../assets/farm/well.png"), signpost: require("../assets/farm/signpost.png"),
  lamp: require("../assets/farm/lamp.png"), rock: require("../assets/farm/rock.png"),
  coin: require("../assets/farm/coin.png"), star: require("../assets/farm/star.png"), gift: require("../assets/farm/gift.png"),
  gear: require("../assets/farm/gear.png"), mail: require("../assets/farm/mail.png"), chat: require("../assets/farm/chat.png"),
  btn_barn: require("../assets/farm/btn_barn.png"), btn_cart: require("../assets/farm/btn_cart.png"), btn_shop: require("../assets/farm/btn_shop.png"),
  btn_up: require("../assets/farm/btn_up.png"), btn_profile: require("../assets/farm/btn_profile.png"),
} as const;
export type SpriteName = keyof typeof SPRITES;

type P = { size?: number };
/** الصورة تُعرض داخل مربع size × size مع الحفاظ على النسبة. */
export function Sprite({ name, size = 64 }: { name: SpriteName; size?: number }) {
  return <Image source={SPRITES[name]} style={{ width: size, height: size }} resizeMode="contain" />;
}
const make = (name: SpriteName, d: number) => ({ size = d }: P) => <Sprite name={name} size={size} />;

/* المشهد */
export const House = make("house", 110);
export const Barn = make("barn", 100);
export const Windmill = make("windmill", 100);
export const Shed = make("shed", 90);
export const Market = make("market", 90);
export const Silo = make("silo", 90);
export const Tree = make("tree_apple", 80);
export const GreenTree = make("tree_green", 80);
export const PineTree = make("tree_pine", 80);
export const BlossomTree = make("tree_blossom", 80);
export const Sunflowers = make("sunflowers", 60);
export const Wheat = make("wheat_field", 100);
export const CarrotGarden = make("carrot_garden", 90);
export const Flower = make("flower_bed", 70);
export const Sign = make("signpost", 60);
export const Welcome = make("welcome", 130);
export const Fence = make("fence_white", 80);
export const Gate = make("gate", 70);
export const HayCart = make("cart", 80);
export const Well = make("well", 70);
export const Lamp = make("lamp", 60);
export const Rock = make("rock", 50);

/* الواجهة */
export const CoinIcon = make("coin", 26);
export const StarIcon = make("star", 26);
export const GiftIcon = make("gift", 36);
export const GearIcon = make("gear", 36);
export const MailIcon = make("mail", 36);
export const ChatIcon = make("chat", 36);
export const BarnIcon = make("btn_barn", 54); // زر جاهز بخلفية
export const ShopIcon = make("btn_shop", 54); // زر جاهز بخلفية
export const CartButton = make("btn_cart", 54); // زر جاهز بخلفية
export const ArrowIcon = make("btn_up", 40);
export const AvatarFlower = make("btn_profile", 46);
export const BasketIcon = make("crate", 38);

/* سجلات الأنواع */
const ANIMAL_SPRITE: Record<string, SpriteName> = { chicken: "chicken", sheep: "sheep", goat: "goat", cow: "cow", pig: "pig", bee: "beehive" };
const PRODUCT_SPRITE: Record<string, SpriteName> = { egg: "egg", sheep_milk: "milk", goat_milk: "milk", cow_milk: "milk", honey: "honey", pig_product: "ham" };
export function AnimalArt({ type, size = 56 }: { type: string; size?: number }) { return <Sprite name={ANIMAL_SPRITE[type] ?? "chicken"} size={size} />; }
export function ProductArt({ type, size = 28 }: { type: string; size?: number }) { return <Sprite name={PRODUCT_SPRITE[type] ?? "egg"} size={size} />; }

/** عنصر داخل عالم المزرعة: (x,y) نقطة منتصف القاعدة، w العرض، وكل القيم بإحداثيات العالم × scale. */
export function WorldSprite({ name, x, y, w, scale, opacity = 1, z }: { name: SpriteName; x: number; y: number; w: number; scale: number; opacity?: number; z?: number }) {
  const ratio = (WORLD.aspect as Record<string, number>)[name] ?? 1;
  return <Image source={SPRITES[name]} resizeMode="contain" style={{ position: "absolute", left: (x - w / 2) * scale, top: (y - w * ratio) * scale, width: w * scale, height: w * ratio * scale, opacity, zIndex: z ?? Math.round(y) }} />;
}

/** مصدر صورة الحيوان (للمكوّنات التي تقسّم الصورة لتحريك الأرجل). */
export function animalSource(type: string) { return SPRITES[ANIMAL_SPRITE[type] ?? "chicken"]; }
