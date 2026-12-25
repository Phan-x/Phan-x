import React, { useEffect, useState } from "react";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { trpc } from "@/lib/trpc";
import * as Auth from "@/lib/_core/auth";
import { isIdentityVerified } from "@/lib/identity-verification";

const COUNTRY_CODES = [
  { code: "+966", flag: "🇸🇦", name: "السعودية" },
  { code: "+971", flag: "🇦🇪", name: "الإمارات" },
  { code: "+965", flag: "🇰🇼", name: "الكويت" },
  { code: "+973", flag: "🇧🇭", name: "البحرين" },
  { code: "+974", flag: "🇶🇦", name: "قطر" },
  { code: "+968", flag: "🇴🇲", name: "عُمان" },
  { code: "+20", flag: "🇪🇬", name: "مصر" },
  { code: "+962", flag: "🇯🇴", name: "الأردن" },
  { code: "+961", flag: "🇱🇧", name: "لبنان" },
  { code: "+964", flag: "🇮🇶", name: "العراق" },
  { code: "+963", flag: "🇸🇾", name: "سوريا" },
  { code: "+967", flag: "🇾🇪", name: "اليمن" },
  { code: "+212", flag: "🇲🇦", name: "المغرب" },
  { code: "+216", flag: "🇹🇳", name: "تونس" },
  { code: "+213", flag: "🇩🇿", name: "الجزائر" },
  { code: "+218", flag: "🇱🇾", name: "ليبيا" },
  { code: "+249", flag: "🇸🇩", name: "السودان" },
  { code: "+1", flag: "🇺🇸", name: "الولايات المتحدة" },
  { code: "+44", flag: "🇬🇧", name: "بريطانيا" },
  { code: "+90", flag: "🇹🇷", name: "تركيا" },
];

const noOutline: any = { outlineStyle: "none", outlineWidth: 0 };

