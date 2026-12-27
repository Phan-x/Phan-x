import { Pressable, StyleSheet, Text, View } from "react-native";
import { updateSound, useSoundSettings } from "@/lib/sound";

/** لوحة التحكم بالصوت داخل صفحة الإعدادات. */
export function SoundSettingsPanel({ width }: { width: number }) {
  const { music, effects, volume } = useSoundSettings();
  const toggle = (label: string, on: boolean, onPress: () => void) => (
    <View style={s.row}>
      <Text style={s.label}>{label}</Text>
      <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} style={[s.btn, !on && s.off]}>
        <Text style={s.btnText}>{on ? "تشغيل" : "إيقاف"}</Text>
      </Pressable>
    </View>
  );
  const step = (text: string, delta: number, label: string) => (
    <Pressable onPress={() => updateSound({ volume: volume + delta })} accessibilityRole="button" accessibilityLabel={label} style={[s.btn, s.step]}>
      <Text style={s.btnText}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={[s.panel, { width: width * 0.9 }]}>
      {toggle("🎵 الموسيقى", music, () => updateSound({ music: !music }))}
      {toggle("🐄 أصوات المزرعة", effects, () => updateSound({ effects: !effects }))}
      <View style={s.row}>
        <Text style={s.label}>🔊 مستوى الصوت</Text>
        <View style={s.volume}>
          {step("+", 0.1, "رفع الصوت")}
          <Text style={s.value}>{Math.round(volume * 100)}%</Text>
          {step("−", -0.1, "خفض الصوت")}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: "#FFF3D6", borderColor: "#8A5530", borderWidth: 4, borderRadius: 20, padding: 14, gap: 12, marginTop: 12 },
  row: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { color: "#5A3416", fontSize: 17, fontWeight: "900", flexShrink: 1 },
  btn: { backgroundColor: "#3FA62E", borderRadius: 12, paddingVertical: 8, paddingHorizontal: 18, alignItems: "center" },
  off: { backgroundColor: "#9B8A78" },
  step: { paddingHorizontal: 14 },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  volume: { flexDirection: "row", alignItems: "center", gap: 8 },
  value: { color: "#5A3416", fontSize: 16, fontWeight: "900", minWidth: 46, textAlign: "center" },
});
