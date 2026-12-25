import React, { useEffect, useState } from "react";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { trpc } from "@/lib/trpc";
import * as Auth from "@/lib/_core/auth";
import { isIdentityVerified } from "@/lib/identity-verification";

const noOutline: any = { outlineStyle: "none", outlineWidth: 0 };

// عناصر التصميم المقصوصة؛ الإحداثيات على لوحة 1024×1784
const ART = {
  bg: require("../assets/register/bg.jpg"),
  panel: require("../assets/register/panel.png"),
  kids: require("../assets/register/kids.png"),
  title: require("../assets/register/title.png"),
  rEmail: require("../assets/register/ribbon-email.png"),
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
// كل حقل: الأيقونة يميناً، ثم النص، ثم زر الإظهار يساراً.
// المواضع مطلقة كي لا ينعكس ترتيبها أو تتداخل حسب اتجاه التطبيق (RTL/LTR).
function Field({ k, y, icon, iconSize, shown, onToggle, ltrValue, ...input }: TextInputProps & { k: number; y: number; icon: number; iconSize: number[]; shown?: boolean; onToggle?: () => void; ltrValue?: boolean }) {
  const fontSize = Math.max(11, 31 * k);
  const [iw, ih] = iconSize;
  // البريد وكلمة المرور والكود تُكتب من اليسار لليمين، أما النص الإرشادي فعربي
  const dir: any = { dir: ltrValue && input.value ? "ltr" : "rtl" };
  return (
    <View style={[at(k, [134, y, 758, 104]), styles.field, { borderRadius: 30 * k, borderWidth: Math.max(1.5, 5 * k) }]}>
      <View style={[styles.slot, { right: 20 * k, width: 90 * k }]}>
        <Image source={icon} resizeMode="contain" fadeDuration={0} style={{ width: iw * k, height: ih * k }} />
      </View>
      <TextInput {...input} {...dir} underlineColorAndroid="transparent" placeholderTextColor="#9C8468" autoCapitalize="none" autoCorrect={false} textAlign="right" accessibilityLabel={input.accessibilityLabel ?? input.placeholder} style={[styles.input, noOutline, { right: 130 * k, left: (onToggle ? 210 : 30) * k, fontSize }]} />
      {onToggle ? (
        <View style={[styles.slot, { left: 16 * k, width: 180 * k }]}>
          <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={shown ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} style={[styles.toggle, { gap: 6 * k, paddingHorizontal: 12 * k }]}>
            <MaterialIcons name={shown ? "visibility-off" : "visibility"} size={40 * k} color="#D98E04" />
            <Text style={[styles.brown, { fontSize: fontSize * 0.9 }]}>{shown ? "إخفاء" : "إظهار"}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ ref?: string }>();
  const [email, setEmail] = useState("");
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
    if (!email.trim()) {
      fail("يرجى إدخال البريد الإلكتروني");
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      fail("صيغة البريد الإلكتروني غير صحيحة");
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
    });
  };

  const small = Math.max(10, 26 * k);
  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={{ width: 1024 * k, height: 1784 * k, overflow: "hidden" }}>
            <Art k={k} src={ART.bg} box={[0, 0, 1024, 1784]} />
            <Art k={k} src={ART.panel} box={[71, 397, 886, 1318]} />
            <Art k={k} src={ART.kids} box={[237, 30, 548, 260]} />
            <Art k={k} src={ART.title} box={[149, 0, 718, 413]} />
            <Art k={k} src={ART.rEmail} box={[502, 465, 392, 74]} />
            <Art k={k} src={ART.rPass} box={[502, 700, 392, 74]} />
            <Art k={k} src={ART.rConfirm} box={[502, 935, 392, 74]} />
            <Art k={k} src={ART.rRef} box={[502, 1170, 392, 74]} />

            <Field k={k} y={534} icon={ART.mail} iconSize={[82, 63]} ltrValue placeholder="أدخل البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" />
            <Field k={k} y={769} icon={ART.lock} iconSize={[66, 76]} ltrValue placeholder="أدخل كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
            <Field k={k} y={1004} icon={ART.shield} iconSize={[68, 76]} ltrValue placeholder="أعد إدخال كلمة المرور" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showConfirmPassword} shown={showConfirmPassword} onToggle={() => setShowConfirmPassword(!showConfirmPassword)} />
            <Field k={k} y={1239} icon={ART.gift} iconSize={[78, 76]} ltrValue placeholder="كود الإحالة (اختياري)" accessibilityLabel="كود الإحالة" value={referralCode} onChangeText={setReferralCode} />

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: "#5FA52E" },
  scroll: { flexGrow: 1, alignItems: "center" },
  field: { backgroundColor: "#FCF1DC", borderColor: "#EBC17E" },
  slot: { position: "absolute", top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  input: { position: "absolute", top: 0, bottom: 0, minWidth: 0, color: "#5A3A12", fontWeight: "700", paddingVertical: 0, paddingHorizontal: 0 },
  toggle: { flexDirection: "row", alignItems: "center", backgroundColor: "#F8E5BD", borderRadius: 99, paddingVertical: 3 },
  brown: { color: "#7A4A0E", fontWeight: "900" },
  center: { alignItems: "center", justifyContent: "center" },
  link: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  line: { height: 2, borderRadius: 2, backgroundColor: "#8A5A24" },
  pressed: { opacity: 0.75 },
});
