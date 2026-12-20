import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Platform, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { createAudioPlayer } from "expo-audio";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";

/**
 * عجلة الحظ — الواجهة. كل العناصر مقصوصة من تصميم المستخدم (assets/farm/wheel) وتُوضَع بإحداثيات التصميم 1312×1199
 * ثم تُكبَّر/تُصغَّر لتناسب الشاشة (هاتف/كمبيوتر). اختيار الجائزة بالكامل من الخادم؛ الواجهة تعرض النتيجة فقط.
 */

const W = 1312, H = 1199;
const A = {
  bg: require("../assets/farm/world_land.jpg"),
  title: require("../assets/farm/wheel/title_board.png"),
  close: require("../assets/farm/wheel/btn_close.png"),
  sectors: require("../assets/farm/wheel/wheel_sectors.png"),
  frame: require("../assets/farm/wheel/wheel_frame.png"),
  hub: require("../assets/farm/wheel/hub.png"),
  pointer: require("../assets/farm/wheel/pointer.png"),
  spin: require("../assets/farm/wheel/btn_spin.png"),
  ticket: require("../assets/farm/wheel/ticket.png"),
  panelTitle: require("../assets/farm/wheel/panel_title.png"),
  flowerL: require("../assets/farm/wheel/flower_left.png"),
  flowerR: require("../assets/farm/wheel/flower_right.png"),
};
type PrizeKey = "egg" | "sheep_milk" | "goat_milk" | "cow_milk" | "coins" | "gift_box";
const PRIZE_IMG: Record<PrizeKey, any> = {
  egg: require("../assets/farm/wheel/prize_egg.png"),
  sheep_milk: require("../assets/farm/wheel/prize_sheep_milk.png"),
  goat_milk: require("../assets/farm/wheel/prize_goat_milk.png"),
  cow_milk: require("../assets/farm/wheel/prize_cow_milk.png"),
  coins: require("../assets/farm/wheel/prize_coins.png"),
  gift_box: require("../assets/farm/wheel/prize_gift.png"),
};
// عرض/ارتفاع صور الجوائز كما في الملفات (لضبط النسب داخل القوائم)
const PRIZE_AR: Record<PrizeKey, number> = { egg: 154 / 135, sheep_milk: 131 / 164, goat_milk: 106 / 154, cow_milk: 113 / 158, coins: 135 / 113, gift_box: 1 };
const PRIZE_ROWS: { key: PrizeKey; name: string; detail: string; chance: string }[] = [
  { key: "egg", name: "بيض", detail: "بيضة واحدة", chance: "56%" },
  { key: "sheep_milk", name: "حليب الغنم", detail: "عبوة واحدة", chance: "12%" },
  { key: "goat_milk", name: "حليب الماعز", detail: "عبوة واحدة", chance: "11%" },
  { key: "cow_milk", name: "حليب البقر", detail: "عبوة واحدة", chance: "10%" },
  { key: "coins", name: "عملات المزرعة", detail: "حتى 200 عملة", chance: "10%" },
  { key: "gift_box", name: "صندوق الهدية", detail: "دورة مجانية إضافية", chance: "1%" },
];
const WIN_TEXT: Record<PrizeKey, (q: number) => { name: string; amount: string; note: string }> = {
  egg: () => ({ name: "بيضة", amount: "× 1", note: "أُضيفت إلى مخزن البيض" }),
  sheep_milk: () => ({ name: "حليب الغنم", amount: "× 1", note: "أُضيفت عبوة إلى مخزنك" }),
  goat_milk: () => ({ name: "حليب الماعز", amount: "× 1", note: "أُضيفت عبوة إلى مخزنك" }),
  cow_milk: () => ({ name: "حليب البقر", amount: "× 1", note: "أُضيفت عبوة إلى مخزنك" }),
  coins: (q) => ({ name: "عملات المزرعة", amount: `+ ${q}`, note: "أُضيفت إلى رصيد عملاتك" }),
  gift_box: () => ({ name: "صندوق الهدية", amount: "+1 دورة", note: "حصلت على دورة مجانية إضافية" }),
};

