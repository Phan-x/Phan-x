import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { CoinIcon } from "@/components/farm-art";

const labels: Record<string, string> = { deposit: "شراء عملات", farm_purchase: "شراء حيوان", farm_earning: "إنتاج مزرعة" };

export default function CoinWallet() {
  const { user } = useAuth();
  const router = useRouter();
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled: !!user });
  const txs = trpc.wallet.transactions.useQuery(undefined, { enabled: !!user });
  const coins = Number((balances.data ?? []).find((b: any) => b.currency === "COIN")?.amount ?? 0);
  const usdt = Number((balances.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const rows = (txs.data ?? []).filter((t: any) => t.currency === "COIN");
  return (
    <ScreenContainer className="px-0">
      <View style={s.page}>
        <Text style={s.title}>المحفظة</Text>
        <View style={s.card}>
          <CoinIcon size={44} /><Text style={s.label}>عملات المزرعة</Text>
          <Text style={s.value}>{coins.toLocaleString("en-US", { maximumFractionDigits: 2 })}</Text>
          <Pressable style={s.btn} onPress={() => router.push("/receive")}><Text style={s.btnText}>+ شراء عملات</Text></Pressable>
        </View>
        {usdt > 0 ? <View style={s.warn}><Text style={s.warnText}>يوجد رصيد USDT قديم ({usdt.toFixed(2)}) لا يظهر في المزرعة. اطلب من الإدارة تحويله إلى عملات مزرعة.</Text></View> : null}
        <Text style={s.note}>العملات للعب فقط، غير قابلة للسحب أو الاسترداد. 1 USDT = 100 عملة.</Text>
        <Text style={s.section}>سجل العمليات</Text>
        <FlatList data={rows} keyExtractor={(t: any) => String(t.id ?? t.transactionId)} ListEmptyComponent={<Text style={s.empty}>لا توجد عمليات بعد.</Text>}
          renderItem={({ item }: any) => (
            <View style={s.row}>
              <Text style={s.rowTitle}>{labels[item.type] ?? item.type}</Text>
              <Text style={[s.rowAmt, { color: item.type === "farm_purchase" ? "#B3402F" : "#287B3B" }]}>{item.type === "farm_purchase" ? "-" : "+"}{Number(item.amount).toFixed(2)}</Text>
            </View>
          )} />
      </View>
    </ScreenContainer>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F5F1E3", padding: 16 },
  title: { fontSize: 25, fontWeight: "900", color: "#263A25", textAlign: "right", marginBottom: 14 },
  card: { backgroundColor: "#2F713C", borderRadius: 18, padding: 18, alignItems: "center", gap: 6 },
  label: { color: "#D9F0D2", fontSize: 13 },
  value: { color: "#fff", fontSize: 34, fontWeight: "900" },
  btn: { backgroundColor: "#F3B63F", borderRadius: 14, paddingHorizontal: 22, paddingVertical: 10, marginTop: 8 },
  btnText: { color: "#4A2E0B", fontWeight: "900" },
  warn: { backgroundColor: "#FFF1C9", borderColor: "#E3B46A", borderWidth: 2, borderRadius: 12, padding: 10, marginTop: 10 },
  warnText: { color: "#6B4A12", fontSize: 12, fontWeight: "800", textAlign: "right", lineHeight: 18 },
  note: { color: "#6B7C58", fontSize: 11, textAlign: "center", marginVertical: 12, lineHeight: 18 },
  section: { fontSize: 17, fontWeight: "900", color: "#263A25", textAlign: "right", marginBottom: 8 },
  row: { backgroundColor: "#fff", borderRadius: 12, padding: 12, marginBottom: 8, flexDirection: "row", justifyContent: "space-between" },
  rowTitle: { fontWeight: "800", color: "#263A25" },
  rowAmt: { fontWeight: "900" },
  empty: { textAlign: "center", color: "#718064", marginTop: 24 },
});
