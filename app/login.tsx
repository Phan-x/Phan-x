import React, { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { trpc } from "@/lib/trpc";
import * as Auth from "@/lib/_core/auth";
import { confirmAsync } from "@/lib/_core/native-alert";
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

// عناصر التصميم المقصوصة؛ المواضع بإحداثيات 1024×1536
const ART = {
  bg: require("../assets/login/bg.jpg"),
  panel: require("../assets/login/panel.png"),
  kids: require("../assets/login/kids.png"),
  title: require("../assets/login/title.png"),
  email: require("../assets/login/ribbon-email.png"),
  pass: require("../assets/login/ribbon-password.png"),
  button: require("../assets/login/button.png"),
  mail: require("../assets/login/mail.png"),
  lock: require("../assets/login/lock.png"),
  close: require("../assets/login/close.png"),
  milk: require("../assets/login/milk.png"),
  hay: require("../assets/login/hay.png"),
};
type Box = [number, number, number, number];
const at = (k: number, [x, y, w, h]: Box) => ({ position: "absolute" as const, left: x * k, top: y * k, width: w * k, height: h * k });
function Art({ k, src, box }: { k: number; src: number; box: Box }) {
  return <Image source={src} resizeMode="stretch" fadeDuration={0} style={[at(k, box), { pointerEvents: "none" }]} />;
}

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState("");
  const [countryCode, setCountryCode] = useState("+966");
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const { width } = useWindowDimensions();
  const k = Math.min(width, 520) / 1024;
  // الأرقام فقط = دخول برقم الهاتف (مع رمز الدولة)، وغير ذلك بريد إلكتروني
  const isPhone = /^\+?[\d\s]{3,}$/.test(identifier.trim());

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async (data) => {
      if (!data.token) {
        setLoading(false);
        setStatus({ ok: false, text: "تعذر إنشاء جلسة تسجيل الدخول. يرجى المحاولة مرة أخرى." });
        return;
      }
      // Save the JWT before changing routes so the auth guard can authenticate immediately.
      await Auth.setSessionToken(data.token);
      await Auth.setUserInfo(data.user as any);

      const verified = await isIdentityVerified(data.user.id);
      setStatus({ ok: true, text: "تم تسجيل الدخول بنجاح" });
      await new Promise((r) => setTimeout(r, 700));
      setLoading(false);
      router.replace(verified ? "/(tabs)" : "/verify-identity");
    },
    onError: async (err) => {
      setLoading(false);
      const text = err.message || "بيانات تسجيل الدخول غير صحيحة";
      setStatus({ ok: false, text });
      // استعادة كلمة المرور تبقى متاحة من نافذة الخطأ دون رابط دائم في الصفحة
      if (text.includes("كلمة المرور") && (await confirmAsync("تعذر تسجيل الدخول", `${text}\nهل تريد استعادة كلمة المرور؟`, "استعادة كلمة المرور"))) {
        router.push("/forgot-password");
      }
    },
  });

  const handleLogin = async () => {
    setStatus(null);
    const value = identifier.trim();
    const digits = value.replace(/\s/g, "");
    const finalIdentifier = isPhone ? (digits.startsWith("+") ? digits : `${countryCode}${digits}`) : value;

    if (!value) return setStatus({ ok: false, text: "يرجى إدخال البريد الإلكتروني" });
    if (!isPhone && !/^\S+@\S+\.\S+$/.test(value) && value.includes("@")) return setStatus({ ok: false, text: "صيغة البريد الإلكتروني غير صحيحة" });
    if (!password) return setStatus({ ok: false, text: "يرجى إدخال كلمة المرور" });

    setLoading(true);
    loginMutation.mutate({ identifier: finalIdentifier, password });
  };

  const fontSize = Math.max(11, 32 * k);
  const fieldBox = { borderRadius: 30 * k, borderWidth: Math.max(1.5, 6 * k) };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={{ width: 1024 * k, height: 1536 * k, overflow: "hidden" }}>
            <Art k={k} src={ART.bg} box={[0, 0, 1024, 1536]} />
            <Art k={k} src={ART.panel} box={[59, 489, 902, 835]} />
            <Art k={k} src={ART.kids} box={[186, 8, 617, 344]} />
            <Art k={k} src={ART.title} box={[135, 311, 758, 188]} />
            <Art k={k} src={ART.email} box={[487, 520, 404, 86]} />
            <Art k={k} src={ART.pass} box={[502, 765, 401, 82]} />

            <View style={[at(k, [126, 608, 774, 130]), styles.field, fieldBox]}>
              <Image source={ART.mail} resizeMode="contain" style={{ width: 92 * k, height: 80 * k, marginLeft: 18 * k }} />
              {isPhone && !identifier.trim().startsWith("+") ? (
                <Pressable onPress={() => setShowCountryPicker(true)} accessibilityLabel="رمز الدولة" style={{ paddingHorizontal: 12 * k }}>
                  <Text style={[styles.code, { fontSize }]}>{COUNTRY_CODES.find((c) => c.code === countryCode)?.flag} {countryCode} ▾</Text>
                </Pressable>
              ) : null}
              <TextInput underlineColorAndroid="transparent" style={[styles.input, noOutline, { fontSize, paddingRight: 34 * k }]} value={identifier} onChangeText={setIdentifier} placeholder="أدخل البريد الإلكتروني" placeholderTextColor="#9C9184" accessibilityLabel="البريد الإلكتروني أو رقم الهاتف" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textAlign="right" />
            </View>

            <View style={[at(k, [126, 846, 774, 130]), styles.field, fieldBox]}>
              <Image source={ART.lock} resizeMode="contain" style={{ width: 100 * k, height: 112 * k, marginLeft: 14 * k }} />
              <TextInput underlineColorAndroid="transparent" style={[styles.input, noOutline, { fontSize, paddingRight: 16 * k }]} value={password} onChangeText={setPassword} onSubmitEditing={() => !loading && handleLogin()} placeholder="أدخل كلمة المرور" placeholderTextColor="#9C9184" accessibilityLabel="كلمة المرور" secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} textAlign="right" />
              <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={8} style={{ paddingHorizontal: 28 * k, height: "100%", justifyContent: "center" }}>
                <Text style={[styles.show, { fontSize: fontSize * 1.05 }]}>{showPassword ? "إخفاء" : "إظهار"}</Text>
              </Pressable>
            </View>

            {status ? (
              <View accessibilityLiveRegion="polite" style={[at(k, [126, 977, 774, 48]), styles.center]}>
                <Text numberOfLines={2} adjustsFontSizeToFit style={{ color: status.ok ? "#1E7B16" : "#B3261E", fontWeight: "900", fontSize: Math.max(10, 26 * k), textAlign: "center" }}>{status.text}</Text>
              </View>
            ) : null}

            <Pressable onPress={handleLogin} disabled={loading} accessibilityRole="button" accessibilityLabel="تسجيل الدخول" style={({ pressed }) => [at(k, [137, 1026, 752, 149]), (pressed || loading) && styles.pressed]}>
              <Image source={ART.button} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
              {loading ? <ActivityIndicator color="#fff" style={StyleSheet.absoluteFill} /> : null}
            </Pressable>

            <Pressable onPress={() => router.push("/register")} accessibilityRole="link" style={[at(k, [200, 1195, 624, 80]), styles.register, { gap: 30 * k }]}>
              <View style={[styles.line, { width: 90 * k }]} />
              <Text style={[styles.registerText, { fontSize: Math.max(13, 40 * k) }]}>إنشاء حساب جديد</Text>
              <View style={[styles.line, { width: 90 * k }]} />
            </Pressable>

            <Art k={k} src={ART.milk} box={[3, 1264, 178, 257]} />
            <Art k={k} src={ART.hay} box={[861, 1302, 163, 234]} />
            {router.canGoBack() ? (
              <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="إغلاق" style={at(k, [902, 22, 99, 100])}>
                <Image source={ART.close} style={{ width: "100%", height: "100%" }} />
              </Pressable>
            ) : null}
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
  field: { flexDirection: "row", alignItems: "center", backgroundColor: "#FCF1DC", borderColor: "#EBC17E", overflow: "hidden" },
  input: { flex: 1, minWidth: 0, height: "100%", color: "#5A3A12", fontWeight: "700", paddingVertical: 0 },
  code: { color: "#5A3A12", fontWeight: "800" },
  show: { color: "#C46F00", fontWeight: "900" },
  center: { alignItems: "center", justifyContent: "center" },
  register: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  registerText: { color: "#2F6B12", fontWeight: "900" },
  line: { height: 2, borderRadius: 2, backgroundColor: "#8A5A24" },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", alignItems: "center", padding: 30 },
  list: { flexGrow: 0, maxHeight: "80%", width: 260, backgroundColor: "#FFF6E2", borderRadius: 18 },
  option: { flexDirection: "row", justifyContent: "space-between", padding: 13 },
});