/** زاوية مركز كل قطاع في صورة العجلة (درجات باتجاه عقارب الساعة من الأعلى). البيض له 3 قطاعات. */
const SECTOR_ANGLES: Record<PrizeKey, number[]> = {
  egg: [331.6, 302.3, 265.5],
  sheep_milk: [28.4],
  goat_milk: [71],
  cow_milk: [119.5],
  gift_box: [165],
  coins: [207],
};

// مواضع العناصر المقصوصة بإحداثيات التصميم [x, y, w, h]
const L = {
  title: [251, 0, 797, 226], close: [1182, 18, 100, 100], pointer: [345, 188, 97, 117],
  spin: [808, 991, 442, 148], ticket: [170, 991, 81, 68], panelTitle: [862, 258, 345, 96],
  flowerL: [57, 834, 99, 91], flowerR: [650, 826, 121, 124],
} as const;
const WHEEL_SIZE = 720, WHEEL_CX = 397, WHEEL_CY = 572;
const HUB = 200;

const PENDING_KEY = "lucky_wheel_pending_request_v1";
const genId = () => {
  try { const c: any = (globalThis as any).crypto; if (c?.randomUUID) return String(c.randomUUID()).replace(/-/g, ""); } catch { /* fallback */ }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 40).padEnd(20, "0");
};

/* ---------- الصوت ---------- */
const SND = { tick: require("../assets/farm/wheel/tick.wav"), win: require("../assets/farm/wheel/win.wav"), lose: require("../assets/farm/wheel/lose.wav") };
const players: Record<string, any> = {};
function play(name: keyof typeof SND) {
  try {
    if (!players[name]) players[name] = createAudioPlayer(SND[name]);
    const p = players[name];
    p.seekTo?.(0);
    p.play();
  } catch { /* الصوت اختياري */ }
}

