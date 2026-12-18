import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { notify } from "@/lib/_core/native-alert";
import { trpc } from "@/lib/trpc";

/* ============ ألوان المزرعة: خلفية داكنة + لمسات خضراء/ذهبية دافئة ============ */
const P = {
  bg: "#0E1510",
  card: "#16231A",
  card2: "#1C2B20",
  border: "rgba(255,255,255,0.08)",
  text: "#F3FBF4",
  muted: "#8FA394",
  accent: "#FFE600",
  green: "#36C46B",
  greenSoft: "rgba(54,196,107,0.16)",
  gold: "#F2B33D",
  goldSoft: "rgba(242,179,61,0.16)",
};

const CATEGORY_META: Record<string, { label: string; emoji: string; productEmoji: string; color: string }> = {
  chicken: { label: "حظيرة الدجاج", emoji: "🐔", productEmoji: "🥚", color: "#F2B33D" },
  sheep: { label: "حظيرة الأغنام", emoji: "🐑", productEmoji: "🥛", color: "#9FB7C9" },
  goat: { label: "حظيرة الماعز", emoji: "🐐", productEmoji: "🥛", color: "#C9A27A" },
  bee: { label: "منطقة النحل", emoji: "🐝", productEmoji: "🍯", color: "#F2A33D" },
  cow: { label: "حظيرة الأبقار", emoji: "🐄", productEmoji: "🥛", color: "#E8E8E8" },
  pig: { label: "حظيرة الخنازير", emoji: "🐷", productEmoji: "📦", color: "#F08FA2" },
};

