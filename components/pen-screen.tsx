/**
 * واجهة الحظائر (دجاج/أغنام/ماعز/أبقار/خنازير/نحل) بتصميم موحّد وألوان خاصة بكل نوع.
 *
 * البيانات والعمليات حقيقية وكما هي في المشروع (بلا تغيير في الأوقات أو الأرباح):
 *  - farm.state: الحيوانات (nextProductionAt) والإنتاج (productions) — الخادم هو المصدر.
 *  - farm.collect: يجمع إنتاجاً واحداً ويضيف قيمته إلى الرصيد (الخادم يرفض الجمع المتكرر).
 *  - wallet.balances: لعرض رصيد USDT في الشريط العلوي.
 *
 * التمرير: الجذر يملأ الشاشة ولا يتمرّر. الشريط العلوي والتبويبات والشريط السفلي خارج أي ScrollView،
 * وقائمة الحيوانات ScrollView وحيد بارتفاع محدود (flex:1).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { AnimalArt, ProductArt, Sprite, WORLD, type SpriteName } from "@/components/farm-art";

export type PenCat = "chicken" | "sheep" | "goat" | "cow" | "pig" | "bee";
const CAT_KEYS: PenCat[] = ["chicken", "sheep", "goat", "cow", "pig", "bee"];
const CATS = WORLD.cats as unknown as Record<PenCat, { name: string; sprite: string }>;

const BG = require("../assets/farm/world_land.jpg");
const IMG = {
  pill: require("../assets/farm/ui/pill_slice.png"),
  coin: require("../assets/farm/ui/coin.png"),
  star: require("../assets/farm/ui/star.png"),
  plus: require("../assets/farm/ui/plus.png"),
  usdt: require("../assets/farm/profile/usdt.png"),
  // عناصر مقصوصة من تصميم الحظيرة المرجعي (assets/farm/pen)
  close: require("../assets/farm/pen/close.png"),
  barnTitle: require("../assets/farm/pen/barn_title.png"),
  barnSmall: require("../assets/farm/pen/barn_small.png"),
  coopChicken: require("../assets/farm/pen/coop_chicken.png"),
  bag: require("../assets/farm/pen/bag.png"),
  clock: require("../assets/farm/pen/clock.png"),
  check: require("../assets/farm/pen/check.png"),
};

/** ألوان وصور كل نوع: الشعار/الزر/البطاقة، وصورة الحظيرة (الدجاج من التصميم، والباقي من أصول المزرعة). */
const THEME: Record<PenCat, { banner: string; bannerDark: string; btn: string; btnDark: string; card: string; cardEdge: string; tile: string; pen: SpriteName | null; productLabel: string }> = {
  chicken: { banner: "#C98238", bannerDark: "#8A5530", btn: "#46C13A", btnDark: "#2E8F25", card: "#FFF4D6", cardEdge: "#EBCF95", tile: "#9BD060", pen: null, productLabel: "البيض" },
  sheep:   { banner: "#6E9BC9", bannerDark: "#41678F", btn: "#4A9BE6", btnDark: "#2C6FB3", card: "#EEF5FF", cardEdge: "#BCD3EE", tile: "#A6D77A", pen: "shed", productLabel: "الحليب" },
  goat:    { banner: "#5FA36A", bannerDark: "#38703F", btn: "#2FB58A", btnDark: "#1D8564", card: "#EFF9EA", cardEdge: "#C3DFB4", tile: "#9ED46A", pen: "shed", productLabel: "الحليب" },
  cow:     { banner: "#A9703E", bannerDark: "#6F4322", btn: "#E58A2F", btnDark: "#B4641A", card: "#FFF1DE", cardEdge: "#E8C79B", tile: "#97CC5F", pen: "barn", productLabel: "الحليب" },
  pig:     { banner: "#D68A9C", bannerDark: "#A25468", btn: "#E55F86", btnDark: "#B63A60", card: "#FFEFF3", cardEdge: "#F0C3CF", tile: "#A3D56F", pen: "shed", productLabel: "المنتجات" },
  bee:     { banner: "#E0B23A", bannerDark: "#A87E12", btn: "#F0A91E", btnDark: "#BC7C06", card: "#FFF8D8", cardEdge: "#EFD888", tile: "#B1DA72", pen: "beehive", productLabel: "العسل" },
};

