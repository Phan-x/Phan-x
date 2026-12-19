/* أصول المزرعة: صور PNG شفافة مقصوصة من لوحة الأصول (assets/farm). */
import React from "react";
import { Image } from "react-native";
import WORLD from "@/constants/farm-world.json";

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
