import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { WalkingAnimal } from "@/components/walking-animal";
import { AnimalArt, CoinIcon, ProductArt, WORLD } from "@/components/farm-art";
import { PenScreen } from "@/components/pen-screen";

type Cat = "chicken" | "sheep" | "goat" | "cow" | "pig" | "bee";
const CATS = WORLD.cats as unknown as Record<Cat, { name: string; sprite: string; w: number; slots: number[][]; label: number[] }>;
const CAT_KEYS = Object.keys(CATS) as Cat[];
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const WW = WORLD.W, WH = WORLD.H;
const pts = (a: number[][]) => a.map((p) => p.join(",")).join(" ");

/* خلفية المشهد: لوحة المزرعة الأفقية (1672×941) بلا واجهة ولا حيوانات */
const BG = require("../../assets/farm/world_land.jpg");

/* أزرار الواجهة المقصوصة من التصميم: [x0, y0, x1, y1] بإحداثيات الصورة 1672×941، مع هامش قص 3px */
const UI = {
  avatar: { src: require("../../assets/farm/ui/avatar.png"), b: [31, 16, 151, 126], side: "L" },
  trophy: { src: require("../../assets/farm/ui/trophy.png"), b: [1353, 22, 1433, 99], side: "R" },
  mail: { src: require("../../assets/farm/ui/mail.png"), b: [1457, 22, 1537, 99], side: "R" },
  gear: { src: require("../../assets/farm/ui/gear.png"), b: [1561, 22, 1641, 99], side: "R" },
  tasks: { src: require("../../assets/farm/ui/tasks.png"), b: [30, 158, 140, 236], side: "L" },
  tasksLabel: { src: require("../../assets/farm/ui/tasks_label.png"), b: [24, 236, 190, 291], side: "L" },
  giftProg: { src: require("../../assets/farm/ui/gift_prog.png"), b: [30, 318, 140, 398], side: "L" },
  sideGift: { src: require("../../assets/farm/ui/side_gift.png"), b: [1559, 399, 1654, 488], side: "R" },
  sideFriends: { src: require("../../assets/farm/ui/side_friends.png"), b: [1559, 502, 1654, 591], side: "R" },
  sideDeal: { src: require("../../assets/farm/ui/side_deal.png"), b: [1559, 604, 1654, 693], side: "R" },
  barn: { src: require("../../assets/farm/ui/b_barn.png"), b: [1059, 807, 1191, 924], side: "R" },
  storage: { src: require("../../assets/farm/ui/b_storage.png"), b: [1214, 807, 1346, 924], side: "R" },
  wallet: { src: require("../../assets/farm/ui/b_wallet.png"), b: [1369, 807, 1501, 924], side: "R" },
  basket: { src: require("../../assets/farm/ui/b_basket.png"), b: [1522, 807, 1654, 924], side: "R" },
  shop: { src: require("../../assets/farm/ui/shop.png"), b: [32, 772, 197, 923], side: "L" },
} as const;
type UIKey = keyof typeof UI;
const IMG = {
  pill: require("../../assets/farm/ui/pill_slice.png"),
  coin: require("../../assets/farm/ui/coin.png"), cash: require("../../assets/farm/ui/cash.png"), token: require("../../assets/farm/ui/token.png"),
  star: require("../../assets/farm/ui/star.png"),
  plus: require("../../assets/farm/ui/plus.png"), plus2: require("../../assets/farm/ui/plus2.png"), plus3: require("../../assets/farm/ui/plus3.png"),
};
const DESIGN_W = 1672, DESIGN_H = 941;
const INK = "#6B4423";

/** قفل الاتجاه الأفقي على الويب (يتطلب ضغطة من المستخدم + ملء الشاشة في أغلب المتصفحات). */
async function lockLandscape(withFullscreen: boolean) {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  try {
    const el: any = document.documentElement;
    if (withFullscreen && !document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen();
    await (screen as any).orientation?.lock?.("landscape");
  } catch { /* غير مدعوم: تبقى رسالة التدوير */ }
}

/** نحل يطير حول الخلية عند شراء خلية نحل. */
function FlyingBee({ cx, cy, sc, seed }: { cx: number; cy: number; sc: number; seed: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.timing(a, { toValue: 1, duration: 3200 + seed * 450, easing: Easing.linear, useNativeDriver: true }));
    l.start(); return () => l.stop();
  }, [a, seed]);
  const r = (26 + seed * 7) * sc;
  const pts = Array.from({ length: 9 }, (_, i) => i / 8);
  const tx = a.interpolate({ inputRange: pts, outputRange: pts.map((q) => Math.cos(q * Math.PI * 2 + seed) * r) });
  const ty = a.interpolate({ inputRange: pts, outputRange: pts.map((q) => Math.sin(q * Math.PI * 4 + seed) * r * 0.55) });
  return <Animated.Text pointerEvents="none" style={{ position: "absolute", left: cx * sc - 8, top: cy * sc - 8, fontSize: Math.max(12, 30 * sc), zIndex: 9500, transform: [{ translateX: tx }, { translateY: ty }] }}>🐝</Animated.Text>;
}

