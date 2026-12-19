/**
 * متجر المزرعة (إعادة تصميم كاملة).
 *
 * البيانات والعمليات كما هي بلا تغيير:
 *  - farm.catalog / farm.state / wallet.balances (قراءة)
 *  - farm.buyAnimal (الشراء بعملة COIN، مع نافذة التأكيد ونافذة النتيجة)
 *
 * بنية التمرير (هذا هو إصلاح المشكلة):
 *  الجذر يملأ الشاشة ولا يتمرّر (overflow: hidden) ← خلفية ثابتة مرسومة خارج أي ScrollView
 *  ← شريط الرصيد (ثابت) ← إطار المتجر ← [قائمة الأقسام | منطقة المنتجات].
 *  القائمة الجانبية ومنطقة المنتجات ScrollView مستقلان، لكل منهما ارتفاع محدود (flex:1)،
 *  فلا يوجد أي تمرير للصفحة نفسها ولا للمزرعة التي خلف المتجر.
 *  شريط التنقل السفلي هو شريط التبويبات (Tabs) وهو خارج هذه الشاشة فيبقى ثابتاً.
 */
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { AnimalArt, Sprite, type SpriteName } from "@/components/farm-art";
import { IconSymbol } from "@/components/ui/icon-symbol";

/* ---------- الأصول (كلها موجودة في المشروع) ---------- */
const BG = require("../../assets/farm/world_land.jpg");
const IMG = {
  pill: require("../../assets/farm/ui/pill_slice.png"),
  coin: require("../../assets/farm/ui/coin.png"),
  star: require("../../assets/farm/ui/star.png"),
  plus: require("../../assets/farm/ui/plus.png"),
  usdt: require("../../assets/farm/profile/usdt.png"),
  mail: require("../../assets/farm/ui/mail.png"),
  gear: require("../../assets/farm/ui/gear.png"),
};

/* ---------- الألوان (نفس لوحة واجهة المزرعة: خشب دافئ + أخضر + أصفر) ---------- */
const C = {
  wood: "#8A5530", woodDark: "#5C3719", woodMid: "#A8683A", plank: "#D9A25F",
  cream: "#FFF3D2", creamEdge: "#E8C98A", ink: "#5A3A12", inkSoft: "#7A6A4A",
  green: "#46C13A", greenDark: "#2E8F25", gold: "#F3B63F", goldDark: "#C98A00", yellow: "#FFD34D",
  red: "#D64533", sky: "#C9B6F0",
};

/* عرض فقط: يطابق COINS_PER_USDT في server/db.ts (1 USDT = 100 عملة). لا يؤثر على أي خصم. */
const COINS_PER_USDT = 100;
/** يعزل جزءاً لاتينياً/رقمياً داخل نص عربي حتى لا ينعكس ترتيبه (LRI … PDI). */
const ltr = (x: string) => `\u2066${x}\u2069`;
/** للشريط العلوي فقط: يختصر الأرقام الكبيرة كي لا تُقطع داخل الكبسولة. */
const short = (n: number, d = 2) => (n >= 1e6 ? `${fmt(n / 1e6, 2)}M` : fmt(n, d));
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });

type Notice = { title: string; text: string; ok: boolean };
type SectionKey = "offers" | "buildings" | "animals" | "crops" | "decor" | "extras";
const SECTIONS: { key: SectionKey; label: string; sprite: SpriteName; emptyHint: string }[] = [
  { key: "offers", label: "العروض الخاصة", sprite: "gift", emptyHint: "" },
  { key: "buildings", label: "المباني", sprite: "barn", emptyHint: "المباني" },
  { key: "animals", label: "الحيوانات", sprite: "cow", emptyHint: "" },
  { key: "crops", label: "المحاصيل", sprite: "crate", emptyHint: "المحاصيل" },
  { key: "decor", label: "الديكور", sprite: "tree_apple", emptyHint: "الديكور" },
  { key: "extras", label: "المزايا الإضافية", sprite: "star", emptyHint: "المزايا الإضافية" },
];

