import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import FarmOrientation from "@/modules/farm-orientation";
import { RotatePrompt } from "@/components/rotate-prompt";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { playAnimal, setOnFarm } from "@/lib/sound";
import { WalkingAnimal } from "@/components/walking-animal";
import { AnimalArt, CoinIcon, ProductArt, WORLD } from "@/components/farm-art";
import { GameToasts, useGameToasts } from "@/components/game-toasts";
import { PenScreen } from "@/components/pen-screen";
import { WorldCamera, type CameraHandle } from "@/components/world-camera";
import { PlotsLayer, ToolBtn, SeedPicker, PlotPanel, plotProgress, CROP_KEYS, CROP_AR, CROP_ICON, ICON_SEEDS, ICON_SICKLE, fmtLeft, type CropKey, type PlotData } from "@/components/farm-plots";
import { HOME, TILE_H, TILE_W, WORLD_CATS, WORLD_H, WORLD_PREVIEW, WORLD_TILES, WORLD_W } from "@/constants/farm-world";

type Cat = "chicken" | "sheep" | "goat" | "cow" | "pig" | "bee";
const CATS = WORLD_CATS;
const CAT_KEYS = Object.keys(CATS) as Cat[];
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pad2 = (n: number) => String(n).padStart(2, "0");
/** تنسيق الوقت المتبقي مع الثواني: س:دد:ثث */
const fmtFeed = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`;
  return `${pad2(m)}:${pad2(s)}`;
};
const WW = WORLD_W, WH = WORLD_H;
const pts = (a: number[][]) => a.map((p) => p.join(",")).join(" ");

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
  usdt: require("../../assets/farm/profile/usdt.png"),
  pill: require("../../assets/farm/ui/pill_slice.png"),
  coin: require("../../assets/farm/ui/coin.png"), token: require("../../assets/farm/ui/token.png"),
  star: require("../../assets/farm/ui/star.png"),
  plus: require("../../assets/farm/ui/plus.png"), plus2: require("../../assets/farm/ui/plus2.png"), plus3: require("../../assets/farm/ui/plus3.png"),
};
const DESIGN_W = 1672, DESIGN_H = 941;
const INK = "#6B4423";

/** قفل الاتجاه الأفقي على الويب (يتطلب ضغطة من المستخدم + ملء الشاشة في أغلب المتصفحات). */
async function lockLandscape(withFullscreen: boolean): Promise<boolean> {
  if (Platform.OS !== "web" || typeof document === "undefined") return false;
  try {
    const el: any = document.documentElement;
    if (withFullscreen && !document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen();
    const orientation = (screen as any).orientation;
    if (!orientation?.lock) return false;
    await orientation.lock("landscape");
    return true;
  } catch { return false; /* غير مدعوم: تبقى رسالة التدوير */ }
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

/** أرض العالم مقسّمة إلى بلاطات؛ memo كي لا تُعاد مع تحديث المؤقتات كل ثانية. */
const WorldGround = React.memo(function WorldGround({ sc }: { sc: number }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: WW * sc, height: WH * sc }}>
      <Image source={WORLD_PREVIEW} fadeDuration={0} resizeMode="stretch" style={{ position: "absolute", left: 0, top: 0, width: WW * sc, height: WH * sc }} />
      {WORLD_TILES.map((row, r) => row.map((src, c) => (
        <Image key={`${r}-${c}`} source={src} fadeDuration={0} resizeMode="stretch" style={{ position: "absolute", left: c * TILE_W * sc, top: r * TILE_H * sc, width: TILE_W * sc + 0.7, height: TILE_H * sc + 0.7 }} />
      )))}
    </View>
  );
});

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
    <View pointerEvents="none" style={{ position: "absolute", left: px(x0, "L", u, bw), top: py(36, u, bh), width: (x1 - x0) * u, height: 36 * u, borderRadius: 18 * u, overflow: "hidden", borderWidth: 1.5, borderColor: "#B98A45" }}>
      <Image source={IMG.pill} resizeMode="stretch" style={{ width: "100%", height: "100%", borderRadius: 18 * u }} />
    </View>
  );
}
function Num({ u, bw, bh, cx, value, width = 90 }: G & { cx: number; value: string; width?: number }) {
  return (
    <Text
      pointerEvents="none"
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.5}
      style={{
        position: "absolute",
        left: px(cx - width / 2, "L", u, bw),
        top: py(36, u, bh),
        width: width * u,
        height: 36 * u,
        lineHeight: 36 * u,
        textAlign: "center",
        fontSize: 18 * u,
        fontWeight: "900",
        color: INK,
        includeFontPadding: false,
      }}
    >
      {value}
    </Text>
  );
}
function Plus({ u, bw, bh, src, x, onPress }: G & { src: any; x: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ position: "absolute", left: px(x, "L", u, bw), top: py(30, u, bh), width: 46 * u, height: 46 * u }}>
      <Image source={src} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
    </Pressable>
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
  const { toasts, show: showToast, dismiss: dismissToast } = useGameToasts();
  const camera = useRef<CameraHandle>(null);
  // مؤقت حي كل ثانية لعرض عدادات الإطعام بدقة
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 8000, refetchOnWindowFocus: true });
  const lastPos = useRef({ x: 400, y: 400 });
  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (r: any) => {
      // الجمع يضيف المنتج للمخزن فقط — لا عملات حتى البيع
      const label = r?.productName ? `+1 ${r.productName}` : "+1 منتج";
      setFloats((f) => [...f, { id: Date.now(), text: label, x: lastPos.current.x, y: lastPos.current.y }]);
      await Promise.all([utils.farm.state.invalidate()]);
    },
    onError: (e) => showToast(`تعذر الجمع: ${e.message}`, "error"),
  });

  // مقياس العالم عند التكبير 1: ثابت في الوضعين (حسب الضلع الأطول)، والعالم أكبر من الشاشة بعدة أضعاف
  const sc = Math.max(box.w, box.h) / 1672;
  const worldW = WW * sc;
  const worldH = WH * sc;
  const chipScale = Math.min(1, Math.max(0.85, sc * 2));
  // مقياس الواجهة: التصميم الأصلي 1672×941
  const portrait = box.w < box.h;
  const u = Math.min(box.h / DESIGN_H, box.w / (portrait ? 1100 : DESIGN_W));
  // اختيار اللاعب في نافذة التدوير
  const [mode, setMode] = useState<"ask" | "landscape" | "portrait">("ask");
  const [rotateHint, setRotateHint] = useState<string | null>(null);
  const focused = useIsFocused();
  // أندرويد: القفل الأفقي وملء الشاشة على شاشة المزرعة فقط، ويُلغى عند فتح صفحة أخرى
  useEffect(() => {
    if (mode !== "landscape" || !focused || !FarmOrientation) return;
    FarmOrientation.enterLandscape().catch(() => {});
    return () => { FarmOrientation?.exitLandscape().catch(() => {}); };
  }, [mode, focused]);
  const startLandscape = async () => {
    if (FarmOrientation) { setMode("landscape"); return; }
    if (!(await lockLandscape(true))) setRotateHint("متصفحك لا يدعم التدوير التلقائي، دوّر الجوال يدوياً");
  };
  useEffect(() => {
    if (Platform.OS !== "web") return;
    lockLandscape(false);
    return () => { try { (screen as any).orientation?.unlock?.(); } catch { /* ignore */ } };
  }, []);
  const animals: any[] = state.data?.animals ?? [];

  // أصوات الطبيعة والحيوانات في المزرعة فقط
  useEffect(() => {
    setOnFarm(focused);
    return () => setOnFarm(false);
  }, [focused]);
  // صوت الحظيرة عند فتحها أو التبديل بينها
  useEffect(() => { if (openCat) playAnimal(openCat); }, [openCat]);
  // بين حين وآخر يصدر أحد حيواناتك صوتاً خفيفاً
  const ownedTypes = [...new Set(animals.map((a) => String(a.animalType)))].sort().join(",");
  useEffect(() => {
    if (!focused || openCat || !ownedTypes) return;
    const types = ownedTypes.split(",");
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        const type = types[Math.floor(Math.random() * types.length)];
        playAnimal(type === "chicken" && Math.random() < 0.25 ? "rooster" : type, 0.35);
        next();
      }, 9000 + Math.random() * 9000);
    };
    next();
    return () => clearTimeout(timer);
  }, [focused, openCat, ownedTypes]);
  const feeding = useRef(new Set<number>());
  const feedMut = trpc.farm.feedAnimal.useMutation();
  // ضغطة على رمز العلف: تُخصم حصة واحدة من أوفر محصول في المخزن وتبدأ دورة جديدة لهذا الحيوان فقط
  const feed = async (animalId: number) => {
    if (feeding.current.has(animalId)) return;
    const stock: any[] = [...((state.data as any)?.crops?.stock ?? [])].sort((p, q) => q.quantity - p.quantity);
    if (!stock[0] || stock[0].quantity < 1) { showToast("لا يوجد علف في المخزن. ازرع واحصد أولاً.", "error"); return; }
    feeding.current.add(animalId);
    try {
      await feedMut.mutateAsync({ animalId, cropType: stock[0].cropType });
      await Promise.all([utils.farm.state.invalidate(), utils.farm.missions.invalidate()]);
    } catch (e: any) {
      showToast(`تعذر الإطعام: ${e.message}`, "error");
    } finally {
      feeding.current.delete(animalId);
    }
  };
  // ===== أراضي الزراعة: بذور (اختيار محصول ثم الضغط على أرض فارغة) + حصاد =====
  const plots: PlotData[] = ((state.data as any)?.crops?.plots ?? []) as PlotData[];
  const [seedsOpen, setSeedsOpen] = useState(false);
  const [planting, setPlanting] = useState<CropKey | null>(null);
  const busyPlots = useRef(new Set<number>());
  const plantMut = trpc.farm.plant.useMutation();
  const harvestMut = trpc.farm.harvest.useMutation();
  const harvestAllMut = trpc.farm.harvestAll.useMutation();
  const readyCount = useMemo(() => plots.filter((p) => plotProgress(p, now).ready).length, [plots, now]);
  const refreshFarm = () => Promise.all([utils.farm.state.invalidate(), utils.farm.missions.invalidate()]);
  const [selPlotId, setSelPlotId] = useState<number | null>(null);
  const doPlant = async (plotId: number, crop: CropKey) => {
    if (busyPlots.current.has(plotId)) return;
    busyPlots.current.add(plotId);
    try {
      await plantMut.mutateAsync({ plotId, cropType: crop });
      showToast(`تمت الزراعة بنجاح · ${CROP_AR[crop]}`, "success", { icon: ICON_SEEDS });
      setSelPlotId(null);
      await refreshFarm();
    } catch (e: any) { showToast(e?.message ?? "تعذرت الزراعة", "error"); refreshFarm(); }
    finally { busyPlots.current.delete(plotId); }
  };
  const doHarvestPlot = async (p: PlotData) => {
    if (busyPlots.current.has(p.id)) return;
    busyPlots.current.add(p.id);
    try {
      const r: any = await harvestMut.mutateAsync({ plotId: p.id });
      showToast(`تم الحصاد بنجاح · ${CROP_AR[p.cropType as CropKey]} +${r.total}`, "success", { icon: CROP_ICON[p.cropType as CropKey] });
      setSelPlotId(null);
      await refreshFarm();
    } catch (e: any) { showToast(e?.message ?? "تعذر الحصاد", "error"); refreshFarm(); }
    finally { busyPlots.current.delete(p.id); }
  };
  // الضغط على أرض: وضع الزراعة يزرع فوراً في الفارغة، وإلا تُفتح لوحة الأرض (اختيار بذور أو معلومات المحصول)
  const onPlotPress = (p: PlotData) => {
    const info = plotProgress(p, Date.now());
    if (info.empty && planting) { doPlant(p.id, planting); return; }
    setSeedsOpen(false);
    setSelPlotId((cur) => (cur === p.id ? null : p.id));
  };
  const selPlot = selPlotId != null ? plots.find((q) => q.id === selPlotId) ?? null : null;
  const toggleSeeds = useCallback(() => setSeedsOpen((v) => !v), []);
  const pickSeed = useCallback((k: CropKey) => { setPlanting(k); setSeedsOpen(false); setSelPlotId(null); showToast(`اختر أرضاً فارغة لزراعة ${CROP_AR[k]}`, "info", { icon: CROP_ICON[k] }); }, []);
  const harvestAll = async () => {
    setSeedsOpen(false);
    if (readyCount === 0) { showToast("لا يوجد محصول ناضج للحصاد الآن", "info"); return; }
    try {
      const r: any = await harvestAllMut.mutateAsync();
      const parts = Object.entries(r.gained as Record<string, number>).map(([k, v]) => `${CROP_AR[k as CropKey]} ${v}`).join("، ");
      showToast(`تم الحصاد بنجاح · ${parts}`, "success", { icon: ICON_SICKLE });
      await refreshFarm();
    } catch (e: any) { showToast(e?.message ?? "تعذر الحصاد", "error"); refreshFarm(); }
  };
  const productions: any[] = state.data?.productions ?? [];
  const pending = useMemo(() => productions.filter((p) => !p.collectedAt), [productions]);
  const pendingByAnimal = useMemo(() => new Map(pending.map((p) => [p.animalId, p])), [pending]);
  const coins = Number(state.data?.wallet ?? 0);
  const usdtBal = Number(state.data?.usdt ?? 0);
  const collected = productions.length - pending.length;
  const sickCount = animals.filter((a: any) => a.isSick).length;
  const missions = trpc.farm.missions.useQuery(undefined, { enabled: !!user, refetchInterval: 8000, refetchOnWindowFocus: true });
  useEffect(() => { if (tasksOpen) missions.refetch(); }, [tasksOpen]);
  const claim = trpc.farm.claimMission.useMutation({
    onSuccess: (r) => showToast(`تمت إضافة ${r.amount} عملة مزرعة`, "success", { emoji: "🪙" }),
    onError: (e) => showToast(e.message, "error"),
    onSettled: () => Promise.all([utils.farm.missions.invalidate(), utils.farm.state.invalidate()]),
  });
  const m = missions.data;
  const second = !!m?.starterClaimed;
  const tasks: { t: string; ok: boolean; invite?: boolean }[] = second
    ? [
        { t: "قم بإطعام الحيوانات", ok: !!m?.fed },
        { t: `ادعُ 5 أشخاص يشتري كل منهم حيواناً (${m?.invites ?? 0}/5) — المكافأة: 1000 عملة`, ok: (m?.invites ?? 0) >= 5, invite: true },
        { t: "قم بزراعة المحاصيل في المزرعة", ok: !!m?.planted },
      ]
    : [
        { t: "اشترِ أول حيوان من المتجر", ok: !!m?.bought },
        { t: "امتلك حيواناً واحداً فقط", ok: !!m?.owns },
        { t: "اجمع أول منتج", ok: !!m?.collected },
      ];
  const done = tasks.filter((t) => t.ok).length;
  const claimKey = second ? "invite5" : "starter";
  const claimed = second && !!m?.inviteClaimed;
  const canClaim = !!m && !claimed && (second ? m.invites >= 5 : done === 3);
  const level = 1 + Math.floor(animals.length / 3);
  const prog = (animals.length % 3) / 3;
  const doCollect = (x: number, y: number, id: number) => { lastPos.current = { x: x * sc, y: y * sc }; collect.mutate({ productionId: id }); };

  // عناصر العالم مرتبة بالعمق
  const items = useMemo(() => {
    const out: React.ReactNode[] = [];
    CAT_KEYS.forEach((key) => {
      const c = CATS[key];
      const list = animals.filter((a) => a.animalType === key);
      list.forEach((a, i) => {
        // كل الحيوانات تظهر: ما زاد عن المواضع الأساسية يُزاح قليلاً
        const n = c.slots.length, row = Math.floor(i / n);
        const x = c.slots[i % n][0] + (row ? (row % 2 ? 45 : -40) * Math.ceil(row / 2) : 0);
        const y = c.slots[i % n][1] + (row ? (row % 2 ? -18 : 20) * Math.ceil(row / 2) : 0);
        const prod = pendingByAnimal.get(a.id);
        const w = c.w * sc, h = w * ((WORLD.aspect as any)[c.sprite] ?? 1);
        // حالة الإطعام: مؤقت صغير مضغوط مع إزاحة أفقية حسب الترتيب لتفادي التداخل
        const feedEnd = a.feedDeadline ? new Date(a.feedDeadline).getTime() : 0;
        const graceEnd = a.graceDeadline ? new Date(a.graceDeadline).getTime() : (feedEnd ? feedEnd + 30 * 60 * 1000 : 0);
        const feedRem = feedEnd > 0 ? feedEnd - now : 0;
        const graceRem = graceEnd > 0 ? graceEnd - now : 0;
        const isSick = !!a.isSick;
        const needsFeed = !isSick && feedRem <= 0;
        const inGrace = needsFeed && graceRem > 0;
        // إزاحة أفقية بسيطة لكل حيوان في نفس الحظيرة حتى لا تتراكب المؤقتات
        const badgeShiftX = ((i % 4) - Math.min(list.length - 1, 3) / 2) * 36;
        const badgeBase = {
          position: "absolute" as const,
          left: w / 2 - 28 + badgeShiftX,
          top: -22,
          zIndex: 10,
          borderRadius: 7,
          paddingHorizontal: 4,
          paddingVertical: 1,
          alignItems: "center" as const,
          minWidth: 56,
        };
        let statusBadge: React.ReactNode = null;
        if (isSick) {
          statusBadge = (
            <View style={{ ...badgeBase, backgroundColor: "rgba(255,255,255,0.95)", borderWidth: 1, borderColor: "#E57373" }}>
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#C62828" }}>🤒</Text>
            </View>
          );
        } else if (inGrace) {
          statusBadge = (
            <View style={{ ...badgeBase, backgroundColor: "rgba(255,243,224,0.97)", borderWidth: 1, borderColor: "#FF9800", minWidth: 62 }}>
              <Text style={{ fontSize: 8, fontWeight: "900", color: "#E65100" }}>🍽{fmtFeed(graceRem)}</Text>
            </View>
          );
        } else if (needsFeed) {
          statusBadge = (
            <View style={{ ...badgeBase, backgroundColor: "rgba(255,255,255,0.95)", borderWidth: 1, borderColor: "#EF5350" }}>
              <Text style={{ fontSize: 10, fontWeight: "800", color: "#C62828" }}>🍽</Text>
            </View>
          );
        } else if (feedRem > 0) {
          statusBadge = (
            <View style={{ ...badgeBase, backgroundColor: "rgba(232,245,233,0.95)", borderWidth: 1, borderColor: "#66BB6A", minWidth: 62 }}>
              <Text style={{ fontSize: 8, fontWeight: "900", color: "#2E7D32" }}>{fmtFeed(feedRem)}</Text>
            </View>
          );
        }
        const bubble = prod && !isSick ? <View style={{ position: "absolute", left: w / 2 - 15, top: -30 }}><Bob><Pressable onPress={() => doCollect(x, y - h * 0.9 / sc, prod.id)} hitSlop={10} style={s.bubble}><ProductArt type={prod.productType} size={24} /></Pressable></Bob></View> : null;
        const hungry = needsFeed ? (
          <View style={{ position: "absolute", left: w / 2 - 17 + badgeShiftX, top: prod ? -92 : -62, zIndex: 20 }}><Bob>
            <Pressable onPress={() => feed(a.id)} hitSlop={8} accessibilityLabel="إطعام الحيوان" style={[s.bubble, { width: 34, height: 34, borderRadius: 17, backgroundColor: "#FFF3C4" }]}><Text style={{ fontSize: 19 }}>🌾</Text></Pressable>
          </Bob></View>
        ) : null;
        const fed = !isSick && feedRem > 0;
        const fedAt = fed && a.lastFedAt ? new Date(a.lastFedAt).getTime() : 0;
        if (key === "bee") {
          if (hungry) out.push(<View key={`f${a.id}`} style={{ position: "absolute", left: x * sc - w / 2, top: (y - 40) * sc, width: w, zIndex: 9700 }}>{hungry}</View>);
          out.push(<FlyingBee key={`a${a.id}`} cx={x} cy={y - 40} sc={sc} seed={i + 1} />);
          if (prod && !isSick) out.push(<View key={`b${a.id}`} style={{ position: "absolute", left: x * sc - 15, top: (y - 120) * sc, zIndex: 9600 }}><Bob><Pressable onPress={() => doCollect(x, y - 120, prod.id)} hitSlop={10} style={s.bubble}><ProductArt type={prod.productType} size={24} /></Pressable></Bob></View>);
          if (statusBadge) out.push(<View key={`s${a.id}`} style={{ position: "absolute", left: x * sc - 24 + badgeShiftX, top: (y - 95) * sc, zIndex: 9601 }}>{statusBadge}</View>);
          return;
        }
        out.push(
          <View key={`a${a.id}`} style={{ position: "absolute", left: x * sc - w / 2, top: y * sc - h, width: w, height: h, zIndex: Math.round(y) }}>
            <WalkingAnimal type={key} w={w} h={h} sc={sc} home={[x, y]} area={c.area} seed={a.id + i} fed={fed} fedAt={fedAt} food={Math.min(1, feedRem / 36000000)} onPress={() => setOpenCat(key)}>
              {statusBadge}
              {hungry}
              {bubble}
            </WalkingAnimal>
          </View>,
        );
      });
      const [lx, ly] = c.label;
      out.push(
        <View key={`l${key}`} pointerEvents="box-none" style={{ position: "absolute", left: lx * sc - 70, top: ly * sc, width: 140, alignItems: "center", zIndex: 9000 }}>
          <Pressable onPress={() => { playAnimal(key); if (list.length === 0) router.push("/(tabs)/store"); else setOpenCat(key); }} hitSlop={6} style={[s.chip, { transform: [{ scale: chipScale }] }]}>
            <Text style={s.chipText} numberOfLines={1}>{c.name}</Text>
            {list.length === 0 ? <View style={s.chipPlus}><Text style={s.chipPlusText}>+</Text></View> : null}
          </Pressable>
        </View>,
      );
    });
    return out;
  }, [animals, pendingByAnimal, sc, chipScale, now, state.data]);

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={s.field} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}>
        <WorldCamera ref={camera} viewW={box.w} viewH={box.h} worldW={worldW} worldH={worldH} homeX={HOME.x / WW} homeY={HOME.y / WH}>
          <WorldGround sc={sc} />
          <PlotsLayer plots={plots} sc={sc} now={now} planting={planting} onPlotPress={onPlotPress} />
          {items}
          {floats.map((f) => <FloatText key={f.id} text={f.text} x={f.x} y={f.y} onDone={() => setFloats((l) => l.filter((q) => q.id !== f.id))} />)}
        </WorldCamera>

        {selPlot ? <PlotPanel plot={selPlot} now={now} u={u} onPlant={doPlant} onHarvest={doHarvestPlot} onClose={() => setSelPlotId(null)} /> : null}
        {planting ? (
          <View pointerEvents="box-none" style={{ position: "absolute", top: 70 * u, left: 0, right: 0, alignItems: "center" }}>
            <Pressable onPress={() => setPlanting(null)} style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(255,243,214,0.96)", borderColor: "#C8923A", borderWidth: 2, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Image source={CROP_ICON[planting]} style={{ width: 26, height: 26 }} resizeMode="contain" />
              <Text style={{ fontWeight: "900", color: INK }}>وضع الزراعة: {CROP_AR[planting]} — اضغط أرضاً فارغة</Text>
              <Text style={{ fontWeight: "900", color: "#C62828" }}>✕ إلغاء</Text>
            </Pressable>
          </View>
        ) : null}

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
                {/* الشريط العلوي: عملات | USDT | حيوانات — خانات أصغر متناسقة */}
                <Pill {...G} x0={475} x1={640} value="" />
                <At {...G} src={IMG.coin} x={442} y={14} w={58} h={60} />
                <Num {...G} cx={560} value={fmt(coins)} width={120} />
                <Plus {...G} src={IMG.plus} x={612} onPress={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
                {/* رصيد USDT */}
                <Pill {...G} x0={700} x1={870} value="" />
                <At {...G} src={IMG.usdt} x={676} y={28} w={52} h={52} />
                <Num {...G} cx={795} value={fmt(usdtBal)} width={110} />
                <Plus {...G} src={IMG.plus2} x={845} onPress={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
                {/* عدد الحيوانات */}
                <Pill {...G} x0={1065} x1={1200} value="" />
                <At {...G} src={IMG.token} x={1030} y={14} w={58} h={58} />
                <Num {...G} cx={1140} value={String(animals.length)} width={70} />
                <Plus {...G} src={IMG.plus3} x={1175} onPress={() => router.push("/(tabs)/store")} />
                {sickCount > 0 ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: X(720), top: Y(78), width: 200 * u, alignItems: "center" }}>
                    <Text style={{ fontSize: 16 * u, fontWeight: "900", color: "#C62828", backgroundColor: "rgba(255,255,255,0.85)", paddingHorizontal: 8 * u, borderRadius: 8 * u }}>🤒 مرضى: {sickCount} — ادعُ صديقاً للعلاج</Text>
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

                {/* العودة إلى المزرعة الرئيسية */}
                <Pressable onPress={() => camera.current?.home()} hitSlop={8} accessibilityLabel="العودة إلى المزرعة" style={({ pressed }) => ({ position: "absolute", left: X(42), top: Y(455), width: 84 * u, height: 84 * u, borderRadius: 42 * u, backgroundColor: "#FBEBC4", borderWidth: 4 * u, borderColor: "#B9772F", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }] })}>
                  <Text style={{ fontSize: 40 * u }}>🏠</Text>
                </Pressable>

                {/* يمين: أزرار جانبية */}
                <Btn {...G} k="sideGift" onPress={() => router.push("/referral")} />
                <Btn {...G} k="sideFriends" onPress={() => router.push("/referral")} />
                <Btn {...G} k="sideDeal" onPress={() => router.push("/lucky-wheel")} />

                {/* أسفل */}
                {/* أدوات الزراعة: زران ثابتان (مكوّنات خارج الرسم، لا تُعاد إنشاؤها مع المؤقت) */}
                <ToolBtn x={X(222)} y={Y(924 - 124)} w={122 * u} h={124 * u} u={u} icon={ICON_SEEDS} label="بذور" active={seedsOpen || !!planting} onPress={toggleSeeds} />
                <ToolBtn x={X(352)} y={Y(924 - 124)} w={122 * u} h={124 * u} u={u} icon={ICON_SICKLE} label="حصاد" badge={readyCount} onPress={harvestAll} />
                {seedsOpen ? <SeedPicker x={X(222)} y={Y(924 - 124 - 150)} u={u} planting={planting} onPick={pickSeed} /> : null}
                <Btn {...G} k="shop" onPress={() => router.push("/(tabs)/store")} />
                <Btn {...G} k="barn" onPress={() => setOpenCat("chicken")} />
                <Btn {...G} k="storage" onPress={() => router.push("/(tabs)/storage")} />
                <Btn {...G} k="wallet" onPress={() => router.push("/(tabs)/assets")} />
                <Btn {...G} k="basket" onPress={() => { lastPos.current = camera.current?.center() ?? { x: 0, y: 0 }; pending.forEach((p) => collect.mutate({ productionId: p.id })); }}
                  badge={pending.length ? <View style={[s.badge, { top: -6 * u, right: -6 * u, minWidth: 34 * u, height: 34 * u, borderRadius: 17 * u }]}><Text style={[s.badgeText, { fontSize: 20 * u }]}>{pending.length}</Text></View> : undefined} />
              </>
            );
          })()}
        </View>

        {/* ===== رسالة تدوير الجوال ===== */}
        {/* خطأ التحميل: شريط صغير يبقى حتى يزول الخطأ */}
        {state.error ? <View pointerEvents="none" style={s.loadError}><Text style={s.loadErrorText} numberOfLines={3}>تعذر تحميل المزرعة: {state.error.message}</Text></View> : null}
        <GameToasts toasts={toasts} onDone={dismissToast} top={planting ? 70 * u + 48 : Math.max(44, 108 * u)} />

        {portrait && mode === "ask" ? <RotatePrompt onStart={startLandscape} onContinue={() => setMode("portrait")} hint={rotateHint} /> : null}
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
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            {tasks.map((t) => (
              <Pressable key={t.t} disabled={!t.invite || t.ok} onPress={() => { setTasksOpen(false); router.push("/referral"); }} style={s.row}><View style={[s.check, t.ok && { backgroundColor: "#46C13A", borderColor: "#2E8F25" }]}><Text style={{ color: "#fff", fontWeight: "900" }}>{t.ok ? "✓" : ""}</Text></View><Text style={[s.rowTitle, { flex: 1 }]}>{t.t}</Text></Pressable>
            ))}
            <Pressable disabled={!canClaim || claim.isPending} onPress={() => claim.mutate({ mission: claimKey })} style={{ backgroundColor: canClaim ? "#46C13A" : "#C7C3B8", borderRadius: 14, paddingVertical: 10, alignItems: "center" }}>
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 15 }}>{claimed ? "تم استلام المكافأة ✓" : `استلم المكافأة (${second ? 1000 : 500} عملة مزرعة)`}</Text>
            </Pressable>
          </ScrollView>
        </View></View>
      </Modal>
    </ScreenContainer>
  );
}

const CREAM = "#F8E3B3", EDGE = "#D9A859", BROWN = "#7A4A1E";
const s = StyleSheet.create({
  loadError: { position: "absolute", bottom: 90, alignSelf: "center", maxWidth: 320, backgroundColor: "#FFF0E6", borderColor: "#D9603F", borderWidth: 2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, zIndex: 99999 },
  loadErrorText: { color: "#8E2F18", fontSize: 12, fontWeight: "900", textAlign: "center" },
  field: { flex: 1, backgroundColor: "#6DB83F", overflow: "hidden" },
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
});