const INK = "#5A3A12";
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });
const short = (n: number) => (n >= 1e6 ? `${fmt(n / 1e6, 2)}M` : fmt(n, 2));
const pad2 = (n: number) => String(n).padStart(2, "0");
const hms = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${pad2(Math.floor(t / 3600))}:${pad2(Math.floor((t % 3600) / 60))}:${pad2(t % 60)}`; };
const tabName = (k: PenCat) => CATS[k].name.replace("حظيرة ", "").replace("منطقة ", "");

const webScroll = (axis: "x" | "y") => (Platform.OS === "web" ? ({ dataSet: { penScroll: axis } } as any) : {});
const webScrollStyle: any = Platform.OS === "web" ? { overscrollBehavior: "contain" } : null;

/** ويب: يمنع تمرير الصفحة نفسها ما دامت الحظيرة مفتوحة ويحبس التمرير داخل القائمة؛ يُزال عند الإغلاق. */
function useWebLock(active: boolean) {
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") return;
    const st = document.createElement("style");
    st.setAttribute("data-pen-lock", "1");
    st.textContent =
      "html,body{overflow:hidden!important;overscroll-behavior:none!important;height:100%!important}" +
      "[data-pen-scroll]{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}" +
      '[data-pen-scroll="y"]{touch-action:pan-y}[data-pen-scroll="x"]{touch-action:pan-x}';
    document.head.appendChild(st);
    return () => { st.remove(); };
  }, [active]);
}

function HudPill({ icon, value, width, onPlus }: { icon: any; value: string; width: number; onPlus?: () => void }) {
  return (
    <View style={[s.pill, { width }]}>
      <Image source={IMG.pill} resizeMode="stretch" style={StyleSheet.absoluteFill} />
      <Image source={icon} resizeMode="contain" style={s.pillIcon} />
      <Text style={s.pillText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {onPlus ? <Pressable onPress={onPlus} hitSlop={6} style={s.pillPlus}><Image source={IMG.plus} resizeMode="stretch" style={{ width: "100%", height: "100%" }} /></Pressable> : null}
    </View>
  );
}

type Props = { visible: boolean; cat: PenCat | null; onCat: (c: PenCat) => void; onClose: () => void; onStore: () => void; onTopUp?: () => void };

export function PenScreen({ visible, cat, onCat, onClose, onStore, onTopUp }: Props) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const utils = trpc.useUtils();
  useWebLock(visible);

  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user && visible, refetchInterval: visible ? 8000 : false, refetchOnWindowFocus: true });
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled: !!user && visible, refetchInterval: 30000 });

  const [box, setBox] = useState({ w: 800, h: 500 });
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  // مؤقت حقيقي: يتحدّث كل ثانية ما دامت الحظيرة مفتوحة
  useEffect(() => {
    if (!visible) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [visible]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);

  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (r: any) => {
      setToast({ ok: true, text: `تم جمع ${r.productName ?? "الإنتاج"} → المخزن` });
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
    },
    onError: (e) => setToast({ ok: false, text: `تعذر الجمع: ${e.message}` }),
  });
  const doCollect = (productionId: number) => {
    if (busy.has(productionId)) return;                      // منع الجمع مرتين من الواجهة (والخادم يرفض التكرار أيضاً)
    setBusy((b) => new Set(b).add(productionId));
    collect.mutate({ productionId }, { onSettled: () => setBusy((b) => { const n = new Set(b); n.delete(productionId); return n; }) });
  };

  const animals: any[] = state.data?.animals ?? [];
  const productions: any[] = state.data?.productions ?? [];
  const wallet = Number(state.data?.wallet ?? 0);
  const usdt = Number(state.data?.usdt ?? (balances.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const level = 1 + Math.floor(animals.length / 3);
  const progress = animals.length % 3;
  const pendingByAnimal = useMemo(() => new Map(productions.filter((p) => !p.collectedAt).map((p) => [p.animalId, p])), [productions]);
  const typeOfAnimal = useMemo(() => new Map(animals.map((a) => [a.id, a.animalType])), [animals]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; animals.forEach((a) => { c[a.animalType] = (c[a.animalType] ?? 0) + 1; }); return c; }, [animals]);

  const active: PenCat = cat ?? "chicken";
  const theme = THEME[active];
  const list = useMemo(() => animals.filter((a) => a.animalType === active), [animals, active]);
  const productLabel = list[0]?.productName ?? theme.productLabel;
  const collectedCount = useMemo(() => productions.filter((p) => p.collectedAt && typeOfAnimal.get(p.animalId) === active).length, [productions, typeOfAnimal, active]);
  const readyCount = list.filter((a) => pendingByAnimal.has(a.id)).length;

  // عند انتهاء مؤقت حيوان: اطلب من الخادم تحديث الحالة فوراً (الخادم هو من ينشئ الإنتاج بساعته)
  const asked = useRef(new Map<string, number>());
  useEffect(() => {
    if (!visible) return;
    for (const a of list) {
      if (pendingByAnimal.has(a.id)) continue;
      if (new Date(a.nextProductionAt).getTime() > now) continue;
      const key = `${a.id}:${a.nextProductionAt}`;
      if (now - (asked.current.get(key) ?? 0) < 5000) continue;
      asked.current.set(key, now);
      state.refetch();
      break;
    }
  }, [now, list, pendingByAnimal, visible]);

  /* ---- القياسات: التصميم المرجعي 1536×1024؛ k = نسبة التصغير ---- */
  const wide = box.w >= 600;
  const k = Math.max(0.36, Math.min(1.1, box.h / 1024, box.w / 1300));
  const f = (n: number, min: number) => Math.max(min, Math.round(n * k));
  const topH = Math.max(36, Math.min(56, Math.round(86 * k)));
  const bannerH = Math.max(52, Math.round(170 * k));
  const tabH = Math.max(36, Math.round(84 * k));
  const rowH = Math.max(86, Math.round(182 * k));
  const footH = Math.max(44, Math.round(104 * k));
  const showCoop = box.w >= 640;
  const pillW = Math.max(110, Math.min(200, Math.floor((box.w - 16 - 120) / 2.4)));
  const lvlBarW = box.w < 480 ? 54 : 78;
  const heroSize = Math.round(bannerH * 1.15);

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[s.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: Math.max(insets.bottom, 4) }]} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}>
        <Image source={BG} resizeMode="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,244,214,0.22)" }]} />

        {/* ===== شريط الرصيد (ثابت) ===== */}
        <View style={[s.hud, { height: topH }]}>
          <View style={[s.levelWrap, { height: topH }]}>
            <View style={[s.levelBar, { height: topH - 10, marginLeft: topH / 2, width: lvlBarW, paddingLeft: topH * 0.55 }]}>
              <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.max(14, (progress / 3) * 100)}%`, backgroundColor: "#34C4F9" }} />
              <Text style={s.levelBarText}>{progress} / 3</Text>
            </View>
            <View style={[s.levelStar, { width: topH + 6, height: topH + 6 }]}>
              <Image source={IMG.star} resizeMode="contain" style={StyleSheet.absoluteFill} />
              <Text style={s.levelNum}>{level}</Text>
            </View>
          </View>
          <HudPill icon={IMG.coin} value={fmt(wallet)} width={pillW} onPlus={onTopUp} />
          <HudPill icon={IMG.usdt} value={`₮ ${fmt(usdt)}`} width={pillW} onPlus={onTopUp} />
        </View>

        {/* ===== عنوان الحظيرة ===== */}
        <View style={[s.banner, { height: bannerH, backgroundColor: theme.banner, borderColor: theme.bannerDark, borderRadius: f(36, 14), marginTop: f(34, 12) }]}>
          <View style={[s.bannerShine, { borderRadius: f(30, 12) }]} />
          <Image source={IMG.barnTitle} resizeMode="contain" style={[s.barn, { width: Math.round(bannerH * 1.15), height: Math.round(bannerH * 1.15), top: -Math.round(bannerH * 0.3) }]} />
          <Text style={[s.bannerTitle, { fontSize: f(86, 20), textShadowColor: theme.bannerDark }]} numberOfLines={1} adjustsFontSizeToFit>{CATS[active].name}</Text>
          <View style={[s.hero, { right: f(130, 46), top: -Math.round(bannerH * 0.35), width: heroSize, height: heroSize }]} pointerEvents="none"><AnimalArt type={active} size={heroSize} /></View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="إغلاق" hitSlop={8} style={({ pressed }) => [s.closeBtn, { width: f(104, 36), height: f(104, 36), right: -f(22, 4), top: -f(20, 6) }, pressed && { transform: [{ scale: 0.92 }] }]}>
            <Image source={IMG.close} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
          </Pressable>
        </View>

        {/* ===== تبويبات الحظائر مع الأعداد (ثابتة، أفقية قابلة للتمرير عند الضيق) ===== */}
        <View style={{ height: tabH + 6, marginTop: f(10, 4) }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never" nestedScrollEnabled contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 8, gap: 8, alignItems: "flex-end" }} {...webScroll("x")}>
            {[...CAT_KEYS].reverse().map((key) => {
              const on = key === active;
              return (
                <Pressable key={key} onPress={() => onCat(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={({ pressed }) => [s.tab, { height: on ? tabH + 6 : tabH, borderTopLeftRadius: f(26, 12), borderTopRightRadius: f(26, 12), paddingHorizontal: f(22, 10) }, on ? s.tabOn : s.tabOff, pressed && { opacity: 0.9 }]}>
                  <Text style={[s.tabText, { fontSize: f(34, 12.5) }, on ? { color: INK } : { color: "#FFF1D0" }]} numberOfLines={1}>({counts[key] ?? 0}) {tabName(key)}</Text>
                  <View style={[s.tabIcon, { width: tabH * 0.78, height: tabH * 0.78, borderRadius: tabH }]}><Sprite name={CATS[key].sprite as SpriteName} size={Math.round(tabH * 0.62)} /></View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* ===== قائمة الحيوانات: التمرير الوحيد ===== */}
        <View style={[s.listWrap, { borderRadius: f(30, 12), borderColor: theme.cardEdge }]}>
          <ScrollView
            style={[{ flex: 1 }, webScrollStyle]}
            contentContainerStyle={{ padding: f(18, 8), gap: f(14, 8), paddingBottom: f(24, 12) }}
            showsVerticalScrollIndicator={Platform.OS === "web"}
            nestedScrollEnabled
            bounces={false}
            overScrollMode="never"
            {...webScroll("y")}
          >
            {state.error ? <View style={s.err}><Text style={s.errText}>تعذر تحميل البيانات: {String(state.error.message)}</Text></View> : null}
            {state.isLoading && !animals.length ? <View style={{ paddingVertical: 40 }}><ActivityIndicator size="large" color="#8A5530" /></View> : null}

            {!state.isLoading && list.length === 0 ? (
              <View style={s.empty}>
                <AnimalArt type={active} size={96} />
                <Text style={s.emptyTitle}>لا حيوانات هنا بعد</Text>
                <Pressable onPress={onStore} style={({ pressed }) => [s.btnGreen, { backgroundColor: theme.btn, borderColor: theme.btnDark }, pressed && { transform: [{ scale: 0.96 }] }]}><Text style={s.btnText}>الذهاب إلى المتجر</Text></Pressable>
              </View>
            ) : null}

            {list.map((a) => {
              const prod = pendingByAnimal.get(a.id);
              const rem = new Date(a.nextProductionAt).getTime() - now;
              const sick = !!a.isSick;
              const ready = !!prod && !sick;
              const inFlight = !!prod && busy.has(prod.id);
              const remH = Math.floor(Math.max(0, rem) / 3600000), remM = Math.floor((Math.max(0, rem) % 3600000) / 60000);
              // مؤقت الإطعام: من feedDeadline / graceDeadline
              const feedEnd = a.feedDeadline ? new Date(a.feedDeadline).getTime() : 0;
              const graceEnd = a.graceDeadline ? new Date(a.graceDeadline).getTime() : (feedEnd ? feedEnd + 30 * 60 * 1000 : 0);
              const feedRem = feedEnd > 0 ? feedEnd - now : 0;
              const graceRem = graceEnd > 0 ? graceEnd - now : 0;
              const needsFeed = !sick && feedRem <= 0;
              const inGrace = needsFeed && graceRem > 0;
              return (
                <View key={a.id} style={[s.row, { minHeight: rowH, borderRadius: f(30, 14), backgroundColor: theme.card, borderColor: sick ? "#E57373" : inGrace ? "#FF9800" : theme.cardEdge, paddingHorizontal: f(18, 8), gap: f(14, 6) }]}>
                  {/* حالة الإنتاج / الإطعام (يسار) */}
                  <View style={[s.status, sick ? { backgroundColor: "#FFCDD2" } : inGrace ? { backgroundColor: "#FFE0B2" } : ready ? s.statusReady : s.statusBusy, { minWidth: f(180, 78), paddingVertical: f(10, 5), borderRadius: f(22, 10) }]}>
                    {sick ? (
                      <Text style={[s.statusText, { fontSize: f(28, 12), color: "#C62828" }]}>🤒 مريض</Text>
                    ) : inGrace ? (
                      <>
                        <Text style={[s.statusLabel, { fontSize: f(24, 10), color: "#E65100" }]}>🍽️ أطعم الآن</Text>
                        <View style={s.timerRow}><Image source={IMG.clock} resizeMode="contain" style={{ width: f(30, 13), height: f(30, 13) }} /><Text style={[s.statusText, { fontSize: f(30, 12), color: "#E65100" }]}>{hms(graceRem)}</Text></View>
                      </>
                    ) : needsFeed ? (
                      <Text style={[s.statusText, { fontSize: f(26, 11), color: "#C62828" }]}>🍽️ جائع</Text>
                    ) : ready ? (
                      <Text style={[s.statusText, { fontSize: f(32, 13), color: "#6B6B6B" }]}>جاهزة</Text>
                    ) : (
                      <>
                        <Text style={[s.statusLabel, { fontSize: f(26, 10.5) }]}>قيد الإنتاج</Text>
                        <View style={s.timerRow}><Image source={IMG.clock} resizeMode="contain" style={{ width: f(30, 13), height: f(30, 13) }} /><Text style={[s.statusText, { fontSize: f(32, 13) }]}>{hms(rem)}</Text></View>
                      </>
                    )}
                  </View>

                  {/* صورة الحظيرة */}
                  {showCoop ? (
                    <View style={{ width: f(300, 120), height: f(170, 70), alignItems: "center", justifyContent: "center" }}>
                      {theme.pen ? (
                        <View style={[s.tile, { backgroundColor: theme.tile }]}><Sprite name={theme.pen} size={f(140, 56)} /></View>
                      ) : <Image source={IMG.coopChicken} resizeMode="contain" style={{ width: "100%", height: "100%" }} />}
                    </View>
                  ) : null}

                  {/* الاسم وحالة الإطعام */}
                  <View style={{ flex: 1, alignItems: "center", gap: f(8, 3) }}>
                    <Text style={[s.rowTitle, { fontSize: f(36, 14) }]} numberOfLines={2}>{a.displayName} #{a.id}</Text>
                    {sick ? (
                      <View style={s.metaRow}><Text style={[s.metaText, { fontSize: f(24, 11), color: "#C62828" }]}>ادعُ صديقاً يشتري حيواناً للعلاج</Text></View>
                    ) : inGrace ? (
                      <View style={s.metaRow}><Text style={[s.metaText, { fontSize: f(24, 11), color: "#E65100" }]} numberOfLines={1}>مهلة {hms(graceRem)} قبل المرض — أطعم من المخزن</Text></View>
                    ) : needsFeed ? (
                      <View style={s.metaRow}><Text style={[s.metaText, { fontSize: f(26, 11), color: "#C62828" }]}>أطعم من المخزن فوراً</Text></View>
                    ) : ready ? (
                      <View style={s.metaRow}><Text style={[s.metaText, { fontSize: f(26, 11), color: "#2E8F25" }]}>جاهزة للجمع</Text><Image source={IMG.check} resizeMode="contain" style={{ width: f(36, 15), height: f(36, 15) }} /></View>
                    ) : (
                      <View style={s.metaRow}>
                        <Text style={[s.metaText, { fontSize: f(24, 10.5) }]} numberOfLines={1}>
                          {feedRem > 0 ? `إطعام بعد ${hms(feedRem)}` : rem > 0 ? `إنتاج بعد ${remH}س ${remM}د` : "جارٍ التحديث…"}
                        </Text>
                        <Image source={IMG.clock} resizeMode="contain" style={{ width: f(30, 13), height: f(30, 13) }} />
                      </View>
                    )}
                  </View>

                  {/* صورة الحيوان */}
                  <View style={{ width: f(150, 50), alignItems: "center" }}><AnimalArt type={active} size={f(150, 50)} /></View>

                  {/* زر الجمع (يمين) */}
                  <Pressable
                    disabled={!ready || inFlight}
                    onPress={() => prod && doCollect(prod.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`جمع ${a.productName}`}
                    style={({ pressed }) => [s.collect, { backgroundColor: theme.btn, borderColor: theme.btnDark, minHeight: f(110, 44), minWidth: f(260, 104), borderRadius: f(26, 12), paddingHorizontal: f(14, 6) }, !ready && { opacity: 0.45 }, pressed && ready && { transform: [{ scale: 0.96 }] }]}
                  >
                    {inFlight ? <ActivityIndicator color="#fff" /> : (
                      <>
                        <View style={{ flex: 1, alignItems: "center" }}>
                          <Text style={[s.collectText, { fontSize: f(34, 13) }]} numberOfLines={1} adjustsFontSizeToFit>جمع {a.productName}</Text>
                          {prod ? <Text style={[s.collectSub, { fontSize: f(22, 10) }]} numberOfLines={1}>→ المخزن</Text> : null}
                        </View>
                        <Image source={IMG.bag} resizeMode="contain" style={{ width: f(80, 28), height: f(80, 28) }} />
                      </>
                    )}
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </View>

        {toast ? <View pointerEvents="none" style={[s.toast, { backgroundColor: toast.ok ? "#2E8F25" : "#B3261E", bottom: footH + 18 }]}><Text style={s.toastText}>{toast.text}</Text></View> : null}

        {/* ===== الشريط السفلي (ثابت): العودة + إجمالي الإنتاج المجموع ===== */}
        <View style={[s.footer, { height: footH }]}>
          <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [s.back, { borderRadius: f(36, 14), paddingHorizontal: f(24, 10) }, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Text style={[s.backText, { fontSize: f(44, 14) }]} numberOfLines={1} adjustsFontSizeToFit>العودة إلى المزرعة</Text>
            <Image source={IMG.barnSmall} resizeMode="contain" style={{ width: f(100, 34), height: f(88, 30) }} />
          </Pressable>
          <View style={[s.total, { borderRadius: f(36, 14), paddingHorizontal: f(22, 8) }]}>
            <ProductArt type={list[0]?.productType ?? "egg"} size={f(70, 24)} />
            <View style={s.totalBadge}><Text style={[s.totalText, { fontSize: f(34, 12.5) }]} numberOfLines={1}>إجمالي {productLabel}: {fmt(collectedCount, 0)}</Text></View>
            {readyCount > 0 && wide ? <Text style={[s.readyText, { fontSize: f(26, 10.5) }]}>جاهز: {readyCount}</Text> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const rtl = { writingDirection: "rtl" as const };
const s = StyleSheet.create({
  /* direction: ltr يثبّت ترتيب التخطيط كما في التصميم المرجعي؛ النصوص العربية تبقى RTL */
  root: { flex: 1, overflow: "hidden", backgroundColor: "#7DBB4A", direction: "ltr" },
  hud: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingTop: 4 },
  levelWrap: { flexDirection: "row", alignItems: "center" },
  levelBar: { borderRadius: 14, backgroundColor: "#C7C3B8", borderWidth: 2, borderColor: "#EEF0E8", overflow: "hidden", justifyContent: "center" },
  levelBarText: { textAlign: "center", fontSize: 12, fontWeight: "900", color: "#fff", textShadowColor: "rgba(60,70,80,0.9)", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  levelStar: { position: "absolute", left: 0, alignItems: "center", justifyContent: "center" },
  levelNum: { fontSize: 18, fontWeight: "900", color: "#fff", textShadowColor: "#1D5FA8", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1.5 } },
  pill: { height: 34, borderRadius: 17, overflow: "hidden", borderWidth: 1.5, borderColor: "#B98A45", flexDirection: "row", alignItems: "center", paddingLeft: 32, paddingRight: 32 },
  pillIcon: { position: "absolute", left: 2, top: 1, width: 30, height: 30 },
  pillText: { flex: 1, textAlign: "center", fontSize: 15, fontWeight: "900", color: "#6B4423" },
  pillPlus: { position: "absolute", right: 2, top: 2, width: 28, height: 28 },

  banner: { marginHorizontal: 18, borderWidth: 4, justifyContent: "center", alignItems: "center", zIndex: 5 },
  bannerShine: { position: "absolute", left: 6, right: 6, top: 5, height: "38%", backgroundColor: "rgba(255,255,255,0.16)" },
  barn: { position: "absolute", left: 10 },
  hero: { position: "absolute" },
  bannerTitle: { color: "#fff", fontWeight: "900", textAlign: "center", maxWidth: "52%", textShadowRadius: 5, textShadowOffset: { width: 0, height: 3 }, ...rtl },
  closeBtn: { position: "absolute" },

  tab: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 3, borderBottomWidth: 0 },
  tabOff: { backgroundColor: "#B8773E", borderColor: "#7A4A1E" },
  tabOn: { backgroundColor: "#FFF3D6", borderColor: "#D9A859" },
  tabText: { fontWeight: "900", ...rtl },
  tabIcon: { backgroundColor: "#8A5530", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#E8C98A" },

  listWrap: { flex: 1, marginHorizontal: 10, backgroundColor: "rgba(255,243,210,0.88)", borderWidth: 3, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", borderWidth: 2.5, borderBottomWidth: 5 },
  status: { alignItems: "center", justifyContent: "center", paddingHorizontal: 10, gap: 2, borderWidth: 2, borderBottomWidth: 4 },
  statusBusy: { backgroundColor: "#4DBA3E", borderColor: "#2E8F25" },
  statusReady: { backgroundColor: "#D9D9D9", borderColor: "#B5B5B5" },
  statusLabel: { color: "#fff", fontWeight: "900", ...rtl },
  timerRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  statusText: { color: "#fff", fontWeight: "900", fontVariant: ["tabular-nums"] },
  tile: { width: "86%", height: "100%", borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#6FA23C" },
  rowTitle: { fontWeight: "900", color: "#3F2C10", textAlign: "center", ...rtl },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontWeight: "800", color: "#7A6A4A", ...rtl },
  collect: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 2, borderBottomWidth: 5 },
  collectText: { color: "#fff", fontWeight: "900", textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 }, ...rtl },
  collectSub: { color: "#FFF8D8", fontWeight: "800", ...rtl },

  empty: { alignItems: "center", gap: 8, paddingVertical: 30 },
  emptyTitle: { fontSize: 18, fontWeight: "900", color: "#5C3719", ...rtl },
  btnGreen: { borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, paddingHorizontal: 22, paddingVertical: 9 },
  btnText: { color: "#fff", fontWeight: "900", fontSize: 14, ...rtl },
  err: { backgroundColor: "#FDE8E4", borderColor: "#E5352B", borderWidth: 1.5, borderRadius: 12, padding: 10 },
  errText: { color: "#8E1F18", fontSize: 12, fontWeight: "800", textAlign: "right", ...rtl },

  toast: { position: "absolute", alignSelf: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, zIndex: 50 },
  toastText: { color: "#fff", fontWeight: "900", fontSize: 13, ...rtl },

  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 12, marginTop: 6 },
  back: { flex: 1, maxWidth: 520, height: "88%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#D98C2F", borderWidth: 4, borderColor: "#A8641A" },
  backText: { flexShrink: 1, color: "#fff", fontWeight: "900", textShadowColor: "#7A4A1E", textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 }, ...rtl },
  total: { flex: 1, maxWidth: 520, height: "88%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#D98C2F", borderWidth: 4, borderColor: "#A8641A" },
  totalBadge: { backgroundColor: "rgba(92,55,25,0.55)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4, flexShrink: 1 },
  totalText: { color: "#FFF1D0", fontWeight: "900", ...rtl },
  readyText: { color: "#FFF1D0", fontWeight: "900", ...rtl },
});
