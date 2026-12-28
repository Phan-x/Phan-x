import { useState } from "react";
import { Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { notify } from "@/lib/_core/native-alert";

/*
 * ⚠️ REPLACE THESE with the real support contact details before
 * publishing. TELEGRAM_USERNAME without the "@" (e.g. "CwaAXSupport"),
 * PHONE_NUMBER in international format with no spaces or "+" (e.g.
 * "9665XXXXXXXX") since that's what wa.me / tel: links require.
 */
const TELEGRAM_USERNAME = "CwaAXx";
/** الدعم المباشر غير مفعّل بعد: الزر يعرض رسالة «قريباً». غيّرها إلى true لإعادة فتح محادثة تليجرام. */
const LIVE_CHAT_ENABLED = false;

/*
 * Instant, automated Q&A about the app itself. Each entry has keywords
 * used to match a free-typed question to a ready answer — no admin,
 * no database, no waiting. If nothing matches, the user is pointed to
 * Telegram / WhatsApp directly.
 */
const A = {
  bg: require("../assets/support/bg.jpg"), back: require("../assets/support/back.png"),
  title: require("../assets/support/title.png"), faq: require("../assets/support/faq.png"),
  farmer: require("../assets/support/farmer.png"), phones: require("../assets/support/phones.png"),
  agent: require("../assets/support/agent.png"), coins: require("../assets/support/coins.png"),
  l: require("../assets/support/card_l.png"), m: require("../assets/support/card_m.png"), r: require("../assets/support/card_r.png"),
};

type Faq = { keywords: string[]; q: string; a: string; icon?: number; go?: { label: string; route: string } };
// المحفظة الجديدة: فيها الإيداع والسحب وسجل العمليات
const WALLET = "/(tabs)/assets";
const history = { label: "فتح سجل العمليات", route: WALLET };
const wallet = { label: "فتح المحفظة", route: WALLET };
const WITHDRAW_TIME = "السحب متاح دائماً، ويستغرق تنفيذ عملية السحب 24 ساعة.";

// الأسئلة الثمانية المعروضة (بترتيب عمودين كما في التصميم)
const MAIN: Faq[] = [
  { q: "كيف أضيف رصيداً؟", keywords: ["إيداع", "ايداع", "أضيف رصيد", "اضيف رصيد", "شحن"], icon: require("../assets/support/wallet.png"), go: { label: "فتح صفحة الإيداع", route: `${WALLET}?action=deposit` }, a: "افتح صفحة الإيداع، اختر الشبكة، ثم حوّل المبلغ إلى العنوان الظاهر. بعد إرسال الأموال يتم تحديث رصيدك تلقائياً." },
  { q: "كيف أسجل حساباً جديداً؟", keywords: ["حساب جديد", "تسجيل حساب"], icon: require("../assets/support/register.png"), a: "من شاشة تسجيل الدخول اضغط إنشاء حساب، ثم أدخل البيانات المطلوبة. إذا كنت مسجلاً حالياً فسجّل الخروج أولاً." },
  { q: "كيف أسحب رصيدي؟", keywords: ["أسحب", "اسحب"], icon: require("../assets/support/usdt.png"), go: wallet, a: "افتح المحفظة واضغط سحب، ثم اختر الشبكة وأدخل عنوان محفظتك والمبلغ وأكّد الطلب. " + WITHDRAW_TIME },
  { q: "كم تستغرق عملية السحب؟", keywords: ["مدة السحب", "تستغرق"], icon: require("../assets/support/clock.png"), go: wallet, a: WITHDRAW_TIME + " ويمكنك متابعة حالة الطلب من سجل العمليات في المحفظة." },
  { q: "ما هي شبكة السحب؟", keywords: ["شبكة"], icon: require("../assets/support/globe.png"), a: "شبكة التحويل هي البلوكتشين الذي تنتقل عليه العملة، مثل TRC20 أو BEP20، ويجب أن تطابق شبكة عنوان محفظتك وإلا قد تضيع الأموال. " + WITHDRAW_TIME },
  { q: "ماذا أفعل إذا تأخر الرصيد؟", keywords: ["تأخر", "معلق", "ما اجى"], icon: require("../assets/support/help.png"), go: history, a: "يتم تحديث رصيدك تلقائياً بعد إرسال الأموال. تحقق من حالة العملية في سجل العمليات، وإذا تأخر الرصيد أكثر من يوم فافتح محادثة مباشرة مع الدعم." },
  { q: "كيف أتابع أرباحي؟", keywords: ["أرباح", "ارباح"], icon: require("../assets/support/chart.png"), go: history, a: "تظهر حركات حسابك في سجل العمليات، وأرباح الإحالة تظهر في صفحة الإحالة والمكافآت." },
  { q: "كيف أغير كلمة المرور؟", keywords: ["كلمة المرور", "الباسورد", "كلمة السر"], icon: require("../assets/support/lock.png"), go: { label: "تغيير كلمة المرور", route: "/change-password" }, a: "من الإعدادات اضغط تغيير كلمة المرور، ثم أدخل الحالية والجديدة وتأكيدها." },
];

// إجابات إضافية للأسئلة المكتوبة يدوياً
const EXTRA: Faq[] = [
  { keywords: ["سجل", "العمليات", "تاريخ المعاملات", "الحركات"], q: "أين أجد سجل العمليات؟", go: history, a: "افتح المحفظة وستجد سجل العمليات فيها، وفيه الإيداع والسحب والتحويلات مع حالة كل عملية." },
  { keywords: ["مصادقة ثنائية", "2fa", "تحقق بخطوتين"], q: "كيف أفعّل المصادقة الثنائية؟", a: "من الإعدادات → المصادقة الثنائية، فعّل المفتاح. (ملاحظة: هذه الميزة قيد التطوير ولم تُفعَّل بشكل كامل بعد.)" },
  { keywords: ["عملة", "اللغة", "لغة التطبيق"], q: "كيف أغيّر العملة أو اللغة؟", a: "من الإعدادات → العملة الأصلية أو اللغة، اختر ما يناسبك ويُحفظ تلقائياً." },
  { keywords: ["طلبي معلق", "لسا ما اجى", "متى يوافق", "تأخر الطلب"], q: "طلبي معلّق منذ فترة، متى يُعتمد؟", go: history, a: "رصيد الإيداع يُحدَّث تلقائياً بعد إرسال الأموال، وتنفيذ السحب يستغرق 24 ساعة. تابع حالة طلبك من سجل العمليات، وإذا تأخر أكثر من ذلك تواصل معنا مباشرة." },
  { keywords: ["رسوم", "عمولة"], q: "هل توجد رسوم على العمليات؟", a: "الرسوم إن وجدت تظهر بوضوح قبل تأكيد أي عملية إيداع أو سحب داخل التطبيق." },
];

const findAnswer = (text: string) => [...MAIN, ...EXTRA].find((f) => f.keywords.some((k) => text.toLowerCase().includes(k.toLowerCase())));

const ratio = (src: number) => { const s = Image.resolveAssetSource?.(src); return s?.width ? s.width / s.height : undefined; };
// صورة بعرض محدد مع الحفاظ على أبعادها الأصلية (r = العرض ÷ الارتفاع)
const Pic = ({ src, w, r }: { src: number; w: number; r: number }) => <Image source={src} style={{ width: w, height: w / (ratio(src) ?? r) }} resizeMode="contain" />;

export default function SupportScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const W = Math.min(width - 20, 880);
  const two = W >= 660;
  const k = Math.min(W / 420, 1.5);
  const [active, setActive] = useState<Faq | null>(null);
  const [message, setMessage] = useState("");

  const openTelegram = () => {
    if (!LIVE_CHAT_ENABLED) {
      notify("خدمة الدعم المباشر قريباً ❤️", "نعمل على تجهيز خدمة الدعم لتقديم أفضل تجربة لكم. ترقبوا إطلاقها قريباً!");
      return;
    }
    Linking.openURL(`https://t.me/${TELEGRAM_USERNAME}`).catch(() => notify("تعذر الفتح", "تأكد من تثبيت تطبيق تليجرام."));
  };
  const send = () => {
    const q = message.trim();
    if (!q) { notify("اكتب رسالة", "أدخل سؤالك أولاً."); return; }
    const found = findAnswer(q);
    setMessage("");
    setActive({ q, keywords: [], a: found?.a ?? "لم أجد إجابة جاهزة لسؤالك. افتح محادثة مباشرة مع فريق الدعم.", go: found?.go });
  };
  const list = two ? MAIN : [0, 1, 2, 4, 3, 5, 6, 7].map((i) => MAIN[i]);

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={s.root}>
        <Image source={A.bg} style={s.bg} resizeMode="cover" />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
          <View style={{ width: W, direction: "ltr", alignItems: "center", gap: 10 }}>
            <Pic src={A.title} w={Math.min(W * 0.72, 560)} r={3.7} />
            <Pressable onPress={() => router.back()} accessibilityLabel="رجوع" hitSlop={10} style={s.back}>
              <Pic src={A.back} w={28} r={1} />
            </Pressable>

            <View style={[s.panel, s.row]}>
              <Pic src={A.farmer} w={76 * k} r={1.1} />
              <View style={s.flex}>
                <Text style={[s.h2, { fontSize: 15 * k }]}>نحن هنا لمساعدتك في أي وقت</Text>
                <Text style={[s.p, { fontSize: 11 * k }]}>فريق الدعم جاهز للإجابة على جميع استفساراتك</Text>
              </View>
              <Pic src={A.phones} w={54 * k} r={1.05} />
            </View>

            <Pic src={A.faq} w={Math.min(W * 0.68, 520)} r={6} />

            <View style={s.grid}>
              {list.map((f) => (
                <Pressable key={f.q} accessibilityRole="button" onPress={() => setActive(f)} style={({ pressed }) => [s.card, { width: two ? (W - 8) / 2 : W }, pressed && s.pressed]}>
                  <View style={s.cardRow}>
                    <Image source={A.l} style={s.capL} resizeMode="stretch" />
                    <Image source={A.m} style={s.capM} resizeMode="stretch" />
                    <Image source={A.r} style={s.capR} resizeMode="stretch" />
                  </View>
                  <View style={s.cardContent} pointerEvents="none">
                    <View style={{ width: 74 }} />
                    <Text style={s.q}>{f.q}</Text>
                    <Image source={f.icon!} style={s.icon} resizeMode="contain" />
                  </View>
                </Pressable>
              ))}
            </View>

            <View style={s.panel}>
              <Text style={[s.h2, { fontSize: 18 * k }]}>تواصل معنا مباشرة</Text>
              <Text style={[s.p, { fontSize: 12 * k }]}>إذا لم تجد ما تبحث عنه، فريق الدعم جاهز لمساعدتك</Text>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Pic src={A.agent} w={W * 0.42} r={1.1} />
                <Pic src={A.coins} w={W * 0.27} r={0.68} />
              </View>
              <Pressable accessibilityRole="button" onPress={openTelegram} style={({ pressed }) => [s.green, pressed && s.pressed]}>
                <Text style={s.greenText}>فتح محادثة مباشرة</Text>
                <MaterialIcons name="chat" size={22} color="#fff" />
              </Pressable>
            </View>
          </View>
        </ScrollView>

        <Modal visible={!!active} transparent animationType="fade" onRequestClose={() => setActive(null)}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.backdrop}>
            <View style={s.sheet}>
              <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
                <Text style={[s.h2, { fontSize: 18 }]}>{active?.q}</Text>
                <Text style={[s.p, s.answer]}>{active?.a}</Text>
              </ScrollView>
              {active?.go ? (
                <Pressable style={s.green} onPress={() => { const base = active.go!.route; const r = base.includes("?") ? `${base}&t=${Date.now()}` : base; setActive(null); router.push(r as never); }}>
                  <Text style={s.greenText}>{active.go.label}</Text>
                </Pressable>
              ) : null}
              <View style={s.row}>
                <Pressable onPress={send} style={s.send} accessibilityLabel="إرسال"><MaterialIcons name="send" size={20} color="#fff" style={{ transform: [{ scaleX: -1 }] }} /></Pressable>
                <TextInput value={message} onChangeText={setMessage} onSubmitEditing={send} placeholder="اكتب سؤالاً آخر..." placeholderTextColor="#9A7B55" style={s.input} textAlign="right" />
              </View>
              <Pressable onPress={() => setActive(null)} style={s.close}><Text style={s.p}>إغلاق</Text></Pressable>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#6FAE22", overflow: "hidden" },
  bg: { position: "absolute", width: "100%", height: "100%" },
  content: { alignItems: "center", paddingVertical: 8, paddingBottom: 28 },
  back: { position: "absolute", left: 0, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: "#B9691F", alignItems: "center", justifyContent: "center" },
  panel: { width: "100%", backgroundColor: "#FFE9B8", borderColor: "#E8A52E", borderWidth: 3, borderRadius: 24, padding: 10, gap: 8, elevation: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  h2: { color: "#4A2508", fontWeight: "900", textAlign: "center", writingDirection: "rtl" },
  p: { color: "#5C3716", fontWeight: "600", textAlign: "center", writingDirection: "rtl" },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { height: 64 },
  cardRow: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row" },
  capL: { width: 74, height: 64 }, capM: { flex: 1, height: 64 }, capR: { width: 28, height: 64 },
  cardContent: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row", alignItems: "center" },
  icon: { width: 46, height: 46, marginRight: 8 },
  q: { flex: 1, paddingHorizontal: 4, color: "#4A2508", fontSize: 15, fontWeight: "900", textAlign: "center", writingDirection: "rtl" },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  green: { flexDirection: "row", gap: 8, alignSelf: "center", minHeight: 50, paddingHorizontal: 30, borderRadius: 25, backgroundColor: "#2E9E2A", borderWidth: 2, borderColor: "#A6E36B", alignItems: "center", justifyContent: "center" },
  greenText: { color: "#fff", fontSize: 17, fontWeight: "900" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 18 },
  sheet: { width: "100%", maxWidth: 480, maxHeight: "90%", alignSelf: "center", backgroundColor: "#FFF1CF", borderColor: "#E8A52E", borderWidth: 3, borderRadius: 24, padding: 16, gap: 12 },
  answer: { fontSize: 15, lineHeight: 26, marginTop: 10 },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: 23, backgroundColor: "#fff", paddingHorizontal: 16, color: "#4A2508" },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#2E9E2A", alignItems: "center", justifyContent: "center" },
  close: { alignSelf: "center", padding: 8 },
});