/* خصائص الويب فقط: تُستخدم مع الأنماط المحقونة في useShopWebLock */
const webScroll = (axis: "x" | "y") =>
  (Platform.OS === "web" ? ({ dataSet: { shopScroll: axis } } as any) : {});
const webScrollStyle: any = Platform.OS === "web" ? { overscrollBehavior: "contain" } : null;

/**
 * على الويب: يمنع تمرير الصفحة نفسها (html/body) ما دام المتجر مفتوحاً، ويحبس التمرير داخل
 * كل منطقة تمرير (overscroll-behavior: contain) حتى لا «يتسرب» السحب إلى الصفحة أو إلى المزرعة.
 * يُزال كل ذلك تلقائياً عند مغادرة المتجر فلا يتأثر باقي التطبيق.
 */
function useShopWebLock() {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "web" || typeof document === "undefined") return;
      const st = document.createElement("style");
      st.setAttribute("data-shop-lock", "1");
      st.textContent =
        "html,body{overflow:hidden!important;overscroll-behavior:none!important;height:100%!important}" +
        "[data-shop-scroll]{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}" +
        '[data-shop-scroll="y"]{touch-action:pan-y}[data-shop-scroll="x"]{touch-action:pan-x}';
      document.head.appendChild(st);
      return () => { st.remove(); };
    }, []),
  );
}

/* ---------- عناصر الواجهة ---------- */
function HudPill({ icon, value, onPlus, width, narrow }: { icon: any; value: string; onPlus: () => void; width: number; narrow: boolean }) {
  return (
    <View style={[s.pill, { width }, narrow && { paddingLeft: 30, paddingRight: 28 }]}>
      <Image source={IMG.pill} resizeMode="stretch" style={StyleSheet.absoluteFill} />
      <Image source={icon} resizeMode="contain" style={s.pillIcon} />
      <Text style={[s.pillText, narrow && { fontSize: 13 }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Pressable onPress={onPlus} hitSlop={6} style={({ pressed }) => [s.pillPlus, pressed && { transform: [{ scale: 0.92 }] }]}>
        <Image source={IMG.plus} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
      </Pressable>
    </View>
  );
}

function Awning({ height }: { height: number }) {
  const stripes = Array.from({ length: 14 });
  return (
    <View pointerEvents="none" style={[s.awning, { height }]}>
      {stripes.map((_, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? "#FFF3D6" : C.red, borderBottomLeftRadius: height * 0.7, borderBottomRightRadius: height * 0.7 }} />
      ))}
    </View>
  );
}

function SectionButton({ sec, active, compactH, row, badge, small, onPress }: { sec: (typeof SECTIONS)[number]; active: boolean; compactH: boolean; row: boolean; badge: boolean; small?: boolean; onPress: () => void }) {
  const icon = compactH ? 28 : 34;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        s.sec,
        { minHeight: compactH ? 42 : 52 },
        row ? s.secChip : { alignSelf: "stretch" },
        active ? s.secOn : s.secOff,
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      <Sprite name={sec.sprite} size={icon} />
      <Text style={[s.secText, small && { fontSize: 12.5 }, active ? { color: C.ink } : { color: "#FFF1D0" }]} numberOfLines={1}>{sec.label}</Text>
      {badge ? <View style={s.secBadge}><Text style={s.secBadgeText}>!</Text></View> : null}
    </Pressable>
  );
}

