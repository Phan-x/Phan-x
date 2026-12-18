import { useMemo } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { IconButton } from "@/components/cwaax-ui";
import { trpc } from "@/lib/trpc";

const P = {
  bg: "#0E1510",
  card: "#16231A",
  border: "rgba(255,255,255,0.08)",
  text: "#F3FBF4",
  muted: "#8FA394",
  green: "#36C46B",
  gold: "#F2B33D",
};

const PRODUCT_EMOJI: Record<string, string> = {
  "بيضة": "🥚",
  "حليب": "🥛",
  "عسل": "🍯",
  "منتج": "📦",
};

export default function FarmStorageScreen() {
  const router = useRouter();
  const summaryQuery = trpc.farm.summary.useQuery();
  const collectionsQuery = trpc.farm.collections.useQuery();

  const totalsByProduct = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const c of collectionsQuery.data ?? []) {
      const key = c.productName as string;
      const entry = map.get(key) ?? { count: 0, total: 0 };
      entry.count += 1;
      entry.total += Number(c.amount);
      map.set(key, entry);
    }
    return Array.from(map.entries());
  }, [collectionsQuery.data]);

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]} style={{ backgroundColor: P.bg }}>
      <View style={styles.header}>
        <IconButton icon="arrow-forward" label="رجوع" onPress={() => router.back()} />
        <Text style={styles.title}>📦 المخزن</Text>
        <View style={{ width: 42 }} />
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>إجمالي ما جُمع من المزرعة</Text>
        <Text style={styles.summaryValue}>{(summaryQuery.data?.totalCollected ?? 0).toFixed(2)} USDT</Text>
      </View>

      <Text style={styles.sectionTitle}>الرفوف</Text>
      <View style={styles.shelvesRow}>
        {totalsByProduct.length === 0 ? (
          <Text style={styles.emptyText}>لم تجمع أي منتج بعد.</Text>
        ) : (
          totalsByProduct.map(([product, info]) => (
            <View key={product} style={styles.shelfCard}>
              <Text style={styles.shelfEmoji}>{PRODUCT_EMOJI[product] ?? "📦"}</Text>
              <Text style={styles.shelfName}>{product}</Text>
              <Text style={styles.shelfCount}>×{info.count}</Text>
              <Text style={styles.shelfValue}>{info.total.toFixed(2)} USDT</Text>
            </View>
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>سجل الإنتاج</Text>
      {collectionsQuery.isLoading ? (
        <ActivityIndicator color={P.gold} style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={collectionsQuery.data ?? []}
          keyExtractor={(item: any) => String(item.id)}
          contentContainerStyle={{ paddingBottom: 30 }}
          renderItem={({ item }: any) => (
            <View style={styles.logRow}>
              <Text style={styles.logEmoji}>{PRODUCT_EMOJI[item.productName] ?? "📦"}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.logTitle}>{item.productName}</Text>
                <Text style={styles.logDate}>{new Date(item.collectedAt).toLocaleString("ar")}</Text>
              </View>
              <Text style={styles.logAmount}>+{Number(item.amount).toFixed(3)}</Text>
            </View>
          )}
          ListEmptyComponent={<Text style={styles.emptyText}>لا يوجد سجل بعد.</Text>}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  title: { color: P.text, fontSize: 18, fontWeight: "900" },
  summaryCard: { backgroundColor: P.card, borderRadius: 18, borderWidth: 1, borderColor: P.border, padding: 16, marginBottom: 18 },
  summaryLabel: { color: P.muted, fontSize: 11, textAlign: "right", marginBottom: 6 },
  summaryValue: { color: P.gold, fontSize: 22, fontWeight: "900", textAlign: "right" },
  sectionTitle: { color: P.text, fontSize: 13, fontWeight: "900", textAlign: "right", marginBottom: 10 },
  shelvesRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10, marginBottom: 20 },
  shelfCard: { width: "31%", backgroundColor: P.card, borderWidth: 1, borderColor: P.border, borderRadius: 14, padding: 10, alignItems: "center", gap: 2 },
  shelfEmoji: { fontSize: 26 },
  shelfName: { color: P.text, fontSize: 11, fontWeight: "800" },
  shelfCount: { color: P.muted, fontSize: 10 },
  shelfValue: { color: P.green, fontSize: 10.5, fontWeight: "800", marginTop: 2 },
  logRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: P.border },
  logEmoji: { fontSize: 20 },
  logTitle: { color: P.text, fontSize: 12.5, fontWeight: "800", textAlign: "right" },
  logDate: { color: P.muted, fontSize: 10, textAlign: "right", marginTop: 2 },
  logAmount: { color: P.green, fontSize: 12.5, fontWeight: "900" },
  emptyText: { color: P.muted, fontSize: 12, textAlign: "center", paddingVertical: 20 },
});