function formatCountdown(ms: number): string {
  if (ms <= 0) return "جاهز!";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function FarmScreen() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const animalsQuery = trpc.farm.myAnimals.useQuery(undefined, { refetchInterval: 15000 });
  const summaryQuery = trpc.farm.summary.useQuery(undefined, { refetchInterval: 15000 });
  const balancesQuery = trpc.wallet.balances.useQuery(undefined, { refetchInterval: 15000 });

  const usdtBalance = useMemo(() => {
    const row = balancesQuery.data?.find((b: any) => b.currency === "USDT");
    return row ? Number(row.amount) : 0;
  }, [balancesQuery.data]);

  const collectMutation = trpc.farm.collect.useMutation({
    onSuccess: (res) => {
      notify("تم الجمع! 🎉", `+${res.amount.toFixed(3)} USDT (${res.productName})`);
      utils.farm.myAnimals.invalidate();
      utils.farm.summary.invalidate();
      utils.wallet.balances.invalidate();
    },
    onError: (err) => notify("تعذر الجمع", err.message || "حاول مرة أخرى."),
  });

  const collectAllMutation = trpc.farm.collectAll.useMutation({
    onSuccess: (res) => {
      if (res.collected > 0) {
        notify("تم جمع الإنتاج الجاهز 🎉", `جمعت ${res.collected} منتج بقيمة +${res.total.toFixed(3)} USDT`);
      } else {
        notify("لا يوجد إنتاج جاهز الآن", "تحقق لاحقاً بعد اكتمال المؤقتات.");
      }
      utils.farm.myAnimals.invalidate();
      utils.farm.summary.invalidate();
      utils.wallet.balances.invalidate();
    },
    onError: (err) => notify("تعذر الجمع", err.message || "حاول مرة أخرى."),
  });

  const animals = animalsQuery.data ?? [];
  const readyCount = animals.filter((a: any) => a.nextProductAt && new Date(a.nextProductAt).getTime() <= now).length;

  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const a of animals) {
      const list = map.get(a.category) ?? [];
      list.push(a);
      map.set(a.category, list);
    }
    return Array.from(map.entries());
  }, [animals]);

  return (
    <ScreenContainer edges={["top", "left", "right"]} style={{ backgroundColor: P.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>🌾 المزرعة</Text>
          <Pressable onPress={() => router.push("/farm-storage" as never)} style={styles.storageBtn}>
            <MaterialIcons name="inventory-2" size={20} color={P.text} />
          </Pressable>
        </View>

        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>رصيدك</Text>
          <Text style={styles.balanceValue}>{usdtBalance.toFixed(2)} USDT</Text>
          <View style={styles.balanceRow}>
            <View style={styles.balancePill}>
              <MaterialIcons name="pets" size={14} color={P.gold} />
              <Text style={styles.balancePillText}>{summaryQuery.data?.animalsCount ?? 0} حيوان</Text>
            </View>
            <View style={styles.balancePill}>
              <MaterialIcons name="paid" size={14} color={P.green} />
              <Text style={styles.balancePillText}>{(summaryQuery.data?.totalCollected ?? 0).toFixed(2)} USDT مجموعة</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => router.push("/(tabs)/predict" as never)}
            style={({ pressed }) => [styles.shopBtn, pressed && styles.pressed]}
          >
            <MaterialIcons name="storefront" size={18} color="#14120A" />
            <Text style={styles.shopBtnText}>متجر الحيوانات</Text>
          </Pressable>
          <Pressable
            onPress={() => collectAllMutation.mutate()}
            disabled={collectAllMutation.isPending || readyCount === 0}
            style={({ pressed }) => [
              styles.collectAllBtn,
              readyCount === 0 && styles.collectAllDisabled,
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name="agriculture" size={18} color={P.text} />
            <Text style={styles.collectAllText}>
              {collectAllMutation.isPending ? "جاري الجمع..." : `جمع الكل${readyCount ? ` (${readyCount})` : ""}`}
            </Text>
          </Pressable>
        </View>

        {animalsQuery.isLoading ? (
          <ActivityIndicator color={P.gold} style={{ marginTop: 40 }} />
        ) : animals.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyEmoji}>🚜</Text>
            <Text style={styles.emptyTitle}>مزرعتك فارغة الآن</Text>
            <Text style={styles.emptySub}>اذهب إلى المتجر واشترِ أول حيوان لتبدأ بجمع الأرباح كل 24 ساعة.</Text>
          </View>
        ) : (
          grouped.map(([category, list]) => {
            const meta = CATEGORY_META[category] ?? CATEGORY_META.chicken;
            return (
              <View key={category} style={styles.penSection}>
                <View style={styles.penHeader}>
                  <Text style={styles.penEmoji}>{meta.emoji}</Text>
                  <Text style={styles.penTitle}>{meta.label}</Text>
                  <Text style={styles.penCount}>{list.length}</Text>
                </View>
                <View style={styles.penGrid}>
                  {list.map((a: any) => {
                    const remaining = new Date(a.nextProductAt).getTime() - now;
                    const ready = remaining <= 0;
                    return (
                      <View key={a.id} style={[styles.animalCard, ready && styles.animalCardReady]}>
                        <Text style={styles.animalEmoji}>{meta.emoji}</Text>
                        <Text style={styles.animalName} numberOfLines={1}>{a.name}</Text>
                        <Text style={styles.animalProfit}>+{a.dailyProfit.toFixed(3)} USDT</Text>
                        {ready ? (
                          <Pressable
                            onPress={() => collectMutation.mutate({ animalId: a.id })}
                            disabled={collectMutation.isPending}
                            style={({ pressed }) => [styles.collectBtn, pressed && styles.pressed]}
                          >
                            <Text style={styles.collectEmoji}>{meta.productEmoji}</Text>
                            <Text style={styles.collectBtnText}>اجمع</Text>
                          </Pressable>
                        ) : (
                          <View style={styles.timerPill}>
                            <MaterialIcons name="schedule" size={12} color={P.muted} />
                            <Text style={styles.timerText}>{formatCountdown(remaining)}</Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 30 },
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  title: { color: P.text, fontSize: 22, fontWeight: "900" },
  storageBtn: { width: 38, height: 38, borderRadius: 13, backgroundColor: P.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: P.border },
  balanceCard: { backgroundColor: P.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: P.border, marginBottom: 14 },
  balanceLabel: { color: P.muted, fontSize: 11, textAlign: "right", marginBottom: 4 },
  balanceValue: { color: P.text, fontSize: 28, fontWeight: "900", textAlign: "right" },
  balanceRow: { flexDirection: "row-reverse", gap: 8, marginTop: 10 },
  balancePill: { flexDirection: "row-reverse", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  balancePillText: { color: P.text, fontSize: 10.5, fontWeight: "700" },
  actionsRow: { flexDirection: "row-reverse", gap: 10, marginBottom: 18 },
  shopBtn: { flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: P.accent, borderRadius: 16, height: 48 },
  shopBtnText: { color: "#14120A", fontSize: 13, fontWeight: "900" },
  collectAllBtn: { flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: P.green, borderRadius: 16, height: 48 },
  collectAllDisabled: { opacity: 0.4 },
  collectAllText: { color: P.text, fontSize: 12.5, fontWeight: "900" },
  emptyBox: { alignItems: "center", paddingVertical: 60, gap: 8 },
  emptyEmoji: { fontSize: 46 },
  emptyTitle: { color: P.text, fontSize: 16, fontWeight: "900" },
  emptySub: { color: P.muted, fontSize: 12, textAlign: "center", lineHeight: 19, paddingHorizontal: 20 },
  penSection: { marginBottom: 18 },
  penHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 8, marginBottom: 10 },
  penEmoji: { fontSize: 20 },
  penTitle: { color: P.text, fontSize: 14, fontWeight: "900", flex: 1, textAlign: "right" },
  penCount: { color: P.muted, fontSize: 11, fontWeight: "700" },
  penGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 },
  animalCard: {
    width: "31%",
    backgroundColor: P.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 10,
    alignItems: "center",
    gap: 4,
  },
  animalCardReady: { borderColor: P.green, backgroundColor: P.greenSoft },
  animalEmoji: { fontSize: 28 },
  animalName: { color: P.text, fontSize: 10, fontWeight: "800", textAlign: "center" },
  animalProfit: { color: P.gold, fontSize: 10, fontWeight: "700" },
  collectBtn: { marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: P.green, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  collectEmoji: { fontSize: 12 },
  collectBtnText: { color: P.text, fontSize: 10.5, fontWeight: "900" },
  timerPill: { marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
  timerText: { color: P.muted, fontSize: 9.5, fontWeight: "700" },
  pressed: { opacity: 0.7 },
});
