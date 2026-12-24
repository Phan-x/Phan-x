/**
 * المخزن (إعادة تصميم كاملة بعناصر مقصوصة من التصميم المرجعي: assets/farm/storage).
 *
 * البيانات حقيقية فقط (farm.state) — لا توجد كميات تجريبية:
 *  - المنتجات المصنّعة: ما جمعه اللاعب من الحيوانات ولم يبعه بعد (collectedAt موجود و soldAt فارغ).
 *    الكمية = عدد القطع في المخزن. الجمع يضيف المنتج للمخزن فقط دون عملات؛ البيع يخصم من المخزن ويضيف العملات.
 *    تتحدث تلقائياً (إعادة جلب كل 15 ثانية + عند التركيز + فور أي جمع/بيع لأنها تُبطل farm.state).
 *  - المحاصيل / العناصر / الديكور / الأدوات: لا يوجد لها جدول ولا نقاط نهاية في الخادم بعد، فتعرض «قريباً».
 *
 * التمرير: الجذر ثابت (overflow hidden)، الشريط العلوي والعنوان والتبويبات وشريط الإجمالي خارج أي ScrollView،
 * وقائمة المنتجات ScrollView وحيد بارتفاع محدود. لا يوجد شريط تبويبات سفلي (مخفي في _layout).
 */
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { ProductArt } from "@/components/farm-art";

const BG = require("../../assets/farm/world_land.jpg");
const IMG = {
  pill: require("../../assets/farm/ui/pill_slice.png"),
  coin: require("../../assets/farm/ui/coin.png"),
  star: require("../../assets/farm/ui/star.png"),
  plus: require("../../assets/farm/ui/plus.png"),
  usdt: require("../../assets/farm/profile/usdt.png"),
  chest: require("../../assets/farm/storage/chest.png"),
  close: require("../../assets/farm/storage/close.png"),
  crate: require("../../assets/farm/storage/crate.png"),
  wheat: require("../../assets/farm/storage/wheat.png"),
  corn: require("../../assets/farm/storage/corn.png"),
  tomato: require("../../assets/farm/storage/tomato.png"),
  potato: require("../../assets/farm/storage/potato.png"),
  lettuce: require("../../assets/farm/storage/lettuce.png"),
  tabs: {
    crops: require("../../assets/farm/storage/tab_crops.png"),
    products: require("../../assets/farm/storage/tab_products.png"),
    items: require("../../assets/farm/storage/tab_items.png"),
    decor: require("../../assets/farm/storage/tab_decor.png"),
    tools: require("../../assets/farm/storage/tab_tools.png"),
  },
};

type TabKey = "crops" | "products" | "items" | "decor" | "tools";
const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: "crops", label: "المحاصيل", hint: "المحاصيل" },
  { key: "products", label: "المنتجات المصنّعة", hint: "" },
  { key: "items", label: "العناصر", hint: "العناصر" },
  { key: "decor", label: "الديكور", hint: "الديكور" },
  { key: "tools", label: "الأدوات", hint: "الأدوات" },
];
const C = { wood: "#8A5530", woodDark: "#5C3719", woodMid: "#B87A3F", plank: "#D9A25F", cream: "#FFF3D2", edge: "#E8C98A", ink: "#5A3A12", green: "#46C13A", greenDark: "#2E8F25" };

const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });
const short = (n: number) => (n >= 1e6 ? `${fmt(n / 1e6, 2)}M` : fmt(n, 2));

const webScroll = (axis: "x" | "y") => (Platform.OS === "web" ? ({ dataSet: { stScroll: axis } } as any) : {});
const webScrollStyle: any = Platform.OS === "web" ? { overscrollBehavior: "contain" } : null;
const webRoot: any = Platform.OS === "web" ? { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, height: "100dvh", zIndex: 50 } : null;

/** ويب: يمنع تمرير الصفحة نفسها ما دام المخزن مفتوحاً ويحبس التمرير داخل منطقته؛ يُزال عند المغادرة. */
function useWebLock() {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "web" || typeof document === "undefined") return;
      const st = document.createElement("style");
      st.setAttribute("data-st-lock", "1");
      st.textContent =
        "html,body{overflow:hidden!important;overscroll-behavior:none!important;height:100%!important}" +
        "[data-st-scroll]{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}" +
        '[data-st-scroll="y"]{touch-action:pan-y}[data-st-scroll="x"]{touch-action:pan-x}';
      document.head.appendChild(st);
      return () => { st.remove(); };
    }, []),
  );
}