/* ---------- حركة ---------- */
function Wander({ seed, children }: { seed: number; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(x, { toValue: 7 + (seed % 5), duration: 1800 + seed * 170, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(x, { toValue: -7 - (seed % 4), duration: 2000 + seed * 130, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    l.start(); return () => l.stop();
  }, [x, seed]);
  return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
}
function Bob({ children }: { children: React.ReactNode }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([Animated.timing(y, { toValue: -6, duration: 600, useNativeDriver: true }), Animated.timing(y, { toValue: 0, duration: 600, useNativeDriver: true })]));
    l.start(); return () => l.stop();
  }, [y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}
function FloatText({ text, x, y, onDone }: { text: string; x: number; y: number; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1300, useNativeDriver: true }).start(onDone); }, [v]);
  return (
    <Animated.View pointerEvents="none" style={[s.floatWrap, { left: x - 40, top: y - 70, zIndex: 99999, opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) }, { scale: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.25, 1] }) }] }]}>
      <Text style={s.float}>{text}</Text><CoinIcon size={22} />
    </Animated.View>
  );
}

/* ---------- عناصر الواجهة (خارج المكوّن الرئيسي كي لا تُعاد إنشاؤها مع كل تحديث) ---------- */
type G = { u: number; bw: number; bh: number };
const px = (x: number, side: "L" | "R", u: number, bw: number) => (side === "L" ? x * u : bw - (DESIGN_W - x) * u);
const py = (y: number, u: number, bh: number) => (y > DESIGN_H / 2 ? bh - (DESIGN_H - y) * u : y * u);

function Btn({ u, bw, bh, k, onPress, badge, children }: G & { k: UIKey; onPress: () => void; badge?: React.ReactNode; children?: React.ReactNode }) {
  const { src, b, side } = UI[k]; const [x0, y0, x1, y1] = b;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ position: "absolute", left: px(x0 + 3, side, u, bw), top: py(y0 + 3, u, bh), width: (x1 - x0 - 6) * u, height: (y1 - y0 - 6) * u, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <Image source={src} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
      {children}{badge}
    </Pressable>
  );
}
function At({ u, bw, bh, src, x, y, w, h, side = "L" }: G & { src: any; x: number; y: number; w: number; h: number; side?: "L" | "R" }) {
  return <Image source={src} resizeMode="stretch" pointerEvents="none" style={{ position: "absolute", left: px(x, side, u, bw), top: py(y, u, bh), width: w * u, height: h * u }} />;
}
function Pill({ u, bw, bh, x0, x1 }: G & { x0: number; x1: number; value?: string }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: px(x0, "L", u, bw), top: py(33, u, bh), width: (x1 - x0) * u, height: 43 * u, borderRadius: 22 * u, overflow: "hidden", borderWidth: 1.5, borderColor: "#B98A45" }}>
      <Image source={IMG.pill} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
    </View>
  );
}
/** رقم رصيد بعرض كافٍ حتى لا يُقصّ أو يتداخل مع + */
function BalNum({ u, bw, bh, x, w, value, color = INK }: G & { x: number; w: number; value: string; color?: string }) {
  const fs = Math.min(28 * u, Math.max(14, (w * u) / Math.max(4, value.length) * 1.35));
  return (
    <Text
      pointerEvents="none"
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.55}
      style={{
        position: "absolute",
        left: px(x, "L", u, bw),
        top: py(33, u, bh),
        width: w * u,
        height: 43 * u,
        lineHeight: 43 * u,
        textAlign: "center",
        fontSize: fs,
        fontWeight: "900",
        color,
      }}
    >
      {value}
    </Text>
  );
}
function Plus({ u, bw, bh, src, x, onPress }: G & { src: any; x: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ position: "absolute", left: px(x, "L", u, bw), top: py(27, u, bh), width: 54 * u, height: 54 * u, zIndex: 20 }}>
      <Image source={src} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
    </Pressable>
  );
}

const pad2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, "0");
const fmtHMS = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
};

/** مواقع حقول الزراعة على لوحة المزرعة (إحداثيات التصميم 1672×941) — فوق الحقول في الخلفية */
const CROP_PLOTS: { type: string; name: string; x: number; y: number; w: number; emoji: string; stages: string[] }[] = [
  { type: "wheat", name: "قمح", x: 780, y: 380, w: 130, emoji: "🌾", stages: ["🪴", "🌱", "🌿", "🌾", "✨🌾"] },
  { type: "corn", name: "ذرة", x: 900, y: 375, w: 120, emoji: "🌽", stages: ["🪴", "🌱", "🌿", "🌽", "✨🌽"] },
  { type: "tomato", name: "طماطم", x: 1020, y: 490, w: 110, emoji: "🍅", stages: ["🪴", "🌱", "🌿", "🍅", "✨🍅"] },
  { type: "potato", name: "بطاطا", x: 1125, y: 505, w: 110, emoji: "🥔", stages: ["🪴", "🌱", "🌿", "🥔", "✨🥔"] },
  { type: "lettuce", name: "خس", x: 1230, y: 520, w: 100, emoji: "🥬", stages: ["🪴", "🌱", "🌿", "🥬", "✨🥬"] },
];

const ZOOM_MIN = 0.7;
const ZOOM_MAX = 1.6;
const ZOOM_STEP = 0.15;

