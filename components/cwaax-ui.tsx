import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { UsdtIcon } from "@/components/usdt-icon";
import { CWAAX } from "@/constants/cwaax";

export type IconName = ComponentProps<typeof MaterialIcons>["name"];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <MaterialIcons name={icon} size={20} color={CWAAX.ink} />
    </Pressable>
  );
}

const PILL_TONES = {
  success: { bg: CWAAX.greenSoft, fg: CWAAX.green },
  warning: { bg: "#FBF2DF", fg: CWAAX.gold },
  danger: { bg: "#FBE9E8", fg: CWAAX.red },
};

export function StatusPill({ tone = "success", children }: { tone?: keyof typeof PILL_TONES; children: ReactNode }) {
  return (
    <View style={[styles.pill, { backgroundColor: PILL_TONES[tone].bg }]}>
      <Text style={[styles.pillText, { color: PILL_TONES[tone].fg }]}>{children}</Text>
    </View>
  );
}

export function CwaLogo() {
  return (
    <Text style={styles.logo}>
      Cwa<Text style={{ color: CWAAX.green }}>AX</Text>
    </Text>
  );
}

export function CoinMark({ mark, color, size = 40 }: { mark: string; color: string; size?: number }) {
  if (mark === "USDT") return <UsdtIcon size={size} />;
  return (
    <View style={[styles.coin, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      <Text style={[styles.coinText, { fontSize: size * 0.28 }]} numberOfLines={1}>
        {mark}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: CWAAX.white, borderWidth: 1, borderColor: CWAAX.line, borderRadius: 18, padding: 14 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CWAAX.line,
    backgroundColor: CWAAX.white,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.62 },
  pill: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontSize: 10, fontWeight: "900" },
  logo: { color: CWAAX.ink, fontSize: 20, fontWeight: "900" },
  coin: { alignItems: "center", justifyContent: "center" },
  coinText: { color: CWAAX.white, fontWeight: "900" },
});