export default function LuckyWheelScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const dims = useWindowDimensions();
  // قياس الحاوية الفعلي (الأوثق)، مع بدائل إن كانت أبعاد النافذة 0 أثناء التحميل الأول على الويب
  const [box0, setBox0] = useState({ w: 0, h: 0 });
  const webW = Platform.OS === "web" && typeof window !== "undefined" ? window.innerWidth : 0;
  const webH = Platform.OS === "web" && typeof window !== "undefined" ? window.innerHeight : 0;
  const ww = box0.w || dims.width || webW || 360;
  const wh = box0.h || dims.height || webH || 640;
  const rawSc = Math.min(ww / W, wh / H);
  const sc = Number.isFinite(rawSc) && rawSc > 0 ? rawSc : 0.3;
  // بدون transform: كل المقاسات تُضرب في المقياس مباشرة (التحويل على عنصر ضخم لا يُرسم على بعض أجهزة أندرويد)
  const s = useMemo(() => scaleStyles(RAW, sc), [sc]);
  const box = (b: readonly number[]) => ({ position: "absolute" as const, left: b[0] * sc, top: b[1] * sc, width: b[2] * sc, height: b[3] * sc });
  const utils = trpc.useUtils();

  const state = trpc.wheel.state.useQuery(undefined, { enabled: !!user, refetchOnWindowFocus: true });
  const spinMut = trpc.wheel.spin.useMutation();
  const ackMut = trpc.wheel.ack.useMutation();

  const rot = useRef(new Animated.Value(0)).current;
  const rotNow = useRef(0);
  const lastTick = useRef(0);
  const pointerKick = useRef(new Animated.Value(0)).current;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [win, setWin] = useState<{ id: number; prizeKey: PrizeKey; quantity: number } | null>(null);
  const [shownSpins, setShownSpins] = useState<number | null>(null);
  const toastTimer = useRef<any>(null);
  const shownIds = useRef<Set<number>>(new Set());

  useEffect(() => { if (!loading && !user) router.replace("/login" as never); }, [loading, user, router]);

  useEffect(() => {
    const id = rot.addListener(({ value }) => {
      const k = Math.floor(value / 22.5); // نقرة كل نصف قطاع تقريباً
      if (k !== lastTick.current) {
        lastTick.current = k;
        play("tick");
        pointerKick.setValue(1);
        Animated.timing(pointerKick, { toValue: 0, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      }
    });
    return () => rot.removeListener(id);
  }, [rot, pointerKick]);

  const toast = useCallback((t: string) => {
    setMsg(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMsg(null), 4500);
  }, []);

  const serverSpins = state.data?.spins ?? 0;
  const spins = shownSpins ?? serverSpins;
  useEffect(() => { setShownSpins(null); }, [serverSpins]);

  // نتيجة دوران سابق لم تُعرض (إغلاق التطبيق/انقطاع) — الجائزة أُضيفت فعلاً على الخادم، نعرضها هنا
  useEffect(() => {
    const u = state.data?.unseen;
    if (u && !busy && !win && !shownIds.current.has(u.id)) { shownIds.current.add(u.id); setWin({ id: u.id, prizeKey: u.prizeKey as PrizeKey, quantity: u.quantity }); }
  }, [state.data?.unseen, busy, win]);

  const inviteLink = useMemo(() => {
    const code = state.data?.referralCode;
    if (!code) return null;
    return typeof window !== "undefined" && (window as any).location?.origin ? `${(window as any).location.origin}/register?ref=${code}` : code;
  }, [state.data?.referralCode]);

  const copyInvite = useCallback(async () => {
    if (!inviteLink) return;
    const text = `🎡 انضم إلى مزرعتي واربح جوائز من عجلة الحظ!\n${inviteLink}`;
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) { await navigator.clipboard.writeText(inviteLink); toast("تم نسخ رابط الدعوة"); }
      else { await Share.share({ message: text }); }
    } catch { toast("تعذر نسخ الرابط"); }
  }, [inviteLink, toast]);

  const animateTo = useCallback((key: PrizeKey) => new Promise<void>((resolve) => {
    const options = SECTOR_ANGLES[key];
    const a = options[Math.floor(Math.random() * options.length)] + (Math.random() * 14 - 7);
    const cur = rotNow.current;
    const delta = ((((-a) - cur) % 360) + 360) % 360;
    const next = cur + 360 * 6 + delta;
    Animated.timing(rot, { toValue: next, duration: 5400, easing: Easing.bezier(0.12, 0.6, 0.08, 1), useNativeDriver: true }).start(() => {
      rotNow.current = next;
      resolve();
    });
  }), [rot]);

  const onSpin = useCallback(async () => {
    if (busy || win) return;
    if (spins < 1) { toast("ليس لديك دورات. ادعُ صديقاً ليشتري أول حيوان في المزرعة لتحصل على دورة مجانية."); return; }
    setBusy(true); setMsg(null);
    try {
      let id = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
      if (!id) { id = genId(); await AsyncStorage.setItem(PENDING_KEY, id).catch(() => {}); }
      const res = await spinMut.mutateAsync({ requestId: id });
      await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
      const key = res.result.prizeKey as PrizeKey;
      await animateTo(key);
      setShownSpins(res.spins);
      play("win");
      shownIds.current.add(res.result.id);
      setWin({ id: res.result.id, prizeKey: key, quantity: res.result.quantity });
      // تحديث الرصيد والمخزون فوراً
      utils.wheel.state.invalidate(); utils.farm.state.invalidate(); utils.wallet.balances.invalidate();
    } catch (e: any) {
      const answered = !!e?.data?.code || !!e?.shape?.code; // ردّ الخادم فعلاً → نمسح المعرّف المعلّق
      if (answered) { await AsyncStorage.removeItem(PENDING_KEY).catch(() => {}); toast(e?.message || "تعذر تنفيذ الدوران"); utils.wheel.state.invalidate(); }
      else { toast("انقطع الاتصال. اضغط «لف العجلة» مرة أخرى لاستعادة نتيجتك — لن تُخصم دورة ثانية."); }
      play("lose");
    } finally { setBusy(false); }
  }, [busy, win, spins, spinMut, animateTo, utils, toast]);

  const closeWin = useCallback(async () => {
    const w = win; setWin(null);
    if (w) { try { await ackMut.mutateAsync({ spinId: w.id }); } catch { /* سيُعرض مجدداً لاحقاً */ } }
    utils.wheel.state.invalidate(); utils.farm.state.invalidate(); utils.wallet.balances.invalidate();
  }, [win, ackMut, utils]);

  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace("/(tabs)" as never); };
  const rotate = rot.interpolate({ inputRange: [0, 360], outputRange: ["0deg", "360deg"] });
  const kick = pointerKick.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-16deg"] });

  const stageStyle = { width: W * sc, height: H * sc };
  const canSpin = !busy && !win && spins > 0;

  return (
    <View style={s.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (width > 0 && height > 0) setBox0((b) => (b.w === width && b.h === height ? b : { w: width, h: height })); }}>
      <Image source={A.bg} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(20,40,10,0.28)" }]} />
      {/* DEBUG مؤقت: يُحذف بعد حل المشكلة */}
      <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/(tabs)" as never); }} style={{ position: "absolute", top: 8, left: 8, right: 8, zIndex: 9999, backgroundColor: "rgba(190,0,0,0.9)", padding: 6, borderRadius: 8 }}>
        <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>
          {`wheel v5 | win ${Math.round(dims.width)}x${Math.round(dims.height)} | box ${Math.round(box0.w)}x${Math.round(box0.h)} | sc ${sc.toFixed(3)} | user ${user ? "yes" : "no"} | loading ${loading ? "yes" : "no"} | q ${state.status}${state.error ? " | " + state.error.message : ""} | (اضغط للرجوع)`}
        </Text>
      </Pressable>
      <View style={{ width: W * sc, height: H * sc }}>
        <View style={stageStyle}>
          {/* الزخارف */}
          <Image source={A.flowerL} style={box(L.flowerL)} resizeMode="contain" />
          <Image source={A.flowerR} style={box(L.flowerR)} resizeMode="contain" />

          {/* العجلة: القطاعات تدور، الإطار والمؤشر والمركز ثابتة */}
          <Animated.Image source={A.sectors} resizeMode="contain" style={{ position: "absolute", left: (WHEEL_CX - WHEEL_SIZE / 2) * sc, top: (WHEEL_CY - WHEEL_SIZE / 2) * sc, width: WHEEL_SIZE * sc, height: WHEEL_SIZE * sc, transform: [{ rotate }] }} />
          <Image source={A.frame} resizeMode="contain" style={{ position: "absolute", left: (WHEEL_CX - WHEEL_SIZE / 2) * sc, top: (WHEEL_CY - WHEEL_SIZE / 2) * sc, width: WHEEL_SIZE * sc, height: WHEEL_SIZE * sc }} />
          <Image source={A.hub} resizeMode="contain" style={{ position: "absolute", left: (WHEEL_CX - HUB / 2) * sc, top: (WHEEL_CY - HUB / 2) * sc, width: HUB * sc, height: HUB * sc }} />
          <Animated.Image source={A.pointer} resizeMode="contain" style={[box(L.pointer), { transform: [{ rotate: kick }] }]} />

          {/* العنوان وزر الإغلاق */}
          <Image source={A.title} style={box(L.title)} resizeMode="contain" />
          <Pressable onPress={goBack} hitSlop={12} accessibilityLabel="إغلاق" style={box(L.close)}>
            <Image source={A.close} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
          </Pressable>

          {/* لوحة جوائز العجلة */}
          <View style={s.prizePanel}>
            <View style={s.prizeInner}>
              {PRIZE_ROWS.map((r) => (
                <View key={r.key} style={s.prizeRow}>
                  <View style={s.prizeIconBox}><Image source={PRIZE_IMG[r.key]} style={{ height: 74 * sc, width: Math.min(96, 74 * PRIZE_AR[r.key]) * sc }} resizeMode="contain" /></View>
                  <View style={s.prizeText}>
                    <Text style={s.prizeName}>{r.name}</Text>
                    <Text style={s.prizeDetail}>{r.detail}</Text>
                  </View>
                  <View style={s.chance}><Text style={s.chanceText}>{r.chance}</Text></View>
                </View>
              ))}
            </View>
          </View>
          <Image source={A.panelTitle} style={box(L.panelTitle)} resizeMode="contain" />

          {/* لوحة الدورات */}
          <View style={s.counter}>
            <View style={s.counterTop}>
              <Image source={A.ticket} style={{ width: 81 * sc, height: 68 * sc }} resizeMode="contain" />
              <Text style={s.counterLabel}>دوراتك المتاحة:</Text>
              <Text style={s.counterNum}>{spins}</Text>
            </View>
            <Text style={s.counterHint}>احصل على دورة مجانية عند دعوة صديق وشرائه أول حيوان في المزرعة</Text>
            <Pressable onPress={copyInvite} disabled={!inviteLink} style={({ pressed }) => [s.inviteBtn, pressed && { opacity: 0.8 }]}>
              <Text style={s.inviteText}>نسخ رابط الدعوة</Text>
            </Pressable>
          </View>

          {/* زر لف العجلة */}
          <Pressable onPress={onSpin} disabled={busy || !!win} accessibilityLabel="لف العجلة" style={[box(L.spin), { opacity: canSpin ? 1 : 0.6 }]}>
            <Image source={A.spin} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
          </Pressable>

          {msg ? <View style={s.toast} pointerEvents="none"><Text style={s.toastText}>{msg}</Text></View> : null}

          {win ? <WinOverlay prizeKey={win.prizeKey} quantity={win.quantity} onClose={closeWin} s={s} sc={sc} /> : null}
        </View>
      </View>
    </View>
  );
}