// عناصر التصميم المقصوصة؛ الإحداثيات على لوحة 1024×1784
const ART = {
  bg: require("../assets/register/bg.jpg"),
  panel: require("../assets/register/panel.png"),
  kids: require("../assets/register/kids.png"),
  title: require("../assets/register/title.png"),
  rEmail: require("../assets/register/ribbon-email.png"),
  rPhone: require("../assets/register/ribbon-blank.png"),
  rPass: require("../assets/register/ribbon-password.png"),
  rConfirm: require("../assets/register/ribbon-confirm.png"),
  rRef: require("../assets/register/ribbon-referral.png"),
  mail: require("../assets/register/mail.png"),
  lock: require("../assets/register/lock.png"),
  shield: require("../assets/register/shield.png"),
  gift: require("../assets/register/gift.png"),
  button: require("../assets/register/button.png"),
  close: require("../assets/register/close.png"),
  milk: require("../assets/register/milk.png"),
  hay: require("../assets/register/hay.png"),
};
type Box = number[];
const at = (k: number, [x, y, w, h]: Box) => ({ position: "absolute" as const, left: x * k, top: y * k, width: w * k, height: h * k });
function Art({ k, src, box }: { k: number; src: number; box: Box }) {
  return <Image source={src} resizeMode="stretch" fadeDuration={0} style={[at(k, box), { pointerEvents: "none" }]} />;
}
function Field({ k, y, lead, shown, onToggle, ...input }: TextInputProps & { k: number; y: number; lead?: React.ReactNode; shown?: boolean; onToggle?: () => void }) {
  const fontSize = Math.max(11, 31 * k);
  return (
    <View style={[at(k, [134, y, 758, 104]), styles.field, { borderRadius: 30 * k, borderWidth: Math.max(1.5, 5 * k) }]}>
      {/* مساحة الأيقونة المرسومة فوق الحقل */}
      {lead ?? <View style={{ width: 132 * k }} />}
      <TextInput {...input} underlineColorAndroid="transparent" placeholderTextColor="#9C8468" autoCapitalize="none" autoCorrect={false} textAlign="right" accessibilityLabel={input.accessibilityLabel ?? input.placeholder} style={[styles.input, noOutline, { fontSize, paddingRight: 28 * k }]} />
      {onToggle ? (
        <Pressable onPress={onToggle} hitSlop={8} style={[styles.toggle, { gap: 6 * k, paddingHorizontal: 14 * k, marginRight: 14 * k }]}>
          <MaterialIcons name={shown ? "visibility-off" : "visibility"} size={44 * k} color="#D98E04" />
          <Text style={[styles.brown, { fontSize: fontSize * 0.95 }]}>{shown ? "إخفاء" : "إظهار"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ ref?: string }>();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState("+966");
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");

  // Pre-fill the referral code when someone opens a shared referral link
  // like /register?ref=CWAAX-AHMED928, so they don't have to type it in.
  useEffect(() => {
    if (params.ref && !referralCode) {
      setReferralCode(String(params.ref));
    }
  }, [params.ref]);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const fail = (text: string) => setStatus({ ok: false, text });
  const { width } = useWindowDimensions();
  const k = Math.min(width, 520) / 1024;

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async (data) => {
      if (!data.token) {
        setLoading(false);
        fail("تعذر إنشاء جلسة تسجيل الدخول. يرجى المحاولة مرة أخرى.");
        return;
      }

      // Persist the session and seed auth.me before navigation so AuthGate
      // never sees an empty user during the route transition.
      await Auth.setSessionToken(data.token);
      await Auth.setUserInfo(data.user as any);
      utils.auth.me.setData(undefined, data.user);

      // Verification remains local, but is scoped to this newly created account.
      // A different account on the same device will have its own verification key.
      const verified = await isIdentityVerified(data.user.id);
      setStatus({ ok: true, text: "تم إنشاء الحساب بنجاح" });
      await new Promise((r) => setTimeout(r, 700));
      setLoading(false);
      router.replace(verified ? "/(tabs)" : "/verify-identity");
    },
    onError: (err) => {
      setLoading(false);
      // Prefer the server message (now correctly passed for validation errors).
      const msg =
        err?.message &&
        err.message !== "حدث خطأ غير متوقع، الرجاء المحاولة مرة أخرى"
          ? err.message
          : "تعذر إنشاء الحساب. تحقق من البيانات أو جرّب بريداً إلكترونياً آخر.";
      fail(msg);
    },
  });

  const handleRegister = async () => {
    setStatus(null);
    const digits = phone.replace(/\s/g, "");
    if (!email.trim()) {
      fail("يرجى إدخال البريد الإلكتروني");
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      fail("صيغة البريد الإلكتروني غير صحيحة");
      return;
    }

    // الهاتف اختياري كما في النظام الحالي، ويُفحص إن أُدخل
    if (digits && (!/^\d{6,14}$/.test(digits) || !COUNTRY_CODES.some((c) => c.code === countryCode))) {
      fail("رقم الهاتف غير صحيح. أدخل الأرقام دون رمز الدولة");
      return;
    }

    if (!password) {
      fail("يرجى إدخال كلمة المرور");
      return;
    }

    if (password.length < 8) {
      fail("يجب أن تكون كلمة المرور 8 أحرف على الأقل");
      return;
    }

    if (password !== confirmPassword) {
      fail("كلمتا المرور غير متطابقتين");
      return;
    }

    setLoading(true);

    // توليد اسم مستخدم تلقائياً من جزء البريد قبل @
    const emailLocal = email.trim().split("@")[0] || "user";
    const autoUsername = emailLocal
      .replace(/[^a-zA-Z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 60) || "user";
    const finalUsername =
      autoUsername.length >= 3 ? autoUsername : `${autoUsername}${Date.now().toString().slice(-4)}`;

    registerMutation.mutate({
      name: finalUsername,
      username: finalUsername,
      email: email.trim(),
      password,
      referralCode: referralCode.trim() || undefined,
      phone: digits ? `${countryCode}${digits}` : undefined,
    });
  };

  const small = Math.max(10, 26 * k);
  const phoneLead = (
    <Pressable onPress={() => setShowCountryPicker(true)} accessibilityLabel="رمز الدولة" style={[styles.toggle, { marginLeft: 14 * k, paddingHorizontal: 14 * k, gap: 6 * k }]}>
      <Text style={[styles.brown, { fontSize: Math.max(11, 31 * k) }]}>{COUNTRY_CODES.find((c) => c.code === countryCode)?.flag} {countryCode} ▾</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={{ width: 1024 * k, height: 1784 * k, overflow: "hidden" }}>
            <Art k={k} src={ART.bg} box={[0, 0, 1024, 1784]} />
            <Art k={k} src={ART.panel} box={[71, 397, 886, 1318]} />
            <Art k={k} src={ART.kids} box={[237, 30, 548, 260]} />
            <Art k={k} src={ART.title} box={[149, 0, 718, 413]} />
            <Art k={k} src={ART.rEmail} box={[502, 439, 392, 74]} />
            <Art k={k} src={ART.rPhone} box={[502, 631, 392, 74]} />
            <Art k={k} src={ART.rPass} box={[502, 819, 392, 74]} />
            <Art k={k} src={ART.rConfirm} box={[502, 1014, 392, 74]} />
            <Art k={k} src={ART.rRef} box={[502, 1203, 392, 74]} />
            <View style={[at(k, [503, 632, 390, 68]), styles.center]}>
              <Text style={[styles.ribbonText, { fontSize: 36 * k }]}>رقم الهاتف</Text>
            </View>

            <Field k={k} y={508} placeholder="أدخل البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" />
            <Field k={k} y={696} placeholder="رقم الهاتف (اختياري)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" lead={phoneLead} />
            <Field k={k} y={884} placeholder="أدخل كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
            <Field k={k} y={1081} placeholder="أعد إدخال كلمة المرور" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showConfirmPassword} shown={showConfirmPassword} onToggle={() => setShowConfirmPassword(!showConfirmPassword)} />
            <Field k={k} y={1269} placeholder="اختياري" accessibilityLabel="كود الإحالة" value={referralCode} onChangeText={setReferralCode} />

            <Art k={k} src={ART.mail} box={[156, 517, 100, 77]} />
            <Art k={k} src={ART.lock} box={[154, 865, 105, 120]} />
            <Art k={k} src={ART.shield} box={[149, 1062, 112, 125]} />
            <Art k={k} src={ART.gift} box={[147, 1249, 120, 116]} />

            <View accessibilityLiveRegion="polite" style={[at(k, [134, 1378, 758, 70]), styles.center]}>
              <Text numberOfLines={2} adjustsFontSizeToFit style={{ textAlign: "center", fontWeight: "800", fontSize: status ? small : small * 0.85, color: !status ? "#8A6A45" : status.ok ? "#1E7B16" : "#B3261E" }}>
                {status ? status.text : "بإنشاء الحساب، أنت توافق على الشروط والأحكام وسياسة الخصوصية."}
              </Text>
            </View>

            <Pressable onPress={handleRegister} disabled={loading} accessibilityRole="button" accessibilityLabel="إنشاء حساب" style={({ pressed }) => [at(k, [192, 1451, 652, 130]), (pressed || loading) && styles.pressed]}>
              <Image source={ART.button} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
              {loading ? <ActivityIndicator color="#fff" style={StyleSheet.absoluteFill} /> : null}
            </Pressable>

            <Pressable onPress={() => router.push("/login")} accessibilityRole="link" style={[at(k, [240, 1590, 544, 76]), styles.link, { gap: 28 * k }]}>
              <View style={[styles.line, { width: 90 * k }]} />
              <Text style={[styles.brown, { fontSize: Math.max(13, 36 * k) }]}>تسجيل الدخول</Text>
              <View style={[styles.line, { width: 90 * k }]} />
            </Pressable>

            <Art k={k} src={ART.milk} box={[0, 1486, 159, 261]} />
            <Art k={k} src={ART.hay} box={[827, 1513, 197, 256]} />
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))} hitSlop={10} accessibilityLabel="إغلاق" style={at(k, [911, 16, 98, 98])}>
              <Image source={ART.close} style={{ width: "100%", height: "100%" }} />
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={showCountryPicker} transparent animationType="fade" onRequestClose={() => setShowCountryPicker(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowCountryPicker(false)}>
          <ScrollView style={styles.list}>
            {COUNTRY_CODES.map((c) => (
              <Pressable key={c.name} onPress={() => { setCountryCode(c.code); setShowCountryPicker(false); }} style={[styles.option, c.code === countryCode && { backgroundColor: "#F6DFAE" }]}>
                <Text style={styles.code}>{c.code}</Text>
                <Text style={styles.code}>{c.name} {c.flag}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: "#5FA52E" },
  scroll: { flexGrow: 1, alignItems: "center" },
  field: { flexDirection: "row", alignItems: "center", backgroundColor: "#FCF1DC", borderColor: "#EBC17E" },
  input: { flex: 1, minWidth: 0, height: "100%", color: "#5A3A12", fontWeight: "700", paddingVertical: 0 },
  toggle: { flexDirection: "row", alignItems: "center", backgroundColor: "#F8E5BD", borderRadius: 99, paddingVertical: 3 },
  brown: { color: "#7A4A0E", fontWeight: "900" },
  ribbonText: { color: "#FFF6E2", fontWeight: "900" },
  code: { color: "#5A3A12", fontWeight: "800" },
  center: { alignItems: "center", justifyContent: "center" },
  link: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  line: { height: 2, borderRadius: 2, backgroundColor: "#8A5A24" },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 30 },
  list: { flexGrow: 0, maxHeight: "80%", width: 260, backgroundColor: "#FFF6E2", borderRadius: 18 },
  option: { flexDirection: "row", justifyContent: "space-between", padding: 13 },
});
