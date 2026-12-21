import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { confirmAsync, notify } from "@/lib/_core/native-alert";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

// الإحداثيات أدناه بوحدات صورة التصميم (1312×1199)
const A = {
  bg: require("../assets/account/bg.jpg"),
  bottom: require("../assets/notifications/bg_bottom.png"),
  title: require("../assets/account/title.png"),
  back: require("../assets/account/back.png"),
  profile: require("../assets/account/profile.png"),
  card: require("../assets/account/card.png"),
};

const ROWS = [
  { label: "الإشعارات", route: "/notifications", y: 394, icon: require("../assets/account/bell.png"), box: [934, 386, 138, 145] },
  { label: "المساعدة والدعم", route: "/support", y: 541, icon: require("../assets/account/support.png"), box: [942, 540, 152, 134] },
  { label: "الإعدادات", route: "/settings", y: 678, icon: require("../assets/account/settings.png"), box: [952, 680, 138, 134] },
  { label: "لوحة تحكم المسؤول", route: "/admin", y: 818, icon: require("../assets/account/admin.png"), box: [956, 820, 126, 132], admin: true },
  { label: "تسجيل الخروج", route: null, y: 962, icon: require("../assets/account/logout.png"), box: [952, 972, 138, 118] },
];

export default function MenuScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { width, height } = useWindowDimensions();
  const list = trpc.notifications.list.useQuery();
  const unread = ((list.data ?? []) as any[]).filter((n) => !n.read).length;
  const isAdmin = ["admin", "owner", "superadmin", "administrator"].includes(
    String(user?.role ?? "").toLowerCase().trim(),
  );

  const email = user?.email || user?.username || user?.name || "المستخدم";
  const uid = user?.id ?? "—";

  const copyUid = () => {
    const text = String(uid);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      notify("تم النسخ", "تم نسخ رقم الحساب (UID).");
    } else {
      notify("UID", text);
    }
  };

  const handleLogout = async () => {
    const confirmed = await confirmAsync("تسجيل الخروج", "هل تريد تسجيل الخروج من CwaAX؟", "تسجيل الخروج");
    if (confirmed) {
      await logout();
      router.replace("/login");
    }
  };

  // عرض التصميم الفعلي 1000 وحدة؛ في الوضع الأفقي يُحدّ بالارتفاع (مع تمرير) ليبقى الضغط سهلاً
  const s = Math.min(width / 1000, Math.max(height / 1199, 0.45), 0.75);
  const at = (x: number, y: number, w: number, h: number) =>
    ({ position: "absolute" as const, left: (x - 162) * s, top: y * s, width: w * s, height: h * s });
  const fill = { width: "100%" as const, height: "100%" as const };
  const rows = ROWS.filter((r) => !r.admin || isAdmin);

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={styles.root}>
        <Image source={A.bottom} style={[styles.bottom, { width, height: width * 0.3 }]} resizeMode="cover" />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={{ width: 1000 * s, height: 1199 * s, direction: "ltr" }}>
            <Image source={A.bg} style={at(0, 0, 1312, 1199)} />
            <Image source={A.title} style={at(364, 0, 582, 166)} resizeMode="contain" />
            <Pressable accessibilityLabel="رجوع" onPress={() => router.back()} hitSlop={12} style={({ pressed }) => [at(20, 16, 138, 142), pressed && styles.pressed]}>
              <Image source={A.back} style={fill} resizeMode="contain" />
            </Pressable>

            <Pressable onPress={() => router.push("/profile")} style={at(184, 146, 956, 232)}>
              <Image source={A.profile} style={fill} />
            </Pressable>
            <Text style={[at(500, 210, 336, 52), styles.info, { fontSize: 29 * s }]} numberOfLines={1} adjustsFontSizeToFit>{email}</Text>
            <Pressable onPress={copyUid} hitSlop={10} style={[at(440, 284, 400, 56), styles.uid]}>
              <Text style={[styles.info, { fontSize: 29 * s }]}>UID: {uid}</Text>
              <MaterialIcons name="content-copy" size={36 * s} color="#4A2A12" />
            </Pressable>
            <Pressable accessibilityLabel="VIP" onPress={() => router.push("/referral")} style={at(850, 190, 138, 134)} />
            <Pressable accessibilityLabel="تأكيد الهوية" onPress={() => router.push("/verify-identity")} style={at(992, 200, 116, 126)} />

            {rows.map((r, i) => {
              // إذا لم يكن المستخدم مسؤولاً تصعد البطاقات التالية دون ترك فراغ
              const dy = ROWS[i].y - r.y;
              const [x, y, w, h] = r.box;
              return (
                <Pressable
                  key={r.label}
                  accessibilityRole="button"
                  accessibilityLabel={r.label}
                  onPress={() => (r.route ? router.push(r.route as never) : handleLogout())}
                  style={({ pressed }) => [at(194, r.y + dy, 916, 137), pressed && styles.pressed]}
                >
                  <Image source={A.card} style={fill} resizeMode="stretch" />
                  <Text style={[styles.label, { fontSize: 46 * s, lineHeight: 137 * s }, !r.route && styles.danger]} numberOfLines={1}>{r.label}</Text>
                  <Image source={r.icon} resizeMode="contain" style={{ position: "absolute", left: (x - 194) * s, top: (y - r.y) * s, width: w * s, height: h * s }} />
                  {r.route === "/notifications" && unread > 0 ? (
                    <View style={[styles.badge, { right: 14 * s, width: 66 * s, height: 66 * s, borderRadius: 33 * s }]}>
                      <Text style={[styles.badgeText, { fontSize: (unread > 99 ? 24 : 36) * s }]}>{unread > 99 ? "99+" : unread}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#6FAE22", overflow: "hidden" },
  bottom: { position: "absolute", bottom: 0, left: 0 },
  content: { alignItems: "center", paddingBottom: 24 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  info: { color: "#3A2414", fontWeight: "700", textAlign: "center" },
  uid: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  label: { position: "absolute", left: 0, right: 0, textAlign: "center", color: "#5A2D0C", fontWeight: "900" },
  danger: { color: "#D7141A" },
  badge: { position: "absolute", top: 0, backgroundColor: "#E3242B", borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontWeight: "900" },
});