function ProductCard({ item, width, owned, tags, busy, compact, onBuy }: { item: any; width: number; owned: number; tags?: string[]; busy: boolean; compact: boolean; onBuy: () => void }) {
  const price = Number(item.price);
  const cycle = price * Number(item.dailyRate);
  const art = compact ? 52 : Math.min(84, Math.max(56, width * 0.5));
  return (
    <View style={[s.card, { width }]}>
      {tags?.length ? <View style={s.ribbon}><Text style={s.ribbonText} numberOfLines={1}>{tags.join(" • ")}</Text></View> : null}
      <View style={{ alignSelf: "stretch", height: art + 6, alignItems: "center", justifyContent: "center" }}>
        <AnimalArt type={item.animalType} size={art} />
        {owned > 0 ? <View style={s.owned}><Text style={s.ownedText}>لديك {owned}</Text></View> : null}
      </View>
      <Text style={s.cardName} numberOfLines={2}>{item.displayName}</Text>
      {compact ? null : <Text style={s.cardMeta} numberOfLines={1}>الإنتاج: {fmt(Number(item.dailyRate) * 100)}% كل 24 ساعة</Text>}
      <Text style={s.cardEarn} numberOfLines={1}>ربح الدورة: {fmt(cycle, 3)} عملة</Text>
      <View style={s.priceRow}>
        <Image source={IMG.coin} resizeMode="contain" style={{ width: 22, height: 22 }} />
        <Text style={s.priceText} numberOfLines={1}>{fmt(price)}</Text>
      </View>
      <View style={s.usdtRow}>
        <Image source={IMG.usdt} resizeMode="contain" style={{ width: 14, height: 14 }} />
        <Text style={s.usdtText}>≈ {fmt(price / COINS_PER_USDT, 4)} USDT</Text>
      </View>
      <Pressable disabled={busy} onPress={onBuy} accessibilityRole="button" accessibilityLabel={`شراء ${item.displayName}`} style={({ pressed }) => [s.buyBtn, pressed && { transform: [{ scale: 0.96 }] }, busy && { opacity: 0.6 }]}>
        <Text style={s.buyText}>شراء</Text>
      </Pressable>
    </View>
  );
}