/** شارة مؤقت بأسلوب المرجع: أيقونة + وقت + شريط تقدم */
function TimerBadge({
  icon, time, progress, tone = "ok", scale = 1,
}: { icon: string; time: string; progress: number; tone?: "ok" | "warn" | "danger" | "ready"; scale?: number }) {
  const border = tone === "ready" ? "#46C13A" : tone === "danger" ? "#E53935" : tone === "warn" ? "#FB8C00" : "#C8E6C9";
  const bar = tone === "ready" ? "#46C13A" : tone === "danger" ? "#E53935" : tone === "warn" ? "#FB8C00" : "#7CB342";
  const bg = tone === "ready" ? "#E8F5E9" : tone === "danger" ? "#FFEBEE" : tone === "warn" ? "#FFF3E0" : "#FFFFFF";
  return (
    <View style={{
      flexDirection: "row", alignItems: "center", gap: 4 * scale,
      backgroundColor: bg, borderRadius: 14 * scale, paddingHorizontal: 8 * scale, paddingVertical: 4 * scale,
      borderWidth: 2, borderColor: border,
      shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3,
      minWidth: 88 * scale,
    }}>
      <Text style={{ fontSize: 16 * scale }}>{icon}</Text>
      <View style={{ flex: 1, minWidth: 52 * scale }}>
        <Text style={{ fontSize: 11 * scale, fontWeight: "900", color: "#3E2723", textAlign: "center", fontVariant: ["tabular-nums"] }}>{time}</Text>
        <View style={{ height: 5 * scale, borderRadius: 3 * scale, backgroundColor: "#E0E0E0", marginTop: 2 * scale, overflow: "hidden" }}>
          <View style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%`, height: "100%", backgroundColor: bar, borderRadius: 3 * scale }} />
        </View>
      </View>
    </View>
  );
}

/** شعار USDT دائري أخضر (₮) كما في الصورة المرجعية */
function UsdtLogo({ size }: { size: number }) {
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: "#26A17B", alignItems: "center", justifyContent: "center",
      borderWidth: 2, borderColor: "#fff",
      shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
    }}>
      <Text style={{ color: "#fff", fontWeight: "900", fontSize: size * 0.55, lineHeight: size * 0.6 }}>₮</Text>
    </View>
  );
}

export default function FarmScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const utils = trpc.useUtils();
  const [box, setBox] = useState({ w: 400, h: 700 });
  const [openCat, setOpenCat] = useState<Cat | null>(null);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [floats, setFloats] = useState<{ id: number; text: string; x: number; y: number }[]>([]);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);
  const scrollerH = useRef<ScrollView>(null);
  const scrollerV = useRef<ScrollView>(null);
  const didCenter = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const zoomIn = () => setZoom((z) => Math.min(ZOOM_MAX, Math.round((z + ZOOM_STEP) * 100) / 100));
  const zoomOut = () => setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - ZOOM_STEP) * 100) / 100));

  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 8000, refetchOnWindowFocus: true });
  const lastPos = useRef({ x: 400, y: 400 });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const serverNow = state.data?.now ? new Date(state.data.now).getTime() : Date.now();
  const clientSkew = useRef(0);
  useEffect(() => {
    if (state.data?.now) clientSkew.current = Date.now() - new Date(state.data.now).getTime();
  }, [state.data?.now]);
  const nowMs = () => Date.now() - clientSkew.current;

  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (r: any) => {
      const label = r?.productName ? `+1 ${r.productName}` : "+1 منتج";
      setFloats((f) => [...f, { id: Date.now(), text: label, x: lastPos.current.x, y: lastPos.current.y }]);
      await utils.farm.state.invalidate();
    },
    onError: (e) => setToast(`تعذر الجمع: ${e.message}`),
  });
  const plant = trpc.farm.plantCrop.useMutation({
    onSuccess: async (r: any) => {
      setFloats((f) => [...f, { id: Date.now(), text: `🌱 ${r.cropName}`, x: lastPos.current.x, y: lastPos.current.y }]);
      await utils.farm.state.invalidate();
    },
    onError: (e) => setToast(`تعذر الزراعة: ${e.message}`),
  });
  const harvest = trpc.farm.harvestCrop.useMutation({
    onSuccess: async (r: any) => {
      setFloats((f) => [...f, { id: Date.now(), text: `+${r.harvested} ${r.cropName}`, x: lastPos.current.x, y: lastPos.current.y }]);
      await utils.farm.state.invalidate();
    },
    onError: (e) => setToast(`تعذر الحصاد: ${e.message}`),
  });

  // مقياس العالم: تغطية الشاشة × مستوى التكبير (قابل للتحريك أفقياً وعمودياً)
  const baseSc = Math.max(box.h / WH, box.w / WW);
  const sc = baseSc * zoom;
  const worldW = WW * sc;
  const worldH = WH * sc;
  const oy = Math.max(0, (box.h - worldH) / 2);
  const ox = Math.max(0, (box.w - worldW) / 2);
  const chipScale = Math.min(1.15, Math.max(0.75, sc * 1.8));
  const growMs = Number(state.data?.crops?.growMs ?? 10 * 60 * 60 * 1000);
  const feedMs = Number(state.data?.crops?.feedMs ?? 10 * 60 * 60 * 1000);
  // مقياس الواجهة: التصميم الأصلي 1672×941
  const portrait = box.w < box.h;
  const u = Math.min(box.h / DESIGN_H, box.w / (portrait ? 1100 : DESIGN_W));
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    lockLandscape(false);
    return () => { try { (screen as any).orientation?.unlock?.(); } catch { /* ignore */ } };
  }, []);
  const animals: any[] = state.data?.animals ?? [];
  const productions: any[] = state.data?.productions ?? [];
  const pending = useMemo(() => productions.filter((p) => !p.collectedAt), [productions]);
  const pendingByAnimal = useMemo(() => new Map(pending.map((p) => [p.animalId, p])), [pending]);
  const coins = Number(state.data?.wallet ?? 0);
  const usdtBal = Number(state.data?.usdt ?? 0);
  const coinsText = fmt(coins);
  const usdtText = fmt(usdtBal);
  const collected = productions.length - pending.length;
  const sickCount = animals.filter((a: any) => a.isSick || a.feedStatus === "sick").length;
  const hungryCount = animals.filter((a: any) => a.feedStatus === "hungry").length;
  const cropFields: any[] = state.data?.crops?.fields ?? [];
  const fieldByType = useMemo(() => new Map(cropFields.map((f: any) => [f.cropType, f])), [cropFields]);
  // tick يُستخدم لإعادة حساب المؤقتات كل ثانية
  void tick;
  const tasks = [
    { t: "اشترِ أول حيوان من المتجر", ok: animals.length >= 1 },
    { t: "امتلك 3 حيوانات", ok: animals.length >= 3 },
    { t: "اجمع أول منتج", ok: collected >= 1 },
  ];
  const done = tasks.filter((t) => t.ok).length;
  const level = 1 + Math.floor(animals.length / 3);
  const prog = (animals.length % 3) / 3;
  const doCollect = (x: number, y: number, id: number) => { lastPos.current = { x: x * sc, y: y * sc }; collect.mutate({ productionId: id }); };

  // عناصر العالم مرتبة بالعمق
  const items = useMemo(() => {
    const out: React.ReactNode[] = [];
    const n = nowMs();

    // حقول الزراعة على الأرض — مراحل نمو + مؤقت + شريط تقدم (مثل المرجع)
    CROP_PLOTS.forEach((plot) => {
      const field = fieldByType.get(plot.type) as any;
      const status = field?.status ?? "empty";
      let remaining = 0;
      if (status === "growing" && field?.readyAt) remaining = Math.max(0, new Date(field.readyAt).getTime() - n);
      else if (status === "growing") remaining = field?.remainingMs ?? 0;
      // مراحل النمو: 0 فارغ، 1-3 نمو، 4 جاهز
      let stageIdx = 0;
      let progress = 0;
      if (status === "ready") { stageIdx = 4; progress = 1; }
      else if (status === "growing" && growMs > 0) {
        progress = 1 - remaining / growMs;
        stageIdx = progress < 0.25 ? 1 : progress < 0.55 ? 2 : 3;
      }
      const tone = status === "ready" ? "ready" as const : status === "growing" ? "ok" as const : "ok" as const;
      const onPress = () => {
        lastPos.current = { x: plot.x * sc, y: plot.y * sc };
        if (status === "empty" && !plant.isPending) plant.mutate({ cropType: plot.type as any });
        else if (status === "ready" && !harvest.isPending) harvest.mutate({ cropType: plot.type as any });
      };
      out.push(
        <Pressable
          key={`crop-${plot.type}`}
          onPress={onPress}
          style={{
            position: "absolute",
            left: plot.x * sc,
            top: plot.y * sc,
            width: plot.w * sc,
            zIndex: 8500,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: Math.max(22, 34 * sc), textShadowColor: "rgba(0,0,0,0.25)", textShadowRadius: 3 }}>{plot.stages[stageIdx]}</Text>
          {status === "empty" ? (
            <View style={{ marginTop: 2, backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 2, borderColor: "#8D6E63" }}>
              <Text style={{ fontSize: Math.max(10, 12 * sc), fontWeight: "900", color: "#5D4037" }}>زرع {plot.name}</Text>
            </View>
          ) : (
            <View style={{ marginTop: 4 }}>
              <TimerBadge
                icon={plot.emoji}
                time={status === "ready" ? "جاهز!" : fmtHMS(remaining)}
                progress={progress}
                tone={status === "ready" ? "ready" : "ok"}
                scale={Math.max(0.85, Math.min(1.2, sc * 1.1))}
              />
            </View>
          )}
        </Pressable>,
      );
    });

    CAT_KEYS.forEach((key) => {
      const c = CATS[key];
      const list = animals.filter((a) => a.animalType === key);
      list.slice(0, 4).forEach((a, i) => {
        const [x, y] = c.slots[i];
        const prod = pendingByAnimal.get(a.id);
        const w = c.w * sc, h = w * ((WORLD.aspect as any)[c.sprite] ?? 1);
        const status = a.feedStatus ?? (a.isSick ? "sick" : a.needsFeed ? "hungry" : "fed");
        let remMs = 0;
        let progress = 0;
        let tone: "ok" | "warn" | "danger" | "ready" = "ok";
        let icon = "🥛";
        let time = "";
        if (status === "fed" && a.feedDeadline) {
          remMs = Math.max(0, new Date(a.feedDeadline).getTime() - n);
          progress = feedMs > 0 ? remMs / feedMs : 0;
          time = fmtHMS(remMs);
          tone = "ok";
          icon = a.productType?.includes("egg") ? "🥚" : a.productType?.includes("honey") ? "🍯" : a.productType?.includes("pig") ? "🥩" : "🥛";
        } else if (status === "hungry" && a.graceDeadline) {
          remMs = Math.max(0, new Date(a.graceDeadline).getTime() - n);
          progress = remMs / (30 * 60 * 1000);
          time = fmtHMS(remMs);
          tone = "warn";
          icon = "🍽️";
        } else {
          time = "مريض";
          progress = 0;
          tone = "danger";
          icon = "🤒";
        }
        const mark = (
          <View style={{ position: "absolute", left: w / 2 - 50, top: -48, zIndex: 10, alignItems: "center" }}>
            <TimerBadge icon={icon} time={time} progress={progress} tone={tone} scale={Math.max(0.8, Math.min(1.15, sc))} />
          </View>
        );
        const bubble = prod && status === "fed" ? <View style={{ position: "absolute", left: w / 2 - 15, top: -30 }}><Bob><Pressable onPress={() => doCollect(x, y - h * 0.9 / sc, prod.id)} hitSlop={10} style={s.bubble}><ProductArt type={prod.productType} size={24} /></Pressable></Bob></View> : null;
        if (key === "bee") {
          out.push(<FlyingBee key={`a${a.id}`} cx={x} cy={y - 40} sc={sc} seed={i + 1} />);
          if (prod && status === "fed") out.push(<View key={`b${a.id}`} style={{ position: "absolute", left: x * sc - 15, top: (y - 120) * sc, zIndex: 9600 }}><Bob><Pressable onPress={() => doCollect(x, y - 120, prod.id)} hitSlop={10} style={s.bubble}><ProductArt type={prod.productType} size={24} /></Pressable></Bob></View>);
          out.push(<View key={`s${a.id}`} style={{ position: "absolute", left: x * sc - 36, top: (y - 130) * sc, zIndex: 9601 }}>{mark}</View>);
          return;
        }
        out.push(
          <View key={`a${a.id}`} style={{ position: "absolute", left: x * sc - w / 2, top: y * sc - h, width: w, height: h, zIndex: Math.round(y) }}>
            <WalkingAnimal type={key} w={w} h={h} sc={sc} home={[x, y]} area={key === "pig" ? WORLD.pen : WORLD.pasture} seed={a.id + i} onPress={() => setOpenCat(key)}>
              {mark}
              {bubble}
            </WalkingAnimal>
          </View>,
        );
      });
      const [lx, ly] = c.label;
      out.push(
        <View key={`l${key}`} pointerEvents="box-none" style={{ position: "absolute", left: lx * sc - 70, top: ly * sc, width: 140, alignItems: "center", zIndex: 9000 }}>
          <Pressable onPress={() => (list.length === 0 ? router.push("/(tabs)/store") : setOpenCat(key))} hitSlop={6} style={[s.chip, { transform: [{ scale: chipScale }] }]}>
            <Text style={s.chipText} numberOfLines={1}>{c.name}</Text>
            {list.length === 0 ? <View style={s.chipPlus}><Text style={s.chipPlusText}>+</Text></View> : list.length > 4 ? <Text style={s.chipMore}>+{list.length - 4}</Text> : null}
          </Pressable>
        </View>,
      );
    });
    return out;
  }, [animals, pendingByAnimal, sc, chipScale, fieldByType, tick, plant.isPending, harvest.isPending, growMs, feedMs]);

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={s.field} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}>
        {/* خريطة قابلة للتحريك أفقياً وعمودياً مع التكبير */}
        <ScrollView
          ref={scrollerH}
          horizontal
          showsHorizontalScrollIndicator={false}
          bounces={false}
          contentContainerStyle={{ width: Math.max(worldW, box.w), height: Math.max(worldH, box.h) }}
          onContentSizeChange={() => {
            if (!didCenter.current && worldW > box.w) {
              didCenter.current = true;
              scrollerH.current?.scrollTo({ x: (worldW - box.w) / 2, animated: false });
            }
          }}
        >
          <ScrollView
            ref={scrollerV}
            showsVerticalScrollIndicator={false}
            bounces={false}
            nestedScrollEnabled
            contentContainerStyle={{ width: Math.max(worldW, box.w), height: Math.max(worldH, box.h) }}
          >
            <View style={{ width: Math.max(worldW, box.w), height: Math.max(worldH, box.h) }}>
              <View style={{ position: "absolute", left: ox, top: oy, width: worldW, height: worldH }}>
                <Image source={BG} resizeMode="stretch" style={{ position: "absolute", left: 0, top: 0, width: worldW, height: worldH }} />
                {items}
                {floats.map((f) => <FloatText key={f.id} text={f.text} x={f.x} y={f.y} onDone={() => setFloats((l) => l.filter((q) => q.id !== f.id))} />)}
              </View>
            </View>
          </ScrollView>
        </ScrollView>

        {toast ? <View style={[s.errBar, { top: undefined, bottom: 100, left: 12, right: 12 }]}><Text style={s.errBarText}>{toast}</Text></View> : null}
        {state.error ? <View style={s.errBar}><Text style={s.errBarText}>تعذر تحميل المزرعة: {state.error.message}</Text></View> : null}

        {/* ===== الواجهة: مقصوصة من التصميم ومطابقة له ===== */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {/* موضع أفقي: L من اليسار، R من اليمين (تبقى الأزرار ملاصقة للحواف على الشاشات العريضة) */}
          {(() => {
            const X = (x: number, side: "L" | "R" = "L") => px(x, side, u, box.w);
            const Y = (y: number) => py(y, u, box.h);
            const G = { u, bw: box.w, bh: box.h };
            const barX0 = 205, barX1 = 410;
            return (
              <>
                {/* الشريط العلوي: عملات | USDT بشعار ₮ | حيوانات */}
                <Pill {...G} x0={455} x1={655} />
                <At {...G} src={IMG.coin} x={420} y={11} w={72} h={75} />
                <BalNum {...G} x={490} w={130} value={coinsText} />
                <Plus {...G} src={IMG.plus} x={628} onPress={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
                {/* USDT — شعار دائري + رقم كامل + لاحقة USDT */}
                <Pill {...G} x0={690} x1={1000} />
                <View pointerEvents="none" style={{ position: "absolute", left: X(700), top: Y(28), width: 40 * u, height: 40 * u, alignItems: "center", justifyContent: "center" }}>
                  <UsdtLogo size={Math.max(28, 38 * u)} />
                </View>
                <BalNum {...G} x={742} w={160} value={usdtText} color="#1B7A58" />
                <Text pointerEvents="none" style={{ position: "absolute", left: X(900), top: Y(38), fontSize: Math.max(11, 14 * u), fontWeight: "900", color: "#26A17B" }}>USDT</Text>
                <Plus {...G} src={IMG.plus2} x={968} onPress={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
                {/* عدد الحيوانات */}
                <Pill {...G} x0={1060} x1={1217} />
                <At {...G} src={IMG.token} x={1020} y={12} w={84} h={82} />
                <BalNum {...G} x={1095} w={90} value={String(animals.length)} />
                <Plus {...G} src={IMG.plus3} x={1190} onPress={() => router.push("/(tabs)/store")} />
                {sickCount > 0 ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: X(680), top: Y(82), maxWidth: 320 * u, alignItems: "center" }}>
                    <Text style={{ fontSize: 15 * u, fontWeight: "900", color: "#C62828", backgroundColor: "rgba(255,255,255,0.9)", paddingHorizontal: 10 * u, borderRadius: 8 * u }}>🤒 مرضى: {sickCount} — ادعُ صديقاً يشتري حيواناً للعلاج</Text>
                  </View>
                ) : hungryCount > 0 ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: X(700), top: Y(82), maxWidth: 300 * u, alignItems: "center" }}>
                    <Text style={{ fontSize: 15 * u, fontWeight: "900", color: "#E65100", backgroundColor: "rgba(255,255,255,0.9)", paddingHorizontal: 10 * u, borderRadius: 8 * u }}>🍽️ جائع: {hungryCount} — أطعم خلال المهلة</Text>
                  </View>
                ) : null}

                {/* المستوى */}
                <View pointerEvents="none" style={{ position: "absolute", left: X(barX0), top: Y(32), width: (barX1 - barX0) * u, height: 46 * u, borderRadius: 23 * u, backgroundColor: "#C7C3B8", borderWidth: 2.5 * u, borderColor: "#EEF0E8", overflow: "hidden", justifyContent: "center" }}>
                  <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.max(14, prog * 100)}%`, backgroundColor: "#34C4F9" }} />
                  <Text style={{ textAlign: "center", fontSize: 26 * u, fontWeight: "900", color: "#fff", textShadowColor: "rgba(60,70,80,0.9)", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 }, paddingLeft: 30 * u }}>{animals.length % 3} / 3</Text>
                </View>
                <At {...G} src={IMG.star} x={152} y={8} w={86} h={85} />
                <Text pointerEvents="none" style={{ position: "absolute", left: X(152), top: Y(8), width: 86 * u, height: 85 * u, lineHeight: 85 * u, textAlign: "center", fontSize: 38 * u, fontWeight: "900", color: "#fff", textShadowColor: "#1D5FA8", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1.5 } }}>{level}</Text>

                <Btn {...G} k="avatar" onPress={() => router.push("/(tabs)/profile")} />
                <Btn {...G} k="trophy" onPress={() => setTasksOpen(true)} />
                <Btn {...G} k="mail" onPress={() => router.push("/notifications")} />
                <Btn {...G} k="gear" onPress={() => router.push("/menu")} />

                {/* يسار: المهام */}
                <Btn {...G} k="tasks" onPress={() => setTasksOpen(true)} badge={done < 3 ? <View style={[s.alert, { top: -4 * u, right: -4 * u, width: 34 * u, height: 34 * u, borderRadius: 17 * u }]}><Text style={[s.alertText, { fontSize: 22 * u }]}>!</Text></View> : undefined} />
                <Btn {...G} k="tasksLabel" onPress={() => setTasksOpen(true)} />
                <Btn {...G} k="giftProg" onPress={() => setTasksOpen(true)} />
                <View pointerEvents="none" style={{ position: "absolute", left: X(27), top: Y(397), width: 113 * u, height: 40 * u, borderRadius: 14 * u, backgroundColor: "#FBEBC4", borderWidth: 2 * u, borderColor: "#D9A859", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 28 * u, fontWeight: "900", color: INK }}>{done}/3</Text>
                </View>

                {/* يمين: أزرار جانبية */}
                <Btn {...G} k="sideGift" onPress={() => router.push("/referral")} />
                <Btn {...G} k="sideFriends" onPress={() => router.push("/referral")} />
                <Btn {...G} k="sideDeal" onPress={() => router.push("/lucky-wheel")} />

                {/* أسفل */}
                <Btn {...G} k="shop" onPress={() => router.push("/(tabs)/store")} />
                <Btn {...G} k="barn" onPress={() => setOpenCat("chicken")} />
                <Btn {...G} k="storage" onPress={() => router.push("/(tabs)/storage")} />
                <Btn {...G} k="wallet" onPress={() => router.push("/(tabs)/assets")} />
                <Btn {...G} k="basket" onPress={() => { lastPos.current = { x: box.w / 2, y: box.h / 2 }; pending.forEach((p) => collect.mutate({ productionId: p.id })); }}
                  badge={pending.length ? <View style={[s.badge, { top: -6 * u, right: -6 * u, minWidth: 34 * u, height: 34 * u, borderRadius: 17 * u }]}><Text style={[s.badgeText, { fontSize: 20 * u }]}>{pending.length}</Text></View> : undefined} />

                {/* تكبير / تصغير الخريطة — يسار أسفل كما في المرجع */}
                <View style={{ position: "absolute", left: 14, bottom: Math.max(100, 120 * u), zIndex: 50, alignItems: "center", gap: 8 }}>
                  <Pressable onPress={zoomIn} style={({ pressed }) => [s.zoomBtn, pressed && { transform: [{ scale: 0.94 }] }, zoom >= ZOOM_MAX && { opacity: 0.45 }]}>
                    <Text style={s.zoomBtnText}>＋</Text>
                  </Pressable>
                  <Pressable onPress={zoomOut} style={({ pressed }) => [s.zoomBtn, pressed && { transform: [{ scale: 0.94 }] }, zoom <= ZOOM_MIN && { opacity: 0.45 }]}>
                    <Text style={s.zoomBtnText}>－</Text>
                  </Pressable>
                  <Text style={s.zoomHint}>{Math.round(zoom * 100)}%</Text>
                </View>
              </>
            );
          })()}
        </View>

        {/* ===== رسالة تدوير الجوال ===== */}
        {portrait && !dismissed ? (
          <View style={s.rotate}>
            <Text style={s.rotateIcon}>📱↻</Text>
            <Text style={s.rotateTitle}>دوّر جوالك للوضع الأفقي</Text>
            <Text style={s.rotateSub}>المزرعة مصممة للعب بالعرض</Text>
            {Platform.OS === "web" ? <Pressable onPress={() => lockLandscape(true)} style={s.buyNow}><Text style={s.collectText}>ابدأ اللعب بالعرض (ملء الشاشة)</Text></Pressable> : null}
            <Pressable onPress={() => setDismissed(true)} hitSlop={10}><Text style={s.rotateSkip}>المتابعة بالوضع العمودي</Text></Pressable>
          </View>
        ) : null}
      </View>

      {/* ===== نافذة الحظيرة (التصميم الجديد: components/pen-screen.tsx) ===== */}
      <PenScreen
        visible={!!openCat}
        cat={openCat}
        onCat={(c) => setOpenCat(c)}
        onClose={() => setOpenCat(null)}
        onStore={() => { setOpenCat(null); router.push("/(tabs)/store"); }}
        onTopUp={() => { setOpenCat(null); router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never); }}
      />

      {/* ===== نافذة المهام ===== */}
      <Modal visible={tasksOpen} transparent animationType="fade" onRequestClose={() => setTasksOpen(false)}>
        <View style={s.modalBg}><View style={s.modal}>
          <View style={s.modalHead}><Text style={s.modalTitle}>المهام ({done}/3)</Text><Pressable onPress={() => setTasksOpen(false)} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
          {tasks.map((t) => (
            <View key={t.t} style={s.row}><View style={[s.check, t.ok && { backgroundColor: "#46C13A", borderColor: "#2E8F25" }]}><Text style={{ color: "#fff", fontWeight: "900" }}>{t.ok ? "✓" : ""}</Text></View><Text style={[s.rowTitle, { flex: 1 }]}>{t.t}</Text></View>
          ))}
        </View></View>
      </Modal>
    </ScreenContainer>
  );
}