/* ---------- نافذة الفوز ---------- */
function WinOverlay({ prizeKey, quantity, onClose, s, sc }: { prizeKey: PrizeKey; quantity: number; onClose: () => void; s: any; sc: number }) {
  const pop = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const parts = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: 80 + Math.random() * 1150, d: 1800 + Math.random() * 1800, delay: Math.random() * 900, e: ["⭐", "✨", "🪙", "🎉"][i % 4], r: Math.random() * 360 })), []);
  const falls = useRef(parts.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }).start();
    Animated.loop(Animated.timing(glow, { toValue: 1, duration: 4000, easing: Easing.linear, useNativeDriver: true })).start();
    falls.forEach((v, i) => Animated.loop(Animated.timing(v, { toValue: 1, duration: parts[i].d, delay: parts[i].delay, easing: Easing.linear, useNativeDriver: true })).start());
  }, [pop, glow, falls, parts]);
  const t = WIN_TEXT[prizeKey](quantity);
  const spinGlow = glow.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <View style={s.overlay}>
      {parts.map((p, i) => (
        <Animated.Text key={i} pointerEvents="none" style={{ position: "absolute", left: p.x * sc, top: 0, fontSize: 40 * sc, opacity: 0.95, transform: [{ translateY: falls[i].interpolate({ inputRange: [0, 1], outputRange: [-60 * sc, (H + 40) * sc] }) }, { rotate: `${p.r}deg` }] }}>{p.e}</Animated.Text>
      ))}
      <Animated.View style={[s.winCard, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: pop }]}>
        <Text style={s.winTitle}>🎉 مبروك! 🎉</Text>
        <View style={s.winIconWrap}>
          <Animated.View style={[s.rays, { transform: [{ rotate: spinGlow }] }]} />
          <Image source={PRIZE_IMG[prizeKey]} style={{ height: 210 * sc, width: Math.min(260, 210 * PRIZE_AR[prizeKey]) * sc }} resizeMode="contain" />
        </View>
        <Text style={s.winName}>{t.name}</Text>
        <Text style={s.winAmount}>{t.amount}</Text>
        <Text style={s.winNote}>{t.note}</Text>
        <Pressable onPress={onClose} style={({ pressed }) => [s.winBtn, pressed && { opacity: 0.85 }]}><Text style={s.winBtnText}>استلام</Text></Pressable>
      </Animated.View>
    </View>
  );
}

