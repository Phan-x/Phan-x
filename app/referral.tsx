import { useIsFocused } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Platform, Pressable, ScrollView, Share, Text as RNText, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { scaleStyles } from "@/lib/scale-styles";

/**
 * صفحة دعوة الأصدقاء والإحالة (3 مستويات). كل العناصر الزخرفية مقصوصة من تصميم المستخدم (assets/referral).
 * البيانات كلها حقيقية من الخادم (trpc.wallet.referralStats): الرابط، عدد الأشخاص، الأرباح، وسجل العمولات.
 * العمولات تُحتسب في الخادم فقط عند اعتماد الإدارة للإيداع (db.approveDeposit → creditReferralChain).
 * التصميم يُرسم بإحداثيات 1199×1312 ويُكبَّر/يُصغَّر بضرب المقاسات (بدون transform).
 */
// نص لا يتأثر بحجم خط النظام (يسبب التداخل) ويتقلص تلقائياً بدل أن يخرج من مكانه
const Text = (p: any) => <RNText allowFontScaling={false} {...p} />;
const W = 1199, H = 1312;
const A = {
  farmer: require("../assets/referral/farmer.png"), cow: require("../assets/referral/cow.png"), title: require("../assets/referral/title_board.png"),
  linkIcon: require("../assets/referral/link_icon.png"), btnCopy: require("../assets/referral/btn_copy.png"),
  rib: [null, require("../assets/referral/ribbon_1.png"), require("../assets/referral/ribbon_2.png"), require("../assets/referral/ribbon_3.png")] as any[],
  pill: [null, require("../assets/referral/pill_1.png"), require("../assets/referral/pill_2.png"), require("../assets/referral/pill_3.png")] as any[],
  ppl: [null, require("../assets/referral/people_1.png"), require("../assets/referral/people_2.png"), require("../assets/referral/people_3.png")] as any[],
  coins: [null, require("../assets/referral/coins_1.png"), require("../assets/referral/coins_2.png"), require("../assets/referral/coins_3.png")] as any[],
  trophy: require("../assets/referral/trophy.png"), howto: require("../assets/referral/howto_title.png"),
  btnShare: require("../assets/referral/btn_share.png"), btnInvite: require("../assets/referral/btn_invite.png"),
  daisyA: require("../assets/referral/daisy_a.png"), daisyB: require("../assets/referral/daisy_b.png"), daisyC: require("../assets/referral/daisy_c.png"), daisyD: require("../assets/referral/daisy_d.png"),
  close: require("../assets/farm/wheel/btn_close.png"),
};
// [x, y, w, h] في إحداثيات التصميم
const L: Record<string, number[]> = {
  farmer: [78, 54, 277, 259], cow: [835, 50, 314, 256], title: [330, 45, 540, 199], linkIcon: [194, 316, 86, 82], btnCopy: [816, 318, 229, 90],
  rib3: [66, 449, 316, 78], rib2: [454, 450, 313, 80], rib1: [838, 450, 296, 82],
  pill3: [93, 530, 244, 94], pill2: [482, 530, 237, 93], pill1: [865, 530, 241, 94],
  trophy: [1040, 925, 107, 101], howto: [88, 925, 388, 78], btnShare: [125, 1163, 424, 131], btnInvite: [581, 1163, 495, 131],
  daisyA: [18, 370, 73, 70], daisyB: [1118, 375, 67, 61], daisyC: [5, 1206, 94, 86], daisyD: [1101, 1207, 96, 86], close: [18, 18, 84, 84],
};
const TIERS = [
  { level: 1, rate: "10%", desc: "من إيداعات الأصدقاء\nالذين دعوتهم مباشرة", card: { left: 795, width: 385 } },
  { level: 2, rate: "5%", desc: "من إيداعات الأصدقاء\nالذين دعاهم أصدقاؤك", card: { left: 412, width: 378 } },
  { level: 3, rate: "2.5%", desc: "من إيداعات\nالدائرة الثالثة", card: { left: 20, width: 385 } },
] as const;
const STEPS = [
  "شارك رابط الدعوة مع أصدقائك",
  "يسجّل صديقك ويودع إيداعاً تؤكده الإدارة",
  "تحصل على عمولة حسب المستوى",
];