const CREAM = "#F8E3B3", EDGE = "#D9A859", BROWN = "#7A4A1E";
const s = StyleSheet.create({
  field: { flex: 1, backgroundColor: "#6DB83F", overflow: "hidden" },
  rotate: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(40,28,10,0.92)", alignItems: "center", justifyContent: "center", gap: 12, zIndex: 999999, padding: 24 },
  rotateIcon: { fontSize: 54, color: "#fff" },
  rotateTitle: { fontSize: 22, fontWeight: "900", color: "#FFE9B8", textAlign: "center" },
  rotateSub: { fontSize: 14, color: "#E8D3A4", textAlign: "center" },
  rotateSkip: { fontSize: 12, color: "#C9B88A", textDecorationLine: "underline", marginTop: 6 },
  errBar: { position: "absolute", top: 120, left: 100, right: 70, backgroundColor: "#FDE8E4", borderColor: "#E5352B", borderWidth: 1.5, borderRadius: 10, padding: 8, zIndex: 99999 },
  errBarText: { color: "#8E1F18", fontSize: 11, fontWeight: "800", textAlign: "right" },
  bubble: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#fff", borderWidth: 2, borderColor: "#F3B63F", alignItems: "center", justifyContent: "center" },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(122,74,30,0.92)", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: "#5C3719" },
  chipText: { color: "#FFF1D0", fontSize: 9, fontWeight: "900" },
  chipPlus: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#46C13A", alignItems: "center", justifyContent: "center" },
  chipPlusText: { color: "#fff", fontSize: 11, fontWeight: "900", lineHeight: 13 },
  chipMore: { color: "#FFD98A", fontSize: 9, fontWeight: "900" },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tab: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: CREAM, borderWidth: 2, borderColor: EDGE },
  tabOn: { backgroundColor: "#8A5530", borderColor: "#5C3719" },
  tabText: { fontSize: 11, fontWeight: "900", color: BROWN },
  tabTextOn: { color: "#FFF1D0" },
  buyNow: { alignSelf: "center", backgroundColor: "#46C13A", borderRadius: 12, borderWidth: 2, borderColor: "#2E8F25", paddingHorizontal: 18, paddingVertical: 8 },
  floatWrap: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 3 },
  float: { fontSize: 22, fontWeight: "900", color: "#FFF", textShadowColor: "#1E5A12", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  topBar: { position: "absolute", top: 8, left: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 6 },
  avatar: { width: 52, height: 52, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  levelPill: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(235,245,225,0.92)", borderRadius: 20, height: 36, paddingRight: 8, minWidth: 96 },
  levelStar: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  levelNum: { position: "absolute", color: "#fff", fontWeight: "900", fontSize: 13, textShadowColor: "#5B2A9A", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  barBg: { flex: 1, height: 16, borderRadius: 8, backgroundColor: "#BFD0C0", overflow: "hidden", justifyContent: "center" },
  barFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "#4BA3F0" },
  barText: { textAlign: "center", fontSize: 10, fontWeight: "900", color: "#fff" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(235,245,225,0.92)", borderRadius: 20, paddingLeft: 4, paddingRight: 4, height: 36 },
  pillText: { fontWeight: "900", color: "#5A3416", fontSize: 17, flex: 1, textAlign: "left" },
  plus: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#46C13A", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  plusText: { color: "#fff", fontWeight: "900", fontSize: 19, marginTop: -2 },
  topRight: { position: "absolute", right: 8, top: 66, gap: 8 },
  mini: { width: 46, height: 46, borderRadius: 13, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", justifyContent: "center" },
  leftCol: { position: "absolute", left: 8, top: 66, gap: 8, alignItems: "flex-start" },
  taskBtn: { width: 86, borderRadius: 14, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", paddingVertical: 4 },
  taskLabel: { fontSize: 11, fontWeight: "900", color: BROWN },
  taskCount: { fontSize: 11, fontWeight: "900", color: "#B4570F" },
  alert: { position: "absolute", top: -8, right: -8, width: 22, height: 22, borderRadius: 11, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  alertText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  readyChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff", borderRadius: 16, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 2, borderColor: "#F3B63F" },
  readyText: { fontSize: 11, fontWeight: "900", color: BROWN },
  bottomRow: { position: "absolute", left: 8, right: 8, bottom: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  shopBtn: { width: 74, alignItems: "center" },
  shopLabel: { marginTop: -4, fontWeight: "900", fontSize: 13, color: "#fff", textShadowColor: "#5C3719", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  bottomGroup: { flexDirection: "row", gap: 5 },
  lbtn: { width: 62, height: 66, borderRadius: 14, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", justifyContent: "center", gap: 1 },
  lbtnText: { fontSize: 10.5, fontWeight: "900", color: BROWN },
  badge: { position: "absolute", top: -8, right: -6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: "#fff" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#FFF6E2", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10, maxHeight: "75%" },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontWeight: "900", color: "#5A3A12" },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: CREAM, alignItems: "center", justifyContent: "center" },
  closeText: { fontWeight: "900", color: "#8A5530", fontSize: 20, marginTop: -2 },
  empty: { textAlign: "center", color: "#7A6A4A", paddingVertical: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: 14, padding: 10 },
  rowTitle: { fontWeight: "900", color: "#3F2C10", textAlign: "right" },
  rowMeta: { fontSize: 11, color: "#7A6A4A", marginTop: 3, textAlign: "right" },
  collect: { backgroundColor: "#46C13A", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 2, borderColor: "#2E8F25" },
  collectText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: "#C9B88A", alignItems: "center", justifyContent: "center" },
  note: { fontSize: 10, color: "#8A7A58", textAlign: "center", lineHeight: 16 },
  zoomBtn: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: "#FFF8E7", borderWidth: 3, borderColor: "#8D6E63",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  zoomBtnText: { fontSize: 28, fontWeight: "900", color: "#5D4037", marginTop: -2 },
  zoomHint: { fontSize: 11, fontWeight: "800", color: "#FFF8E7", backgroundColor: "rgba(93,64,55,0.75)", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden" },
});