const WOOD = "#B25F18", WOOD_DARK = "#6E3509", CREAM = "#FFF1CD", ROW = "#F9E2AE", INK = "#5A2D0C";
const LEN = new Set(["width", "height", "left", "top", "right", "bottom", "fontSize", "padding", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "paddingHorizontal", "paddingVertical", "margin", "marginTop", "marginBottom", "marginVertical", "marginHorizontal", "borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "gap", "minWidth", "minHeight", "maxWidth"]);
const BORDER = new Set(["borderWidth"]);
function scaleStyles(raw: Record<string, Record<string, any>>, sc: number): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of Object.keys(raw)) {
    const o: Record<string, any> = {};
    for (const p of Object.keys(raw[k])) {
      const v = raw[k][p];
      o[p] = typeof v === "number" ? (LEN.has(p) ? v * sc : BORDER.has(p) ? Math.max(1, v * sc) : v) : v;
    }
    out[k] = o;
  }
  return out;
}
const RAW: Record<string, Record<string, any>> = {
  root: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#3c7a2a", overflow: "hidden" },
  prizePanel: { position: "absolute", left: 782, top: 292, width: 505, height: 660, borderRadius: 30, backgroundColor: WOOD, borderWidth: 6, borderColor: WOOD_DARK, padding: 18, paddingTop: 54 },
  prizeInner: { flex: 1, borderRadius: 20, backgroundColor: CREAM, padding: 10, justifyContent: "space-between", borderWidth: 3, borderColor: "#E7B65E" },
  prizeRow: { flexDirection: "row-reverse", alignItems: "center", backgroundColor: ROW, borderRadius: 18, height: 88, paddingHorizontal: 12 },
  prizeIconBox: { width: 104, height: 80, alignItems: "center", justifyContent: "center" },
  prizeText: { flex: 1, paddingHorizontal: 10 },
  prizeName: { fontSize: 30, fontWeight: "900", color: INK, textAlign: "right" },
  prizeDetail: { fontSize: 21, fontWeight: "700", color: "#8A5A2B", textAlign: "right" },
  chance: { minWidth: 84, paddingVertical: 6, borderRadius: 14, backgroundColor: "#7BB63A", alignItems: "center", borderWidth: 2, borderColor: "#4E8A1E" },
  chanceText: { fontSize: 26, fontWeight: "900", color: "#fff" },
  counter: { position: "absolute", left: 95, top: 952, width: 622, height: 242, borderRadius: 26, backgroundColor: WOOD, borderWidth: 6, borderColor: WOOD_DARK, padding: 10 },
  counterTop: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: CREAM, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingVertical: 6 },
  counterLabel: { fontSize: 38, fontWeight: "900", color: INK },
  counterNum: { fontSize: 56, fontWeight: "900", color: INK, minWidth: 54, textAlign: "center" },
  counterHint: { fontSize: 22, fontWeight: "800", color: INK, textAlign: "center", backgroundColor: CREAM, paddingHorizontal: 14, paddingBottom: 6 },
  inviteBtn: { flex: 1, marginTop: 6, borderRadius: 14, backgroundColor: "#F0A81C", borderWidth: 3, borderColor: "#B36F00", alignItems: "center", justifyContent: "center" },
  inviteText: { fontSize: 28, fontWeight: "900", color: "#4A2606" },
  toast: { position: "absolute", left: 100, width: 1112, top: 925, alignItems: "center" },
  toastText: { backgroundColor: "rgba(40,20,5,0.92)", color: "#FFEFC2", fontSize: 28, fontWeight: "800", textAlign: "center", paddingHorizontal: 26, paddingVertical: 12, borderRadius: 18, overflow: "hidden" },
  overlay: { position: "absolute", left: 0, top: 0, width: W, height: H, backgroundColor: "rgba(10,25,5,0.78)", alignItems: "center", justifyContent: "center", zIndex: 50 },
  winCard: { width: 720, paddingVertical: 36, paddingHorizontal: 30, borderRadius: 44, backgroundColor: CREAM, borderWidth: 10, borderColor: WOOD, alignItems: "center" },
  winTitle: { fontSize: 66, fontWeight: "900", color: "#C0560F" },
  winIconWrap: { width: 330, height: 280, alignItems: "center", justifyContent: "center", marginVertical: 8 },
  rays: { position: "absolute", width: 300, height: 300, borderRadius: 150, borderWidth: 18, borderColor: "rgba(255,200,40,0.45)", borderStyle: "dashed" },
  winName: { fontSize: 54, fontWeight: "900", color: INK },
  winAmount: { fontSize: 76, fontWeight: "900", color: "#2C8A27" },
  winNote: { fontSize: 30, fontWeight: "800", color: "#7A5A33", marginBottom: 20, textAlign: "center" },
  winBtn: { minWidth: 360, paddingVertical: 16, borderRadius: 30, backgroundColor: "#3FAE2A", borderWidth: 5, borderColor: "#1F7A12", alignItems: "center" },
  winBtnText: { fontSize: 46, fontWeight: "900", color: "#fff" },
};
