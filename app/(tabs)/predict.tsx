import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { confirmAsync, notify } from "@/lib/_core/native-alert";
import { trpc } from "@/lib/trpc";

const P = {
  bg: "#0E1510",
  card: "#16231A",
  border: "rgba(255,255,255,0.08)",
  text: "#F3FBF4",
  muted: "#8FA394",
  accent: "#FFE600",
  green: "#36C46B",
  gold: "#F2B33D",
};

const CATEGORY_EMOJI: Record<string, string> = {
  chicken: "🐔",
  sheep: "🐑",
  goat: "🐐",
  bee: "🐝",
  cow: "🐄",
  pig: "🐷",
};

export default function FarmShopScreen() {
  const router = useRouter();
  const utils = trpc.useUtils();

  const typesQuery = trpc.farm.types.useQuery();
  const balancesQuery = trpc.wallet.balances.useQuery();

  const usdtBalance = useMemo(() => {
    const row = balancesQuery.data?.find((b: any) => b.currency === "USDT");
    return row ? Number(row.amount) : 0;
  }, [balancesQuery.data]);

  const buyMutation = trpc.farm.buyAnimal.useMutation({
    onSuccess: (_res, variables) => {
      notify("تم الشراء! 🎉", "أُضيف الحيوان إلى مزرعتك وبدأ مؤقت الإنتاج.");
      utils.farm.myAnimals.invalidate();
      utils.farm.summary.invalidate();
      utils.wallet.balances.invalidate();
    },
    onError: (err) => notify("تعذر الشراء", err.message || "حاول مرة أخرى."),
  });

  const onBuy = async (type: any) => {
    if (usdtBalance < Number(type.price)) {
      notify("رصيد غير كافٍ", "اشحن محفظتك أولاً من خلال الإيداع.");
      return;
    }
    const ok = await confirmAsync(
      "تأكيد الشراء",
      `${type.name}\nالسعر: ${Number(type.price).toFixed(2)} USDT\nالربح اليومي المتوقع: ${(Number(type.price) * Number(type.dailyRate)).toFixed(3)} USDT`,
      "شراء",
    );
    if (!ok) return;
    buyMutation.mutate({ typeId: type.id });
  };

  const types = typesQuery.data ?? [];

  return (
    <ScreenContainer edges={["top", "left", "right"]} style={{ backgroundColor: P.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>🛒 متجر الحيوانات</Text>
          <Pressable onPress={() => router.push("/(tabs)/trade" as never)} style={styles.farmBtn}>
            <MaterialIcons name="agriculture" size={18} color={P.text} />
          </Pressable>
        </View>

        <View style={styles.balanceRow}>
          <MaterialIcons name="account-balance-wallet" size={16} color={P.gold} />
          <Text style={styles.balanceText}>رصيدك: {usdtBalance.toFixed(2)} USDT</Text>
        </View>

        {typesQuery.isLoading ? (
          <ActivityIndicator color={P.gold} style={{ marginTop: 40 }} />
        ) : (
          <View style={styles.grid}>
            {types.map((type: any) => {
              const dailyProfit = Number(type.price) * Number(type.dailyRate);
              return (
                <View key={type.id} style={styles.card}>
                  <Text style={styles.cardEmoji}>{CATEGORY_EMOJI[type.category] ?? "🐾"}</Text>
                  <Text style={styles.cardName} numberOfLines={1}>{type.name}</Text>
                  <Text style={styles.cardPrice}>{Number(type.price).toFixed(0)} USDT</Text>
                  <View style={styles.cardProfitPill}>
                    <Text style={styles.cardProfitText}>+{dailyProfit.toFixed(3)} / يوم</Text>
                  </View>
                  <Pressable
                    onPress={() => onBuy(type)}
                    disabled={buyMutation.isPending}
                    style={({ pressed }) => [styles.buyBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.buyBtnText}>شراء</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 30 },
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { color: P.text, fontSize: 22, fontWeight: "900" },
  farmBtn: { width: 38, height: 38, borderRadius: 13, backgroundColor: P.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: P.border },
  balanceRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, marginBottom: 16 },
  balanceText: { color: P.muted, fontSize: 12, fontWeight: "700" },
  grid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 },
  card: {
    width: "47%",
    backgroundColor: P.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: P.border,
    padding: 12,
    alignItems: "center",
    gap: 4,
  },
  cardEmoji: { fontSize: 36, marginBottom: 2 },
  cardName: { color: P.text, fontSize: 12.5, fontWeight: "900", textAlign: "center" },
  cardPrice: { color: P.accent, fontSize: 15, fontWeight: "900", marginTop: 2 },
  cardProfitPill: { backgroundColor: "rgba(54,196,107,0.16)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4 },
  cardProfitText: { color: P.green, fontSize: 10, fontWeight: "800" },
  buyBtn: { marginTop: 8, backgroundColor: P.accent, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 9, width: "100%", alignItems: "center" },
  buyBtnText: { color: "#14120A", fontSize: 12.5, fontWeight: "900" },
  pressed: { opacity: 0.7 },
});