/* ---------- الشاشة ---------- */
export default function FarmStore() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const utils = trpc.useUtils();
  useShopWebLock();

  const catalog = trpc.farm.catalog.useQuery(undefined, { enabled: !!user });
  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user });
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });

  // نافذة التأكيد والنتيجة داخل التطبيق: Alert.alert لا يعمل على الويب فكان زر "شراء" لا يفعل شيئاً
  const [confirmItem, setConfirmItem] = useState<any | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [section, setSection] = useState<SectionKey>("offers");
  const [offersSeen, setOffersSeen] = useState(false);
  const [box, setBox] = useState({ w: 800, h: 600 });
  const [paneW, setPaneW] = useState(0);

  const buy = trpc.farm.buyAnimal.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
      setConfirmItem(null);
      setNotice({ ok: true, title: "تم الشراء", text: "تمت إضافة الحيوان إلى مزرعتك وبدأ مؤقت الإنتاج." });
    },
    onError: (e) => {
      setConfirmItem(null);
      setNotice({ ok: false, title: "تعذر الشراء", text: e.message });
    },
  });

  const wallet = Number(state.data?.wallet ?? 0);
  const usdt = Number((balances.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const animals: any[] = state.data?.animals ?? [];
  const items: any[] = catalog.data ?? [];
  const level = 1 + Math.floor(animals.length / 3);
  const progress = animals.length % 3;
  const ownedOf = useCallback((key: string) => animals.filter((a) => a.animalKey === key).length, [animals]);

  /* العروض الخاصة: اختيارات تُحسب من الكتالوج الحقيقي فقط (لا أسعار ولا خصومات مخترعة). */
  const offers = useMemo(() => {
    if (!items.length) return [] as { item: any; tags: string[] }[];
    const tags = new Map<number, string[]>();
    const add = (it: any | undefined, tag: string) => { if (it) tags.set(it.id, [...(tags.get(it.id) ?? []), tag]); };
    add([...items].sort((a, b) => Number(a.price) - Number(b.price))[0], "الأقل سعراً");
    add([...items].sort((a, b) => Number(b.price) * Number(b.dailyRate) - Number(a.price) * Number(a.dailyRate))[0], "الأعلى ربحاً للدورة");
    add([...items].filter((i) => Number(i.price) <= wallet).sort((a, b) => Number(b.price) - Number(a.price))[0], "الأنسب لرصيدك");
    return items.filter((i) => tags.has(i.id)).map((item) => ({ item, tags: tags.get(item.id)! }));
  }, [items, wallet]);

  const openSection = (k: SectionKey) => { setSection(k); if (k === "offers") setOffersSeen(true); };

  /* ---- القياسات المتجاوبة ---- */
  const wide = box.w >= 600;                 // قائمة جانبية بدل شريط أقسام أفقي
  const compactH = box.h < 470;              // هواتف بالعرض: عناصر أصغر
  const showFooter = box.h >= 600;
  const narrow = box.w < 480;
  const sideW = wide ? (box.w >= 900 ? 214 : 178) : 0;
  const gap = 10, pad = 10;
  // عرض المحتوى الفعلي = عرض اللوحة − الإطار (4) − شريط التمرير الكلاسيكي على الويب (16) − الحشوة
  const avail = Math.max(0, paneW - 4 - (Platform.OS === "web" ? 16 : 0));
  const inner = Math.max(0, avail - pad * 2);
  const minCard = 150;
  const cols = Math.max(1, Math.min(4, Math.floor((inner + gap) / (minCard + gap))));
  const cardW = Math.max(120, Math.floor((inner - gap * (cols - 1)) / cols) - 1);
  const showMenuBtns = box.w >= 520;
  const barW = narrow ? 56 : 78;
  const levelW = (compactH ? 38 : 44) + 6 + barW - 10;
  const pillW = Math.max(96, Math.min(160, Math.floor((box.w - 16 - levelW - (showMenuBtns ? 2 * 38 : 0) - 8 * (showMenuBtns ? 5 : 3)) / 2)));
  const topH = compactH ? 38 : 44;
  const headH = compactH ? 40 : 54;

  const shown: { item: any; tags?: string[] }[] =
    section === "animals" ? items.map((item) => ({ item })) : section === "offers" ? offers : [];
  const loading = (catalog.isLoading || state.isLoading) && !items.length;
  const emptySec = SECTIONS.find((x) => x.key === section)!;

  return (
    <View style={[s.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}>
      {/* خلفية ثابتة: خارج أي ScrollView، لا تتحرك ولا تحتوي حيوانات */}
      <Image source={BG} resizeMode="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,244,214,0.18)" }]} />

      {/* ===== شريط الرصيد (ثابت) ===== */}
      <View style={[s.hud, { height: topH }]}>
        <View style={[s.levelWrap, { height: topH }]}>
          <View style={[s.levelBar, { height: topH - 10, marginLeft: topH / 2, width: barW }]}>
            <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.max(14, (progress / 3) * 100)}%`, backgroundColor: "#34C4F9" }} />
            <Text style={s.levelBarText}>{progress} / 3</Text>
          </View>
          <View style={[s.levelStar, { width: topH + 6, height: topH + 6 }]}>
            <Image source={IMG.star} resizeMode="contain" style={StyleSheet.absoluteFill} />
            <Text style={s.levelNum}>{level}</Text>
          </View>
        </View>
        <HudPill narrow={narrow} width={pillW} icon={IMG.coin} value={short(wallet)} onPlus={() => router.push("/receive")} />
        <HudPill narrow={narrow} width={pillW} icon={IMG.usdt} value={short(usdt)} onPlus={() => router.push("/receive")} />
        <View style={{ flex: 1 }} />
        {showMenuBtns ? <>
        <Pressable onPress={() => router.push("/notifications")} style={({ pressed }) => [s.hudBtn, pressed && { transform: [{ scale: 0.94 }] }]} accessibilityLabel="الإشعارات"><Image source={IMG.mail} resizeMode="contain" style={s.hudImg} /></Pressable>
        <Pressable onPress={() => router.push("/menu")} style={({ pressed }) => [s.hudBtn, pressed && { transform: [{ scale: 0.94 }] }]} accessibilityLabel="القائمة"><Image source={IMG.gear} resizeMode="contain" style={s.hudImg} /></Pressable>
        </> : null}
      </View>

      {/* ===== إطار المتجر ===== */}
      <View style={s.frame}>
        <View style={[s.head, { height: headH }]}>
          <Awning height={compactH ? 16 : 22} />
          <View style={s.sign}>
            <IconSymbol name="cart.fill" size={compactH ? 20 : 26} color="#FFF1D0" />
            <Text style={[s.signText, compactH && { fontSize: 20 }]}>المتجر</Text>
          </View>
          <Pressable onPress={() => router.replace("/(tabs)")} accessibilityRole="button" accessibilityLabel="إغلاق المتجر" style={({ pressed }) => [s.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
            <Text style={s.closeText}>×</Text>
          </Pressable>
        </View>

        <View style={[s.body, wide ? { flexDirection: "row" } : { flexDirection: "column" }]}>
          {/* قائمة الأقسام: عمودية على الشاشات العريضة، شريط أفقي على الهاتف العمودي. تمرير مستقل. */}
          {wide ? (
            <ScrollView
              style={{ width: sideW, flexGrow: 0, flexShrink: 0 }}
              contentContainerStyle={{ padding: 8, gap: 8 }}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              bounces={false}
              overScrollMode="never"
              {...webScroll("y")}
            >
              {SECTIONS.map((sec) => (
                <SectionButton key={sec.key} sec={sec} active={section === sec.key} compactH={compactH} row={false} small={sideW < 200} badge={sec.key === "offers" && !offersSeen && offers.length > 0} onPress={() => openSection(sec.key)} />
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              style={{ flexGrow: 0, flexShrink: 0 }}
              contentContainerStyle={{ padding: 8, gap: 8 }}
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              bounces={false}
              overScrollMode="never"
              {...webScroll("x")}
            >
              {SECTIONS.map((sec) => (
                <SectionButton key={sec.key} sec={sec} active={section === sec.key} compactH row badge={sec.key === "offers" && !offersSeen && offers.length > 0} onPress={() => openSection(sec.key)} />
              ))}
            </ScrollView>
          )}

          {/* منطقة المنتجات: التمرير الوحيد للمحتوى */}
          <View style={s.pane} onLayout={(e) => setPaneW(e.nativeEvent.layout.width)}>
            <ScrollView
              key={section}
              style={[{ flex: 1 }, webScrollStyle]}
              contentContainerStyle={{ padding: pad, paddingBottom: 28, gap }}
              showsVerticalScrollIndicator={Platform.OS === "web"}
              nestedScrollEnabled
              bounces={false}
              overScrollMode="never"
              keyboardShouldPersistTaps="handled"
              {...webScroll("y")}
            >
              {(catalog.error || state.error) ? (
                <View style={s.err}><Text style={s.errText}>تعذر تحميل المتجر: {String((catalog.error || state.error)?.message)}</Text></View>
              ) : null}

              {section === "offers" ? (
                <View style={s.banner}>
                  <Sprite name="crate" size={narrow ? 56 : compactH ? 60 : 84} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.bannerTitle, (compactH || narrow) && { fontSize: 20 }]}>عروض اليوم!</Text>
                    <Text style={s.bannerSub}>اختيارات من متجر المزرعة بحسب السعر والربح ورصيدك</Text>
                    <Pressable onPress={() => openSection("animals")} style={({ pressed }) => [s.bannerBtn, pressed && { opacity: 0.85 }]}>
                      <Text style={s.bannerBtnText}>تصفح كل الحيوانات</Text>
                    </Pressable>
                  </View>
                  {narrow ? null : <View style={s.bannerSeal}><Text style={s.bannerSealNum}>{offers.length}</Text><Text style={s.bannerSealText}>عروض</Text></View>}
                </View>
              ) : null}

              {loading ? (
                <View style={s.center}><ActivityIndicator size="large" color={C.woodDark} /></View>
              ) : shown.length ? (
                <View style={[s.grid, { gap }]}>
                  {shown.map(({ item, tags }) => (
                    <ProductCard key={item.id} item={item} width={cardW} owned={ownedOf(item.animalKey)} tags={tags} busy={buy.isPending} compact={compactH} onBuy={() => setConfirmItem(item)} />
                  ))}
                </View>
              ) : section === "animals" || section === "offers" ? (
                !catalog.error ? <Text style={s.emptyText}>لا توجد عناصر متاحة في المتجر الآن.</Text> : null
              ) : (
                <View style={s.empty}>
                  <Sprite name={emptySec.sprite} size={96} />
                  <Text style={s.emptyTitle}>قريباً</Text>
                  <Text style={s.emptyText}>لا توجد عناصر في قسم «{emptySec.emptyHint}» حالياً.</Text>
                  <Pressable onPress={() => openSection("animals")} style={({ pressed }) => [s.bannerBtn, pressed && { opacity: 0.85 }]}>
                    <Text style={s.bannerBtnText}>تصفح الحيوانات</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </View>

      {/* ===== شريط الشحن (ثابت): USDT ← عملات المزرعة ===== */}
      {showFooter ? (
        <View style={s.footer}>
          <Image source={IMG.usdt} resizeMode="contain" style={{ width: 34, height: 34 }} />
          <Text style={s.footerText} numberOfLines={2}>{`تُشحن عملات المزرعة بإيداع ${ltr("USDT")}: كل ${ltr(`1 USDT = ${COINS_PER_USDT}`)} عملة`}</Text>
          <Pressable onPress={() => router.push("/receive")} style={({ pressed }) => [s.footerBtn, pressed && { transform: [{ scale: 0.96 }] }]}>
            <Text style={s.buyText}>شحن</Text>
          </Pressable>
        </View>
      ) : null}

      {/* تأكيد الشراء */}
      <Modal visible={!!confirmItem} transparent animationType="fade" onRequestClose={() => !buy.isPending && setConfirmItem(null)}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <Text style={s.dTitle}>تأكيد الشراء</Text>
            {confirmItem ? (
              <>
                <View style={{ alignItems: "center" }}><AnimalArt type={confirmItem.animalType} size={64} /></View>
                <Text style={s.dText}>شراء {confirmItem.displayName} بسعر {Number(confirmItem.price).toFixed(2)} عملة؟</Text>
                <View style={s.dUsdt}>
                  <Image source={IMG.usdt} resizeMode="contain" style={{ width: 16, height: 16 }} />
                  <Text style={[s.dSub, { writingDirection: "ltr" }]}>≈ {fmt(Number(confirmItem.price) / COINS_PER_USDT, 4)} USDT</Text>
                </View>
                <Text style={[s.dSub, wallet - Number(confirmItem.price) < 0 && { color: "#B3261E", fontWeight: "800" }]}>رصيدك بعد الشراء: {(wallet - Number(confirmItem.price)).toFixed(3)} عملة</Text>
              </>
            ) : null}
            <View style={s.dRow}>
              <Pressable disabled={buy.isPending} style={[s.dBtn, s.dCancel]} onPress={() => setConfirmItem(null)}><Text style={s.dCancelText}>إلغاء</Text></Pressable>
              <Pressable disabled={buy.isPending} style={[s.dBtn, s.dOk, buy.isPending && { opacity: 0.6 }]} onPress={() => confirmItem && buy.mutate({ catalogId: confirmItem.id })}>
                {buy.isPending ? <ActivityIndicator color="#fff" /> : <Text style={s.dOkText}>تأكيد</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* نتيجة العملية */}
      <Modal visible={!!notice} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <Text style={[s.dTitle, { color: notice?.ok ? "#287B3B" : "#B3261E" }]}>{notice?.title}</Text>
            <Text style={s.dText}>{notice?.text}</Text>
            <Pressable style={[s.dBtn, s.dOk]} onPress={() => setNotice(null)}><Text style={s.dOkText}>حسناً</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const rtlText = { writingDirection: "rtl" as const };
const s = StyleSheet.create({
  /* direction: ltr يثبّت ترتيب التخطيط كما في التصميم المرجعي (القائمة يساراً)؛ النصوص العربية تبقى RTL */
  root: { flex: 1, overflow: "hidden", backgroundColor: "#7DBB4A", direction: "ltr" },

  hud: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingTop: 4 },
  levelWrap: { flexDirection: "row", alignItems: "center" },
  levelBar: { width: 78, borderRadius: 14, backgroundColor: "#C7C3B8", borderWidth: 2, borderColor: "#EEF0E8", overflow: "hidden", justifyContent: "center", paddingLeft: 14 },
  levelBarText: { textAlign: "center", fontSize: 12, fontWeight: "900", color: "#fff", textShadowColor: "rgba(60,70,80,0.9)", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  levelStar: { position: "absolute", left: 0, alignItems: "center", justifyContent: "center" },
  levelNum: { fontSize: 18, fontWeight: "900", color: "#fff", textShadowColor: "#1D5FA8", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1.5 } },
  pill: { height: 34, borderRadius: 17, overflow: "hidden", borderWidth: 1.5, borderColor: "#B98A45", flexDirection: "row", alignItems: "center", paddingLeft: 32, paddingRight: 32 },
  pillIcon: { position: "absolute", left: 2, top: 1, width: 30, height: 30 },
  pillText: { flex: 1, textAlign: "center", fontSize: 15, fontWeight: "900", color: "#6B4423" },
  pillPlus: { position: "absolute", right: 2, top: 2, width: 28, height: 28 },
  hudBtn: { width: 38, height: 38 },
  hudImg: { width: "100%", height: "100%" },

  frame: { flex: 1, marginHorizontal: 8, marginTop: 4, marginBottom: 6, borderRadius: 22, backgroundColor: C.plank, borderWidth: 4, borderColor: C.woodMid, overflow: "hidden" },
  head: { alignItems: "center", justifyContent: "center" },
  awning: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", overflow: "hidden" },
  sign: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 22, height: "78%", minWidth: 180, justifyContent: "center", borderRadius: 14, backgroundColor: C.wood, borderWidth: 3, borderColor: C.woodDark, marginTop: 8 },
  signText: { color: "#FFF1D0", fontSize: 26, fontWeight: "900", textShadowColor: C.woodDark, textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 }, ...rtlText },
  closeBtn: { position: "absolute", right: 8, top: 4, width: 38, height: 38, borderRadius: 19, backgroundColor: C.red, borderWidth: 3, borderColor: "#FFF3D6", alignItems: "center", justifyContent: "center" },
  closeText: { color: "#fff", fontSize: 26, fontWeight: "900", marginTop: -3 },

  body: { flex: 1 },
  sec: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 10, borderWidth: 2, borderBottomWidth: 4 },
  secChip: { paddingHorizontal: 12 },
  secOff: { backgroundColor: C.woodMid, borderColor: C.woodDark },
  secOn: { backgroundColor: C.yellow, borderColor: C.goldDark },
  secText: { flexShrink: 1, flex: 1, fontSize: 14, fontWeight: "900", textAlign: "right", ...rtlText },
  secBadge: { position: "absolute", top: -8, right: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: C.red, borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  secBadgeText: { color: "#fff", fontSize: 13, fontWeight: "900" },

  pane: { flex: 1, margin: 6, marginTop: 4, borderRadius: 16, backgroundColor: "rgba(255,243,210,0.55)", borderWidth: 2, borderColor: C.creamEdge, overflow: "hidden" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  center: { paddingVertical: 40, alignItems: "center" },

  banner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, padding: 10, backgroundColor: C.sky, borderWidth: 2.5, borderColor: "#9C86D6" },
  bannerTitle: { fontSize: 26, fontWeight: "900", color: "#FFF8E0", textAlign: "right", textShadowColor: "#7A4A1E", textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 }, ...rtlText },
  bannerSub: { fontSize: 12, fontWeight: "800", color: "#3F2C10", textAlign: "right", marginTop: 2, ...rtlText },
  bannerBtn: { alignSelf: "flex-end", marginTop: 8, backgroundColor: C.green, borderRadius: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: C.greenDark, paddingHorizontal: 14, paddingVertical: 6 },
  bannerBtnText: { color: "#fff", fontSize: 12, fontWeight: "900", ...rtlText },
  bannerSeal: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.red, borderWidth: 3, borderColor: "#FFD9A0", alignItems: "center", justifyContent: "center" },
  bannerSealNum: { color: "#FFF3D6", fontSize: 22, fontWeight: "900", lineHeight: 24 },
  bannerSealText: { color: "#FFF3D6", fontSize: 11, fontWeight: "900", ...rtlText },

  card: { backgroundColor: C.cream, borderRadius: 18, borderWidth: 2.5, borderBottomWidth: 5, borderColor: C.creamEdge, padding: 10, alignItems: "center", gap: 3 },
  ribbon: { alignSelf: "stretch", backgroundColor: C.gold, borderRadius: 8, paddingVertical: 2, paddingHorizontal: 6, marginBottom: 2 },
  ribbonText: { color: C.ink, fontSize: 10, fontWeight: "900", textAlign: "center", ...rtlText },
  owned: { position: "absolute", bottom: 0, left: 0, backgroundColor: C.green, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1, zIndex: 2 },
  ownedText: { color: "#fff", fontSize: 10, fontWeight: "900", ...rtlText },
  cardName: { fontSize: 14, fontWeight: "900", color: "#3F2C10", textAlign: "center", minHeight: 20, ...rtlText },
  cardMeta: { fontSize: 10, color: C.inkSoft, textAlign: "center", ...rtlText },
  cardEarn: { fontSize: 11, color: "#287B3B", fontWeight: "800", textAlign: "center", ...rtlText },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  priceText: { fontSize: 18, fontWeight: "900", color: "#3F2C10" },
  usdtRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  usdtText: { fontSize: 11, fontWeight: "800", color: "#1F8A6B" },
  buyBtn: { alignSelf: "stretch", marginTop: 6, backgroundColor: C.green, borderRadius: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: C.greenDark, paddingVertical: 8, alignItems: "center" },
  buyText: { color: "#fff", fontWeight: "900", fontSize: 15, textShadowColor: C.greenDark, textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 }, ...rtlText },

  empty: { alignItems: "center", gap: 6, paddingVertical: 24 },
  emptyTitle: { fontSize: 22, fontWeight: "900", color: C.woodDark, ...rtlText },
  emptyText: { fontSize: 13, fontWeight: "700", color: C.inkSoft, textAlign: "center", ...rtlText },

  footer: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 8, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: C.wood, borderWidth: 3, borderColor: C.woodDark },
  footerText: { flex: 1, color: "#FFF1D0", fontSize: 13, fontWeight: "900", textAlign: "right", ...rtlText },
  footerBtn: { backgroundColor: C.green, borderRadius: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: C.greenDark, paddingHorizontal: 18, paddingVertical: 6 },

  err: { backgroundColor: "#FDE8E4", borderColor: "#E5352B", borderWidth: 1.5, borderRadius: 12, padding: 10 },
  errText: { color: "#8E1F18", fontSize: 12, fontWeight: "800", textAlign: "right", ...rtlText },

  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: 24 },
  dialog: { width: "100%", maxWidth: 380, backgroundColor: "#FFF9EA", borderRadius: 20, padding: 18, gap: 12, borderWidth: 2, borderColor: "#E8D9AE" },
  dTitle: { fontSize: 18, fontWeight: "900", color: "#263A25", textAlign: "center", ...rtlText },
  dText: { fontSize: 14, fontWeight: "700", color: "#3F2C10", textAlign: "center", lineHeight: 22, ...rtlText },
  dSub: { fontSize: 12, color: "#718064", textAlign: "center", ...rtlText },
  dUsdt: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  dRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  dBtn: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: "center", justifyContent: "center" },
  dOk: { backgroundColor: "#347D40" },
  dOkText: { color: "#fff", fontWeight: "900", fontSize: 14, ...rtlText },
  dCancel: { backgroundColor: "#EFE7D0" },
  dCancelText: { color: "#5A3A12", fontWeight: "900", fontSize: 14, ...rtlText },
});
