import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { confirmAsync, notify } from "@/lib/_core/native-alert";
import { trpc } from "@/lib/trpc";

// عناصر التصميم المقصوصة؛ المواضع بإحداثيات اللوحة الأصلية 1024×1536
const ART = {
  bg: require("../assets/password/bg.jpg"),
  panel: require("../assets/password/panel.png"),
  title: require("../assets/password/title.png"),
  close: require("../assets/password/close.png"),
  lockIcon: require("../assets/password/icon-lock.png"),
  keyIcon: require("../assets/password/icon-key.png"),
  shieldIcon: require("../assets/password/icon-shield.png"),
  ribbonCurrent: require("../assets/password/ribbon-current.png"),
  ribbonNew: require("../assets/password/ribbon-new.png"),
  ribbonConfirm: require("../assets/password/ribbon-confirm.png"),
  button: require("../assets/password/button.png"),
  eye: require("../assets/password/eye.png"),
  lock: require("../assets/password/lock-small.png"),
  decor: require("../assets/password/decor.png"),
};
type Box = [number, number, number, number];
const BOXES: Record<"lockIcon" | "keyIcon" | "shieldIcon" | "decor", Box> = {
  lockIcon: [124, 334, 151, 172],
  keyIcon: [121, 580, 182, 194],
  shieldIcon: [120, 855, 162, 181],
  decor: [11, 1262, 340, 249],
};
const at = (k: number, [x, y, w, h]: Box) => ({ position: "absolute" as const, left: x * k, top: y * k, width: w * k, height: h * k });
function Art({ k, src, box }: { k: number; src: number; box: Box }) {
  return <Image source={src} resizeMode="stretch" fadeDuration={0} style={[at(k, box), { pointerEvents: "none" }]} />;
}
function Field({ k, y, value, onChange, placeholder, shown, onToggle, lockWhenHidden, label }: { k: number; y: number; value: string; onChange: (v: string) => void; placeholder: string; shown: boolean; onToggle: () => void; lockWhenHidden?: boolean; label: string }) {
  const locked = lockWhenHidden && !shown;
  return (
    <View style={[at(k, [296, y, 599, 122]), styles.field, { borderRadius: 34 * k, borderWidth: Math.max(1.5, 6 * k) }]}>
      <TextInput
        style={[styles.input, { fontSize: Math.max(11, 30 * k), paddingRight: 36 * k, paddingLeft: 8 * k }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#9C9184"
        accessibilityLabel={label}
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={128}
        textAlign="right"
      />
      <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={shown ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} style={{ width: 130 * k, height: "100%", alignItems: "center", justifyContent: "center" }}>
        <Image source={locked ? ART.lock : ART.eye} resizeMode="contain" style={{ width: (locked ? 48 : 67) * k, height: (locked ? 63 : 48) * k }} />
        {shown ? <View style={{ position: "absolute", width: 76 * k, height: Math.max(2, 7 * k), borderRadius: 4, backgroundColor: "#6F675F", transform: [{ rotate: "-35deg" }] }} /> : null}
      </Pressable>
    </View>
  );
}

export default function ChangePasswordScreen() {
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { width } = useWindowDimensions();
  const k = Math.min(width, 520) / 1024;

  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      notify("تم بنجاح", "تم تغيير كلمة المرور بنجاح", () => router.back());
    },
    onError: (err) => {
      notify("خطأ", err.message || "تعذر تغيير كلمة المرور");
    },
  });

  const handleSubmit = async () => {
    if (!currentPassword) {
      notify("تنبيه", "يرجى إدخال كلمة المرور الحالية");
      return;
    }

    if (newPassword.length < 8) {
      notify("تنبيه", "يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل");
      return;
    }

    if (newPassword !== confirmPassword) {
      notify("تنبيه", "كلمتا المرور الجديدتان غير متطابقتين");
      return;
    }

    if (newPassword === currentPassword) {
      notify("تنبيه", "كلمة المرور الجديدة يجب أن تختلف عن الحالية");
      return;
    }

    const confirmed = await confirmAsync(
      "تأكيد تغيير كلمة المرور",
      "سيتم استبدال كلمة المرور الحالية بالكلمة الجديدة فوراً. هل تريد المتابعة؟",
      "تأكيد التغيير",
    );
    if (!confirmed) return;

    changePassword.mutate({ currentPassword, newPassword });
  };

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={{ width: 1024 * k, height: 1536 * k, overflow: "hidden" }}>
            <Art k={k} src={ART.bg} box={[0, 0, 1024, 1536]} />
            <Art k={k} src={ART.panel} box={[79, 264, 868, 1061]} />
            <Art k={k} src={ART.title} box={[139, 0, 740, 207]} />
            <Art k={k} src={ART.lockIcon} box={BOXES.lockIcon} />
            <Art k={k} src={ART.keyIcon} box={BOXES.keyIcon} />
            <Art k={k} src={ART.shieldIcon} box={BOXES.shieldIcon} />
            <Art k={k} src={ART.ribbonCurrent} box={[481, 257, 417, 116]} />
            <Art k={k} src={ART.ribbonNew} box={[481, 546, 417, 91]} />
            <Art k={k} src={ART.ribbonConfirm} box={[413, 812, 485, 92]} />

            <Field k={k} y={378} label="كلمة المرور الحالية" placeholder="أدخل كلمة المرور الحالية" value={currentPassword} onChange={setCurrentPassword} shown={showCurrent} onToggle={() => setShowCurrent(!showCurrent)} />
            <Field k={k} y={645} label="كلمة المرور الجديدة" placeholder="8 أحرف على الأقل" value={newPassword} onChange={setNewPassword} shown={showNew} onToggle={() => setShowNew(!showNew)} />
            <Field k={k} y={912} label="تأكيد كلمة المرور الجديدة" placeholder="أعد إدخال كلمة المرور الجديدة" value={confirmPassword} onChange={setConfirmPassword} shown={showConfirm} onToggle={() => setShowConfirm(!showConfirm)} lockWhenHidden />

            {confirmPassword && confirmPassword !== newPassword ? (
              <Text style={[at(k, [296, 1040, 599, 42]), styles.hint, { fontSize: Math.max(10, 26 * k) }]}>كلمتا المرور غير متطابقتين</Text>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={changePassword.isPending}
              accessibilityRole="button"
              accessibilityLabel="حفظ كلمة المرور الجديدة"
              style={({ pressed }) => [at(k, [175, 1090, 672, 159]), (pressed || changePassword.isPending) && styles.pressed]}
            >
              <Image source={ART.button} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
              {changePassword.isPending ? <ActivityIndicator color="#fff" style={StyleSheet.absoluteFill} /> : null}
            </Pressable>

            <Art k={k} src={ART.decor} box={BOXES.decor} />
            <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="إغلاق" style={at(k, [921, 15, 90, 90])}>
              <Image source={ART.close} style={{ width: "100%", height: "100%" }} />
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#5FA52E" },
  content: { flexGrow: 1, alignItems: "center" },
  field: { flexDirection: "row", alignItems: "center", backgroundColor: "#FCF1DC", borderColor: "#E3B26B", overflow: "hidden" },
  input: { flex: 1, minWidth: 0, height: "100%", color: "#5A3A12", fontWeight: "700", paddingVertical: 0 },
  hint: { color: "#B3261E", fontWeight: "900", textAlign: "right" },
  pressed: { opacity: 0.75 },
});