const fmt = (v: unknown, max = 4) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0.00";
  const s = n.toFixed(max).replace(/0+$/, "");
  const [i, f = ""] = s.split(".");
  return `${i}.${f.padEnd(2, "0")}`;
};
const fmtDate = (d: unknown) => {
  try { return new Date(d as any).toLocaleDateString("ar", { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; }
};

export default function ReferralScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const dims = useWindowDimensions();
  const webW = Platform.OS === "web" && typeof window !== "undefined" ? window.innerWidth : 0;
  const width = dims.width || webW || 360;
  const sc = Math.max(0.2, Math.min(width / W, 1));
  const s = useMemo(() => scaleStyles(RAW, sc, 7), [sc]);
  const px = (k: string) => { const b = L[k]; return { position: "absolute" as const, left: b[0] * sc, top: b[1] * sc, width: b[2] * sc, height: b[3] * sc }; };

  const screenFocused = useIsFocused();
  const stats = trpc.wallet.referralStats.useQuery(undefined, { subscribed: screenFocused, enabled: !!user, refetchOnWindowFocus: true, refetchInterval: 120_000 });
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<any>(null);
  useEffect(() => { if (!loading && !user) router.replace("/login" as never); }, [loading, user, router]);
  useEffect(() => () => timer.current && clearTimeout(timer.current), []);
  const show = useCallback((t: string) => { setToast(t); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 3500); }, []);

  const d = stats.data;
  const code = d?.referralCode ?? null;
  const base = (typeof window !== "undefined" && (window as any).location?.origin) || (process.env.EXPO_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
  const link = code && base ? `${base}/register?ref=${code}` : null;
  const counts = (d?.levelCounts ?? [0, 0, 0]) as number[];
  const earn = (d?.levelEarnings ?? [0, 0, 0]) as number[];

  const copy = useCallback(async () => {
    if (!link) { show("الرابط غير جاهز بعد"); return; }
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else if (Platform.OS === "web" && typeof document !== "undefined") {
        const ta = document.createElement("textarea"); ta.value = link; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      } else {
        await Share.share({ message: link }); return; // لا توجد حزمة حافظة على الهاتف: نفتح مشاركة النظام
      }
      show("تم نسخ رابط الدعوة بنجاح ✅");
    } catch { show("تعذر نسخ الرابط، حاول مرة أخرى"); }
  }, [link, show]);

  const share = useCallback(async () => {
    if (!link) { show("الرابط غير جاهز بعد"); return; }
    const text = `🌾✨ مرحباً بك في عالم مزرعة! ✨🌾

🐮 هل أنت مستعد تبدأ رحلتك في عالم الزراعة والمكافآت؟ 🌻

🎁 انضم إلى مزرعتنا واستمتع بتجربة مميزة تجمع بين:

🌱 زراعة المحاصيل والحصاد.
🐓 تربية الحيوانات وإطعامها.
💰 فرصة الحصول على أرباح ومكافآت يومية حسب نشاطك ونظام اللعبة.
💵 إمكانية طلب سحب رصيدك وفق شروط السحب المتاحة.
🏆 طوّر مزرعتك وتقدّم وافتح المزيد من المميزات!

━━━━━━━━━━━━━━

🎉 هدية الانضمام بانتظارك!

🎟️ كود الدعوة الخاص:
"${code}"

🔗 سجّل الآن عبر رابط الدعوة:

${link}
━━━━━━━━━━━━━━

🚀 لا تنتظر، ابدأ رحلتك اليوم!

🌾 ازرع محاصيلك
🐄 اعتنِ بحيواناتك
💰 تابع مكافآتك اليومية
💵 واستفد من إمكانية السحب وفق الشروط.

💚 مزرعتك، إنجازك، ورحلتك نحو النجاح!

🌻 أهلاً بك بين عائلة المزارعين! 🌻`;
    try {
      if (Platform.OS !== "web") { await Share.share({ message: text }); return; }
      if (typeof navigator !== "undefined" && (navigator as any).share) { await (navigator as any).share({ text }); return; }
      await navigator.clipboard?.writeText(text);
      show("تم نسخ رسالة الدعوة. الصقها في أي تطبيق لإرسالها ✅");
    } catch (e: any) { if (e?.name !== "AbortError") show("تعذرت المشاركة"); }
  }, [link, code, show]);

  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace("/(tabs)" as never); };
  const history = (d?.history ?? []) as any[];

  return (
    <ScrollView style={s.root} contentContainerStyle={{ alignItems: "center", paddingBottom: 24 * sc }}>
      <View style={{ width: W * sc, height: H * sc }}>
        {/* الخلفية: سماء + عشب */}
        <View style={s.sky} />
        <View style={s.grass} />
        <Image source={A.daisyA} style={px("daisyA")} resizeMode="contain" />
        <Image source={A.daisyB} style={px("daisyB")} resizeMode="contain" />

        {/* لوحة الرابط */}
        <View style={s.linkPanel}>
          <Text style={s.linkTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>رابط الدعوة الخاص بك</Text>
          <View style={s.linkBox}>
            {stats.isLoading ? <Text style={s.linkText}>…</Text> : link ? <Text style={s.linkText} selectable numberOfLines={1} ellipsizeMode="middle" adjustsFontSizeToFit minimumFontScale={0.6}>{link}</Text> : <Text style={s.linkText}>{code ? `كود الدعوة: ${code}` : "—"}</Text>}
          </View>
        </View>
        <Image source={A.linkIcon} style={px("linkIcon")} resizeMode="contain" />
        <Pressable onPress={copy} style={px("btnCopy")} accessibilityLabel="نسخ الرابط"><Image source={A.btnCopy} style={{ width: "100%", height: "100%" }} resizeMode="contain" /></Pressable>

        <Image source={A.cow} style={px("cow")} resizeMode="contain" />
        <Image source={A.farmer} style={px("farmer")} resizeMode="contain" />
        <Image source={A.title} style={px("title")} resizeMode="contain" />

        {/* بطاقات المستويات */}
        {TIERS.map((t) => (
          <View key={t.level}>
            <View style={[s.card, { left: t.card.left * sc, width: t.card.width * sc }]}>
              <View style={s.cardInner} />
            </View>
            <Image source={A.coins[t.level]} style={{ position: "absolute", left: (t.card.left + 4) * sc, top: 748 * sc, width: 92 * sc, height: 142 * sc }} resizeMode="contain" />
            <Image source={A.rib[t.level]} style={px(`rib${t.level}`)} resizeMode="contain" />
            <Image source={A.pill[t.level]} style={px(`pill${t.level}`)} resizeMode="contain" />
            <Text style={[s.cardDesc, { left: (t.card.left + 20) * sc, width: (t.card.width - 40) * sc }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{t.desc}</Text>
            <Image source={A.ppl[t.level]} style={{ position: "absolute", left: (t.card.left + t.card.width / 2 - (t.level === 3 ? 75 : t.level === 2 ? 60 : 40)) * sc, top: 716 * sc, width: (t.level === 3 ? 151 : t.level === 2 ? 120 : 79) * sc, height: (t.level === 1 ? 97 : 90) * sc }} resizeMode="contain" />
            <View style={[s.countBox, { left: (t.card.left + 100) * sc, width: (t.card.width - 135) * sc }]}>
              <Text style={s.countText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{stats.isLoading ? "…" : `${counts[t.level - 1] ?? 0} شخص`}</Text>
            </View>
          </View>
        ))}

        {/* كيف تعمل الإحالة */}
        <View style={s.howPanel}>
          <View style={s.howInner}>
            {STEPS.map((txt, i) => (
              <View key={i} style={s.stepRow}>
                <Text style={s.stepText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{txt}</Text>
                <View style={s.stepNum}><Text style={s.stepNumText}>{i + 1}</Text></View>
              </View>
            ))}
          </View>
        </View>
        <Image source={A.howto} style={px("howto")} resizeMode="contain" />

        {/* إحصائياتك */}
        <View style={s.statsPanel}>
          <Text style={s.statsTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>إحصائياتك</Text>
          <View style={s.statsCols}>
            {[3, 2, 1].map((lv) => (
              <View key={lv} style={[s.statCol, lv !== 3 && s.statDiv]}>
                <Text style={s.statLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{lv === 1 ? "أرباح المستوى الأول" : lv === 2 ? "أرباح المستوى الثاني" : "أرباح المستوى الثالث"}</Text>
                <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{fmt(earn[lv - 1], 2)} USDT</Text>
              </View>
            ))}
          </View>
        </View>
        <Image source={A.trophy} style={px("trophy")} resizeMode="contain" />

        {/* الأزرار */}
        <Pressable onPress={() => share()} style={px("btnShare")} accessibilityLabel="مشاركة الرابط"><Image source={A.btnShare} style={{ width: "100%", height: "100%" }} resizeMode="contain" /></Pressable>
        <Pressable onPress={() => share()} style={px("btnInvite")} accessibilityLabel="دعوة الآن"><Image source={A.btnInvite} style={{ width: "100%", height: "100%" }} resizeMode="contain" /></Pressable>
        <Image source={A.daisyC} style={px("daisyC")} resizeMode="contain" pointerEvents="none" />
        <Image source={A.daisyD} style={px("daisyD")} resizeMode="contain" pointerEvents="none" />

        <Pressable onPress={goBack} hitSlop={10} style={px("close")} accessibilityLabel="رجوع"><Image source={A.close} style={{ width: "100%", height: "100%" }} resizeMode="contain" /></Pressable>
        {toast ? <View style={s.toast} pointerEvents="none"><Text style={s.toastText}>{toast}</Text></View> : null}
      </View>

      {/* سجل العمولات */}
      <View style={s.history}>
        <Text style={s.historyTitle}>آخر العمولات والإيداعات المؤهلة</Text>
        {stats.isError ? <Text style={s.empty}>تعذر تحميل البيانات. اسحب للتحديث أو أعد فتح الصفحة.</Text> : null}
        {!stats.isError && history.length === 0 ? <Text style={s.empty}>{stats.isLoading ? "…" : "لا توجد عمولات بعد. ستظهر هنا عندما تؤكد الإدارة إيداعاً لأحد أصدقائك."}</Text> : null}
        {history.map((h) => (
          <View key={h.id} style={s.hRow}>
            <View style={s.hLevel}><Text style={s.hLevelText}>م{h.level}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.hName} numberOfLines={1}>{h.sourceUsername || h.sourceName || "صديق"}</Text>
              <Text style={s.hSub}>إيداع {fmt(h.depositAmount, 2)} USDT · {fmtDate(h.createdAt)}</Text>
            </View>
            <Text style={s.hAmount}>+{fmt(h.commission)} {h.currency}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const WOOD = "#A8601B", WOOD_D = "#6E3509", CREAM = "#FCE8B8", INK = "#4A2A0E";
const RAW: Record<string, Record<string, any>> = {
  root: { flex: 1, backgroundColor: "#63B52E" },
  sky: { position: "absolute", left: 0, top: 0, width: W, height: 340, backgroundColor: "#8CCDF2" },
  grass: { position: "absolute", left: 0, top: 340, width: W, height: H - 340, backgroundColor: "#63B52E" },
  linkPanel: { position: "absolute", left: 140, top: 285, width: 935, height: 155, borderRadius: 30, backgroundColor: CREAM, borderWidth: 7, borderColor: "#D99A2B" },
  linkTitle: { position: "absolute", left: 0, right: 0, top: 8, height: 46, lineHeight: 46, textAlign: "center", fontSize: 38, fontWeight: "900", color: INK },
  linkBox: { position: "absolute", left: 160, top: 58, width: 500, height: 57, borderRadius: 28, backgroundColor: "#F4E6C9", borderWidth: 3, borderColor: "#E2C98F", justifyContent: "center", paddingHorizontal: 18 },
  linkText: { fontSize: 28, lineHeight: 36, fontWeight: "800", color: "#222", textAlign: "center" },
  card: { position: "absolute", top: 465, height: 430, borderRadius: 34, backgroundColor: WOOD, borderWidth: 6, borderColor: WOOD_D },
  cardInner: { position: "absolute", left: 14, right: 14, top: 12, bottom: 12, borderRadius: 24, backgroundColor: CREAM, borderWidth: 3, borderColor: "#E6BE70" },
  cardDesc: { position: "absolute", top: 626, height: 76, lineHeight: 38, textAlign: "center", fontSize: 30, fontWeight: "900", color: INK },
  countBox: { position: "absolute", top: 822, height: 48, borderRadius: 26, backgroundColor: "#FFF4D6", borderWidth: 3, borderColor: "#E6C98C", justifyContent: "center" },
  countText: { textAlign: "center", fontSize: 32, lineHeight: 38, fontWeight: "900", color: INK },
  howPanel: { position: "absolute", left: 20, top: 935, width: 525, height: 205, borderRadius: 28, backgroundColor: WOOD, borderWidth: 6, borderColor: WOOD_D },
  howInner: { position: "absolute", left: 12, right: 12, top: 8, bottom: 8, borderRadius: 20, backgroundColor: CREAM, paddingTop: 56, paddingHorizontal: 14, justifyContent: "flex-start" },
  stepRow: { direction: "ltr", flexDirection: "row", alignItems: "center", height: 40, gap: 12 },
  stepNum: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#F28C1E", alignItems: "center", justifyContent: "center" },
  stepNumText: { fontSize: 22, lineHeight: 28, fontWeight: "900", color: "#fff" },
  stepText: { flex: 1, textAlign: "right", fontSize: 23, lineHeight: 30, fontWeight: "800", color: INK },
  statsPanel: { position: "absolute", left: 565, top: 925, width: 615, height: 215, borderRadius: 30, backgroundColor: "#1F8F2B", borderWidth: 7, borderColor: "#F2C230" },
  statsTitle: { position: "absolute", left: 90, right: 130, top: 12, height: 56, lineHeight: 56, textAlign: "center", fontSize: 44, fontWeight: "900", color: "#fff" },
  statsCols: { position: "absolute", left: 8, right: 8, top: 104, direction: "ltr", flexDirection: "row" },
  statDiv: { borderLeftWidth: 2, borderColor: "rgba(255,255,255,0.28)" },
  statCol: { alignItems: "center", flex: 1, paddingHorizontal: 4 },
  statLabel: { fontSize: 21, lineHeight: 30, width: "100%", fontWeight: "800", color: "#E9FFD8", textAlign: "center" },
  statValue: { fontSize: 31, lineHeight: 40, width: "100%", fontWeight: "900", color: "#fff", textAlign: "center" },
  toast: { position: "absolute", left: 60, width: 1079, top: 1100, alignItems: "center", zIndex: 40 },
  toastText: { backgroundColor: "rgba(35,18,4,0.94)", color: "#FFEFC2", fontSize: 32, fontWeight: "800", textAlign: "center", paddingHorizontal: 30, paddingVertical: 14, borderRadius: 20, overflow: "hidden" },
  history: { width: W - 40, borderRadius: 34, backgroundColor: WOOD, borderWidth: 6, borderColor: WOOD_D, padding: 18, marginTop: 6 },
  historyTitle: { fontSize: 40, fontWeight: "900", color: "#FFF3CC", textAlign: "center", marginBottom: 12 },
  empty: { fontSize: 28, fontWeight: "800", color: INK, textAlign: "center", backgroundColor: CREAM, borderRadius: 20, padding: 22 },
  hRow: { flexDirection: "row-reverse", alignItems: "center", backgroundColor: CREAM, borderRadius: 20, padding: 14, marginBottom: 10, gap: 14 },
  hLevel: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#7A3FD1", alignItems: "center", justifyContent: "center" },
  hLevelText: { fontSize: 26, fontWeight: "900", color: "#fff" },
  hName: { fontSize: 30, fontWeight: "900", color: INK, textAlign: "right" },
  hSub: { fontSize: 24, fontWeight: "700", color: "#8A5A2B", textAlign: "right" },
  hAmount: { fontSize: 30, fontWeight: "900", color: "#1F7A12" },
};