function HudPill({ icon, value, width, onPlus }: { icon: any; value: string; width: number; onPlus: () => void }) {
  return (
    <View style={[s.pill, { width }]}>
      <Image source={IMG.pill} resizeMode="stretch" style={StyleSheet.absoluteFill} />
      <Image source={icon} resizeMode="contain" style={s.pillIcon} />
      <Text style={s.pillText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Pressable onPress={onPlus} hitSlop={6} style={s.pillPlus}><Image source={IMG.plus} resizeMode="stretch" style={{ width: "100%", height: "100%" }} /></Pressable>
    </View>
  );
}

export default function FarmStorage() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useWebLock();

  const utils = trpc.useUtils();
  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 15000, refetchOnWindowFocus: true });
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });
  const sell = trpc.farm.sell.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
    },
  });
  const plant = trpc.farm.plantCrop.useMutation({ onSuccess: () => utils.farm.state.invalidate() });
  const harvest = trpc.farm.harvestCrop.useMutation({ onSuccess: () => utils.farm.state.invalidate() });
  const feed = trpc.farm.feedAnimal.useMutation({ onSuccess: () => utils.farm.state.invalidate() });

  const [tab, setTab] = useState<TabKey>("products");
  const [box, setBox] = useState({ w: 800, h: 500 });
  const [feedAnimalId, setFeedAnimalId] = useState<number | null>(null);

  const animals: any[] = state.data?.animals ?? [];
  const rows: any[] = state.data?.productions ?? [];
  const cropStock: any[] = state.data?.crops?.stock ?? [];
  const cropFields: any[] = state.data?.crops?.fields ?? [];
  const wallet = Number(state.data?.wallet ?? 0);
  const usdt = Number(state.data?.usdt ?? (balances.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const level = 1 + Math.floor(animals.length / 3);
  const progress = animals.length % 3;

  // في المخزن: مجمّع ولم يُبع بعد
  const inStorage = useMemo(() => rows.filter((p) => p.collectedAt && !p.soldAt), [rows]);
  const ready = useMemo(() => rows.filter((p) => !p.collectedAt), [rows]);
  // المخزون الحقيقي: عدد القطع غير المبيعة لكل نوع
  const stock = useMemo(() => {
    const m = new Map<string, { type: string; name: string; qty: number; value: number; ready: number }>();
    for (const p of rows) {
      const e = m.get(p.productType) ?? { type: p.productType, name: p.productName, qty: 0, value: 0, ready: 0 };
      if (p.collectedAt && !p.soldAt) {
        e.qty += 1;
        e.value += Number(p.amount);
      } else if (!p.collectedAt) {
        e.ready += 1;
      }
      m.set(p.productType, e);
    }
    return [...m.values()].filter((e) => e.qty > 0 || e.ready > 0).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
  }, [rows]);
  const total = inStorage.length;

  const doSell = (productType: string, quantity: number) => {
    if (quantity < 1 || sell.isPending) return;
    sell.mutate({ productType, quantity });
  };

  /* ---- القياسات: التصميم المرجعي 1672×941 ---- */
  const wide = box.w >= 600;
  const k = wide ? Math.max(0.36, Math.min(1.1, box.h / 941, box.w / 1400)) : 0.5;
  const f = (n: number, min: number) => Math.max(min, Math.round(n * k));
  const topH = Math.max(36, Math.min(56, Math.round(86 * k)));
  const headH = Math.max(60, Math.round(165 * k));
  const tabH = Math.max(40, Math.round(88 * k));
  const footH = Math.max(40, Math.round(84 * k));
  const closeS = Math.max(36, Math.round(96 * k));
  const pillW = Math.max(96, Math.min(180, Math.floor((box.w - 16 - 130 - closeS) / 2.5)));
  const lvlBarW = box.w < 480 ? 54 : 78;

  const [paneW, setPaneW] = useState(0);
  const gap = f(22, 8), pad = f(26, 10);
  const inner = Math.max(0, paneW - 6 - (Platform.OS === "web" ? 16 : 0) - pad * 2);
  const minCard = wide ? Math.max(120, Math.round(250 * k)) : 130;
  const cols = Math.max(1, Math.min(5, Math.floor((inner + gap) / (minCard + gap))));
  const cardW = Math.max(110, Math.floor((inner - gap * (cols - 1)) / cols) - 1);
  const c = Math.min(1.1, cardW / 255);
  const cf = (n: number, min: number) => Math.max(min, Math.round(n * c));
  const art = cf(200, 64);

  const cur = TABS.find((t) => t.key === tab)!;
  const loading = state.isLoading && !rows.length;

  return (
    <View
      style={[s.root, webRoot, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: Math.max(insets.bottom, 4) }]}
      onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}
    >
      {/* خلفية ريفية ثابتة (خارج أي ScrollView) */}
      <Image source={BG} resizeMode="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,244,214,0.16)" }]} />

      {/* ===== الرصيد والمستوى (ثابت) + زر الإغلاق ===== */}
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
        <HudPill icon={IMG.coin} value={fmt(wallet)} width={pillW} onPlus={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
        <View style={[s.pill, { width: Math.max(pillW, 130) }]}>
          <Image source={IMG.pill} resizeMode="stretch" style={StyleSheet.absoluteFill} />
          <Image source={IMG.usdt} resizeMode="contain" style={{ width: 28, height: 28, marginLeft: 2 }} />
          <Text style={s.pillText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{fmt(usdt)}</Text>
          <Pressable onPress={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} hitSlop={6} style={s.pillPlus}><Image source={IMG.plus} resizeMode="stretch" style={{ width: "100%", height: "100%" }} /></Pressable>
        </View>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.replace("/(tabs)")} accessibilityRole="button" accessibilityLabel="إغلاق المخزن والعودة إلى المزرعة" hitSlop={8} style={({ pressed }) => [{ width: closeS, height: closeS, marginTop: 4 }, pressed && { transform: [{ scale: 0.92 }] }]}>
          <Image source={IMG.close} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
        </Pressable>
      </View>

      {/* ===== عنوان «المخزن» (ثابت) ===== */}
      <View style={[s.head, { height: headH }]}>
        <View style={[s.plank, { borderRadius: f(36, 14), marginLeft: Math.round(headH * 0.9) }]}>
          <View style={[s.plankShine, { borderRadius: f(30, 12) }]} />
          <Text style={[s.plankText, { fontSize: f(120, 26) }]} numberOfLines={1} adjustsFontSizeToFit>المخزن</Text>
        </View>
        <Image source={IMG.chest} resizeMode="contain" style={[s.chest, { width: Math.round(headH * 1.15), height: Math.round(headH * 1.1) }]} />
        {wide && box.w >= 820 ? (
          <View style={[s.note, { width: Math.round(380 * k), borderRadius: f(18, 10) }]}>
            <Text style={[s.noteText, { fontSize: f(26, 10.5) }]} numberOfLines={2}>رفوف منتجات مزرعتك وسجل الجمع</Text>
          </View>
        ) : null}
      </View>

      {/* ===== الإطار الخشبي: تبويبات + قائمة المنتجات ===== */}
      <View style={[s.frame, { borderRadius: f(40, 16) }]}>
        <View style={{ height: tabH + 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never" nestedScrollEnabled contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: f(14, 6), paddingHorizontal: 10, alignItems: "center" }} {...webScroll("x")}>
            {[...TABS].reverse().map((t) => {
              const on = t.key === tab;
              return (
                <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={({ pressed }) => [s.tab, { height: tabH, borderRadius: f(24, 12), paddingHorizontal: f(22, 10) }, on ? s.tabOn : s.tabOff, pressed && { opacity: 0.9 }]}>
                  <Text style={[s.tabText, { fontSize: f(34, 12.5) }, on ? { color: "#fff" } : { color: C.ink }]} numberOfLines={1}>{t.label}</Text>
                  <Image source={IMG.tabs[t.key]} resizeMode="contain" style={{ width: f(60, 24), height: f(60, 24) }} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={[s.pane, { borderRadius: f(30, 12) }]} onLayout={(e) => setPaneW(e.nativeEvent.layout.width)}>
          <ScrollView
            key={tab}
            style={[{ flex: 1 }, webScrollStyle]}
            contentContainerStyle={{ padding: pad, paddingBottom: f(30, 16), gap: f(26, 12) }}
            showsVerticalScrollIndicator={Platform.OS === "web"}
            nestedScrollEnabled
            bounces={false}
            overScrollMode="never"
            {...webScroll("y")}
          >
            {state.error ? <View style={s.err}><Text style={s.errText}>تعذر تحميل المخزن: {String(state.error.message)}</Text></View> : null}
            {loading ? <View style={{ paddingVertical: 40 }}><ActivityIndicator size="large" color={C.woodDark} /></View> : null}

            {tab === "products" && !loading ? (
              stock.length ? (
                <>
                  <View style={[s.grid, { gap }]}>
                    {stock.map((it) => (
                      <View key={it.type} style={[s.card, { width: cardW, borderRadius: cf(30, 14), padding: cf(12, 8), gap: cf(6, 3) }]}>
                        <Text style={[s.cardName, { fontSize: cf(32, 13) }]} numberOfLines={1}>{it.name}</Text>
                        <View style={[s.circle, { width: art + cf(30, 10), height: art + cf(30, 10), borderRadius: art }]}><ProductArt type={it.type} size={art} /></View>
                        <View style={[s.qty, { borderRadius: cf(20, 10), paddingHorizontal: cf(24, 10) }]}><Text style={[s.qtyText, { fontSize: cf(32, 14) }]}>{fmt(it.qty, 0)}</Text></View>
                        <Text style={[s.cardSub, { fontSize: cf(21, 10) }]} numberOfLines={1}>
                          {it.qty > 0 ? `قيمة المخزن: ${fmt(it.value)} عملة` : it.ready > 0 ? `جاهز للجمع: ${it.ready}` : ""}
                        </Text>
                        {it.qty > 0 ? (
                          <Pressable
                            onPress={() => doSell(it.type, it.qty)}
                            disabled={sell.isPending}
                            style={({ pressed }) => [
                              s.sellBtn,
                              { borderRadius: cf(16, 8), paddingVertical: cf(10, 6), opacity: sell.isPending ? 0.6 : pressed ? 0.85 : 1 },
                            ]}
                          >
                            <Text style={[s.sellBtnText, { fontSize: cf(26, 12) }]}>
                              {sell.isPending ? "جاري البيع..." : `بيع الكل (+${fmt(it.value)} عملة)`}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>

                  <Text style={[s.logTitle, { fontSize: f(36, 15) }]}>سجل الإنتاج</Text>
                  <View style={{ gap: f(10, 6) }}>
                    {rows.slice(0, 40).map((p) => (
                      <View key={p.id} style={[s.logRow, { borderRadius: f(20, 10) }]}>
                        <ProductArt type={p.productType} size={f(54, 28)} />
                        <View style={{ flex: 1 }}>
                          <Text style={[s.logName, { fontSize: f(28, 12.5) }]}>{p.productName}</Text>
                          <Text style={[s.logMeta, { fontSize: f(22, 10) }]}>{new Date(p.producedAt).toLocaleString("ar")}</Text>
                        </View>
                        <View style={{ alignItems: "flex-end" }}>
                          <Text style={[s.logVal, { fontSize: f(28, 12.5) }]}>{Number(p.amount).toFixed(2)}</Text>
                          <Text style={[s.logStatus, { fontSize: f(22, 10) }, !p.collectedAt ? { color: "#287B3B", fontWeight: "900" } : p.soldAt ? { color: "#8A5530" } : null]}>
                            {p.soldAt ? "تم البيع" : p.collectedAt ? "في المخزن" : "جاهز للجمع"}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <View style={s.empty}>
                  <Image source={IMG.crate} resizeMode="contain" style={{ width: 80, height: 80 }} />
                  <Text style={s.emptyTitle}>المخزن فارغ</Text>
                  <Text style={s.emptyText}>ستظهر هنا المنتجات التي تجمعها من الحظائر.</Text>
                </View>
              )
            ) : null}

            {tab === "crops" && !loading ? (
              <View style={{ gap: f(16, 10) }}>
                <Text style={[s.logTitle, { fontSize: f(32, 14) }]}>الحقول (دورة 10 ساعات)</Text>
                <View style={[s.grid, { gap }]}>
                  {cropFields.map((field: any) => {
                    const src = (IMG as any)[field.cropType] ?? IMG.wheat;
                    const busy = plant.isPending || harvest.isPending;
                    return (
                      <View key={field.cropType} style={[s.card, { width: cardW, borderRadius: cf(30, 14), padding: cf(12, 8), gap: cf(6, 3) }]}>
                        <Text style={[s.cardName, { fontSize: cf(28, 12) }]} numberOfLines={1}>{field.cropName}</Text>
                        <Image source={src} resizeMode="contain" style={{ width: art * 0.7, height: art * 0.7 }} />
                        <Text style={[s.cardSub, { fontSize: cf(20, 10) }]}>
                          {field.status === "ready" ? "جاهز للحصاد!" : field.status === "growing" ? `ينمو…` : "حقل فارغ"}
                        </Text>
                        {field.status === "empty" ? (
                          <Pressable disabled={busy} onPress={() => plant.mutate({ cropType: field.cropType })} style={[s.sellBtn, { borderRadius: cf(16, 8), paddingVertical: cf(10, 6), opacity: busy ? 0.6 : 1 }]}>
                            <Text style={[s.sellBtnText, { fontSize: cf(24, 11) }]}>زراعة</Text>
                          </Pressable>
                        ) : null}
                        {field.status === "ready" ? (
                          <Pressable disabled={busy} onPress={() => harvest.mutate({ cropType: field.cropType })} style={[s.sellBtn, { borderRadius: cf(16, 8), paddingVertical: cf(10, 6), backgroundColor: "#E58A2F", borderColor: "#B4641A", opacity: busy ? 0.6 : 1 }]}>
                            <Text style={[s.sellBtnText, { fontSize: cf(24, 11) }]}>حصاد (+{state.data?.crops?.harvestYield ?? 3})</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={[s.logTitle, { fontSize: f(32, 14) }]}>مخزون الطعام (لإطعام الحيوانات)</Text>
                <View style={[s.grid, { gap }]}>
                  {cropStock.map((c: any) => {
                    const src = (IMG as any)[c.cropType] ?? IMG.wheat;
                    return (
                      <View key={c.cropType} style={[s.card, { width: cardW, borderRadius: cf(30, 14), padding: cf(12, 8), gap: cf(4, 2) }]}>
                        <Text style={[s.cardName, { fontSize: cf(28, 12) }]}>{c.cropName}</Text>
                        <Image source={src} resizeMode="contain" style={{ width: art * 0.55, height: art * 0.55 }} />
                        <View style={[s.qty, { borderRadius: cf(20, 10), paddingHorizontal: cf(20, 8) }]}><Text style={[s.qtyText, { fontSize: cf(28, 13) }]}>{c.quantity}</Text></View>
                      </View>
                    );
                  })}
                </View>
                <Text style={[s.logTitle, { fontSize: f(32, 14) }]}>إطعام الحيوانات</Text>
                <Text style={[s.cardSub, { fontSize: f(22, 11), textAlign: "right" }]}>اختر حيواناً ثم نوع الطعام. المريض لا يُشفى بالطعام — ادعُ صديقاً يشتري حيواناً.</Text>
                {(animals as any[]).map((a) => {
                  const feedEnd = a.feedDeadline ? new Date(a.feedDeadline).getTime() : 0;
                  const graceEnd = a.graceDeadline ? new Date(a.graceDeadline).getTime() : 0;
                  const feedRem = feedEnd > 0 ? feedEnd - Date.now() : 0;
                  const graceRem = graceEnd > 0 ? graceEnd - Date.now() : 0;
                  const inGrace = !a.isSick && a.needsFeed && graceRem > 0;
                  const statusIcon = a.isSick ? "🤒" : inGrace ? "🍽️⏱" : a.needsFeed ? "🍽️" : "✅";
                  const statusHint = a.isSick
                    ? "مريض — ادعُ صديقاً"
                    : inGrace
                    ? `مهلة ${Math.max(0, Math.ceil(graceRem / 60000))} د قبل المرض`
                    : a.needsFeed
                    ? "جائع — أطعم الآن"
                    : feedRem > 0
                    ? `إطعام بعد ${Math.floor(feedRem / 3600000)}س ${Math.floor((feedRem % 3600000) / 60000)}د`
                    : "مطعَم";
                  return (
                  <View key={a.id} style={[s.logRow, { borderRadius: f(16, 8), flexWrap: "wrap", borderColor: inGrace ? "#FF9800" : undefined, borderWidth: inGrace ? 1.5 : 0 }]}>
                    <Text style={[s.logName, { fontSize: f(26, 12) }]}>{a.displayName} {statusIcon}</Text>
                    <Text style={{ color: a.isSick || inGrace ? "#C62828" : "#5A4A2A", fontWeight: "700", fontSize: f(18, 10), marginLeft: 6 }}>{statusHint}</Text>
                    <View style={{ flex: 1 }} />
                    {a.isSick ? (
                      <Text style={{ color: "#C62828", fontWeight: "800", fontSize: f(22, 11) }}>مريض — ادعُ صديقاً</Text>
                    ) : (
                      cropStock.filter((c: any) => c.quantity > 0).slice(0, 3).map((c: any) => (
                        <Pressable
                          key={c.cropType}
                          disabled={feed.isPending}
                          onPress={() => feed.mutate({ animalId: a.id, cropType: c.cropType })}
                          style={[s.sellBtn, { borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8, marginLeft: 4, backgroundColor: inGrace ? "#FF9800" : undefined }]}
                        >
                          <Text style={[s.sellBtnText, { fontSize: f(20, 10) }]}>إطعام {c.cropName}</Text>
                        </Pressable>
                      ))
                    )}
                    {!a.isSick && cropStock.every((c: any) => c.quantity <= 0) ? (
                      <Text style={{ color: "#8A7A58", fontSize: f(20, 10) }}>لا طعام — ازرع واحصد</Text>
                    ) : null}
                  </View>
                  );
                })}
                {!animals.length ? <Text style={s.emptyText}>لا حيوانات بعد. اشترِ من المتجر أولاً.</Text> : null}
              </View>
            ) : null}

            {tab !== "products" && tab !== "crops" ? (
              <View style={s.empty}>
                <View style={s.soonRow}>
                  {[IMG.wheat, IMG.corn, IMG.tomato, IMG.potato, IMG.lettuce].map((src, i) => <Image key={i} source={src} resizeMode="contain" style={{ width: 54, height: 54, opacity: 0 }} />)}
                </View>
                <Text style={s.emptyTitle}>قريباً</Text>
                <Text style={s.emptyText}>لا توجد عناصر في قسم «{cur.hint}» حالياً.</Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>

      {/* ===== إجمالي العناصر (ثابت) ===== */}
      <View style={[s.footer, { height: footH }]}>
        <View style={[s.total, { borderRadius: f(40, 14), paddingHorizontal: f(30, 14) }]}>
          <Image source={IMG.crate} resizeMode="contain" style={{ width: f(60, 24), height: f(60, 24) }} />
          <Text style={[s.totalText, { fontSize: f(34, 13) }]} numberOfLines={1} adjustsFontSizeToFit>
            {"إجمالي العناصر في المخزن: "}<Text style={s.totalNum}>{fmt(total, 0)}</Text>{" قطعة"}
          </Text>
          {ready.length > 0 && wide ? <Text style={[s.readyText, { fontSize: f(26, 10.5) }]}>• جاهز للجمع: {ready.length}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const rtl = { writingDirection: "rtl" as const };
const s = StyleSheet.create({
  /* direction: ltr يثبّت التخطيط كما في التصميم المرجعي؛ النصوص العربية تبقى RTL */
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

  head: { marginTop: 4, marginHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", zIndex: 3 },
  plank: { flex: 1, height: "82%", backgroundColor: "#C07A35", borderWidth: 4, borderColor: "#8A5530", alignItems: "center", justifyContent: "center", paddingLeft: 20, paddingRight: 20 },
  plankShine: { position: "absolute", left: 6, right: 6, top: 5, height: "36%", backgroundColor: "rgba(255,255,255,0.14)" },
  plankText: { color: "#fff", fontWeight: "900", textAlign: "center", textShadowColor: "#6B3F18", textShadowRadius: 5, textShadowOffset: { width: 0, height: 3 }, ...rtl },
  chest: { position: "absolute", left: 0 },
  note: { marginLeft: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#F3D79A", borderWidth: 3, borderColor: "#C69248", justifyContent: "center" },
  noteText: { color: "#5A3A12", fontWeight: "800", textAlign: "center", ...rtl },

  frame: { flex: 1, marginHorizontal: 8, marginTop: 4, backgroundColor: C.plank, borderWidth: 4, borderColor: C.woodMid, overflow: "hidden", paddingTop: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 2, borderBottomWidth: 4 },
  tabOn: { backgroundColor: "#3FAE34", borderColor: C.greenDark },
  tabOff: { backgroundColor: "#F1D9A8", borderColor: "#D9B574" },
  tabText: { fontWeight: "900", ...rtl },

  pane: { flex: 1, marginHorizontal: 8, marginBottom: 8, backgroundColor: "rgba(255,243,210,0.9)", borderWidth: 3, borderColor: C.edge, overflow: "hidden" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  card: { backgroundColor: "#FDEBC6", borderWidth: 2.5, borderBottomWidth: 5, borderColor: C.edge, alignItems: "center" },
  cardName: { fontWeight: "900", color: "#3F2C10", textAlign: "center", ...rtl },
  circle: { backgroundColor: "#F6DDAE", alignItems: "center", justifyContent: "center" },
  qty: { backgroundColor: "rgba(92,55,25,0.22)", paddingVertical: 2, marginTop: -6 },
  qtyText: { fontWeight: "900", color: "#3F2C10" },
  cardSub: { fontWeight: "800", color: "#7A6A4A", textAlign: "center", ...rtl },
  sellBtn: { backgroundColor: C.green, borderWidth: 2, borderColor: C.greenDark, paddingHorizontal: 10, marginTop: 4, alignSelf: "stretch", alignItems: "center" },
  sellBtnText: { color: "#fff", fontWeight: "900", textAlign: "center", ...rtl },

  logTitle: { fontWeight: "900", color: "#5C3719", textAlign: "right", ...rtl },
  logRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FFF8E4", borderWidth: 2, borderColor: C.edge, paddingHorizontal: 12, paddingVertical: 8 },
  logName: { fontWeight: "900", color: "#3F2C10", textAlign: "right", ...rtl },
  logMeta: { color: "#8A7A58", textAlign: "right", marginTop: 2, ...rtl },
  logVal: { fontWeight: "900", color: "#287B3B" },
  logStatus: { color: "#718064", marginTop: 2, ...rtl },

  empty: { alignItems: "center", gap: 6, paddingVertical: 28 },
  soonRow: { flexDirection: "row", gap: 8 },
  emptyTitle: { fontSize: 22, fontWeight: "900", color: C.woodDark, ...rtl },
  emptyText: { fontSize: 13, fontWeight: "700", color: "#7A6A4A", textAlign: "center", ...rtl },
  err: { backgroundColor: "#FDE8E4", borderColor: "#E5352B", borderWidth: 1.5, borderRadius: 12, padding: 10 },
  errText: { color: "#8E1F18", fontSize: 12, fontWeight: "800", textAlign: "right", ...rtl },

  footer: { marginTop: 6, marginBottom: 4, alignItems: "center", justifyContent: "center" },
  total: { height: "88%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: "#7A4A25", borderWidth: 3, borderColor: "#5C3719", maxWidth: "96%" },
  totalText: { color: "#FFF1D0", fontWeight: "900", flexShrink: 1, ...rtl },
  totalNum: { color: "#FFE14D", fontWeight: "900" },
  readyText: { color: "#FFD98A", fontWeight: "900", ...rtl },
});
