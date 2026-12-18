import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";

const COLORS = {
  bg: "#10251B", panel: "#193829", panel2: "#214833", green: "#8DD36B",
  greenDark: "#284F35", cream: "#FFF7E5", muted: "#B8CDB8", gold: "#F4C95D",
  line: "rgba(255,255,255,0.12)",
};

type Animal = { id: string; name: string; kind: string; price: number; daily: number; emoji: string; tint: string };
const ANIMALS: Animal[] = [
  { id: "chicken-50", name: "دجاجة بلدية", kind: "دجاج", price: 50, daily: 1.75, emoji: "🐔", tint: "#F5D99A" },
  { id: "chicken-75", name: "دجاجة ذهبية", kind: "دجاج", price: 75, daily: 2.625, emoji: "🐓", tint: "#EFCB78" },
  { id: "sheep-100", name: "غنمة صغيرة", kind: "أغنام", price: 100, daily: 3.5, emoji: "🐑", tint: "#E8E5D8" },
  { id: "sheep-150", name: "غنمة صوفية", kind: "أغنام", price: 150, daily: 5.25, emoji: "🐑", tint: "#D8E5D5" },
  { id: "goat-200", name: "ماعز جبلي", kind: "ماعز", price: 200, daily: 7, emoji: "🐐", tint: "#D9C6A4" },
  { id: "goat-250", name: "ماعز مميز", kind: "ماعز", price: 250, daily: 8.75, emoji: "🐐", tint: "#C9D7C2" },
  { id: "bee-300", name: "خلية نحل", kind: "نحل", price: 300, daily: 10.5, emoji: "🐝", tint: "#F2D36E" },
  { id: "bee-450", name: "خلية نحل كبيرة", kind: "نحل", price: 450, daily: 15.75, emoji: "🍯", tint: "#E9B84F" },
  { id: "cow-600", name: "بقرة حلوب", kind: "أبقار", price: 600, daily: 21, emoji: "🐄", tint: "#E9E8DF" },
  { id: "cow-1000", name: "بقرة مميزة", kind: "أبقار", price: 1000, daily: 35, emoji: "🐄", tint: "#D9E5E8" },
  { id: "pig-1500", name: "خنزير صغير", kind: "خنازير", price: 1500, daily: 52.5, emoji: "🐖", tint: "#F0B6B2" },
  { id: "pig-2000", name: "خنزير مميز", kind: "خنازير", price: 2000, daily: 70, emoji: "🐖", tint: "#E99D9D" },
];

const money = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });

export default function FarmHomeScreen() {
  const { user } = useAuth();
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled: !!user });
  const usdt = Number(balances.data?.find((item: any) => item.currency === "USDT")?.amount ?? 0);
  const [category, setCategory] = useState("الكل");
  const categories = ["الكل", "دجاج", "أغنام", "ماعز", "نحل", "أبقار", "خنازير"];
  const visibleAnimals = useMemo(() => category === "الكل" ? ANIMALS : ANIMALS.filter((a) => a.kind === category), [category]);

  return (
    <ScreenContainer edges={["top", "left", "right"]} className="px-0">
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.push("/menu")} style={styles.iconButton}><MaterialIcons name="menu" size={24} color={COLORS.cream} /></Pressable>
          <View style={styles.brand}><Text style={styles.brandTitle}>مزرعتي</Text><Text style={styles.brandSub}>مرحباً بك في مزرعتك</Text></View>
          <View style={styles.avatar}><Text style={{ fontSize: 24 }}>👨‍🌾</Text></View>
        </View>

        <View style={styles.walletCard}>
          <View style={styles.walletTop}><Text style={styles.walletLabel}>محفظة USDT للشحن والسحب</Text><MaterialIcons name="account-balance-wallet" color={COLORS.gold} size={22} /></View>
          <Text style={styles.walletAmount}>{balances.isLoading ? "…" : `${money(usdt)} USDT`}</Text>
          <View style={styles.walletActions}>
            <Pressable style={styles.walletButton} onPress={() => router.push("/receive")}><MaterialIcons name="add-circle-outline" size={18} color={COLORS.bg} /><Text style={styles.walletButtonText}>شحن الرصيد</Text></Pressable>
            <Pressable style={[styles.walletButton, styles.withdrawButton]} onPress={() => router.push("/send")}><MaterialIcons name="north-east" size={18} color={COLORS.cream} /><Text style={[styles.walletButtonText, { color: COLORS.cream }]}>السحب</Text></Pressable>
          </View>
        </View>

        <View style={styles.farmScene}>
          <View style={styles.sceneSky}><Text style={styles.sun}>☀️</Text><Text style={styles.cloudOne}>☁️</Text><Text style={styles.cloudTwo}>☁️</Text></View>
          <View style={styles.sceneHillBack} />
          <View style={styles.sceneHillFront} />
          <View style={styles.sceneTitle}><Text style={styles.sceneHeading}>مزرعتك الخضراء</Text><Text style={styles.sceneCaption}>اعتنِ بحيواناتك واجمع منتجاتها</Text></View>
          <View style={styles.sceneAnimals}>
            <View style={styles.sceneAnimal}><Text style={styles.animalEmoji}>🐔</Text><Text style={styles.sceneAnimalLabel}>حظيرة الدجاج</Text></View>
            <View style={styles.sceneAnimal}><Text style={styles.animalEmoji}>🐑</Text><Text style={styles.sceneAnimalLabel}>حظيرة الأغنام</Text></View>
            <View style={styles.sceneAnimal}><Text style={styles.animalEmoji}>🐄</Text><Text style={styles.sceneAnimalLabel}>حظيرة الأبقار</Text></View>
          </View>
          <View style={styles.sceneFooter}><Text style={styles.sceneFooterText}>🌳  🌼  🌳  🐝  🌷  🌳</Text></View>
        </View>

        <View style={styles.sectionHeader}><View><Text style={styles.sectionTitle}>متجر الحيوانات</Text><Text style={styles.sectionSub}>اختر الحيوان الذي تريد إضافته لمزرعتك</Text></View><Text style={styles.shopIcon}>🛒</Text></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.filter, category === item && styles.filterActive]}><Text style={[styles.filterText, category === item && styles.filterTextActive]}>{item}</Text></Pressable>)}
        </ScrollView>

        <View style={styles.animalGrid}>
          {visibleAnimals.map((animal) => (
            <View key={animal.id} style={styles.animalCard}>
              <View style={[styles.animalArt, { backgroundColor: animal.tint }]}><Text style={styles.cardAnimalEmoji}>{animal.emoji}</Text><View style={styles.priceTag}><Text style={styles.priceTagText}>${animal.price.toLocaleString("en-US")}</Text></View></View>
              <View style={styles.animalInfo}><Text style={styles.animalName}>{animal.name}</Text><Text style={styles.animalType}>{animal.kind}</Text><View style={styles.profitRow}><Text style={styles.profitLabel}>إنتاج يومي 3.5%</Text><Text style={styles.profitValue}>${money(animal.daily)}</Text></View><View style={styles.buyButtonDisabled}><Text style={styles.buyButtonText}>سيتم تفعيل الشراء بعد ربط السيرفر</Text></View></View>
            </View>
          ))}
        </View>

        <View style={styles.notice}><MaterialIcons name="info-outline" size={20} color={COLORS.gold} /><Text style={styles.noticeText}>هذه مرحلة واجهة المزرعة. لم يتم تفعيل شراء الحيوانات أو جمع الإنتاج بعد؛ لن يتم خصم أموال أو إضافة أرباح قبل ربط العمليات الآمنة بقاعدة البيانات.</Text></View>
        <View style={styles.bottomLinks}><Pressable onPress={() => router.push("/assets")} style={styles.bottomLink}><MaterialIcons name="wallet" size={20} color={COLORS.green} /><Text style={styles.bottomLinkText}>الأصول</Text></Pressable><Pressable onPress={() => router.push("/transactions")} style={styles.bottomLink}><MaterialIcons name="receipt-long" size={20} color={COLORS.green} /><Text style={styles.bottomLinkText}>المعاملات</Text></Pressable><Pressable onPress={() => router.push("/support")} style={styles.bottomLink}><MaterialIcons name="support-agent" size={20} color={COLORS.green} /><Text style={styles.bottomLinkText}>الدعم</Text></Pressable></View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg }, content: { padding: 16, paddingBottom: 34 },
  topBar: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }, iconButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.panel, alignItems: "center", justifyContent: "center" },
  brand: { flex: 1 }, brandTitle: { color: COLORS.cream, fontSize: 22, fontWeight: "900", textAlign: "right" }, brandSub: { color: COLORS.muted, fontSize: 11, textAlign: "right", marginTop: 2 }, avatar: { width: 44, height: 44, borderRadius: 16, backgroundColor: "#D8E7B8", alignItems: "center", justifyContent: "center" },
  walletCard: { backgroundColor: COLORS.panel, borderRadius: 20, borderWidth: 1, borderColor: COLORS.line, padding: 16, marginBottom: 16 }, walletTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, walletLabel: { color: COLORS.muted, fontSize: 12, fontWeight: "700" }, walletAmount: { color: COLORS.cream, fontSize: 27, fontWeight: "900", textAlign: "right", marginTop: 9 }, walletActions: { flexDirection: "row", gap: 10, marginTop: 14 }, walletButton: { flex: 1, minHeight: 42, borderRadius: 12, backgroundColor: COLORS.green, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }, withdrawButton: { backgroundColor: COLORS.greenDark, borderWidth: 1, borderColor: COLORS.line }, walletButtonText: { color: COLORS.bg, fontSize: 12, fontWeight: "900" },
  farmScene: { height: 250, borderRadius: 22, overflow: "hidden", backgroundColor: "#B8DCE2", marginBottom: 23, position: "relative", borderWidth: 1, borderColor: COLORS.line }, sceneSky: { ...StyleSheet.absoluteFillObject }, sun: { position: "absolute", right: 24, top: 16, fontSize: 34 }, cloudOne: { position: "absolute", left: 30, top: 30, fontSize: 29 }, cloudTwo: { position: "absolute", left: 145, top: 10, fontSize: 24 }, sceneHillBack: { position: "absolute", left: -40, right: -40, bottom: 52, height: 120, borderRadius: 100, backgroundColor: "#8DBE76", transform: [{ scaleX: 1.2 }] }, sceneHillFront: { position: "absolute", left: -30, right: -30, bottom: -55, height: 170, borderRadius: 120, backgroundColor: "#4E9A58" }, sceneTitle: { position: "absolute", top: 16, left: 14, right: 14, alignItems: "center" }, sceneHeading: { color: "#173D29", fontSize: 20, fontWeight: "900", textShadowColor: "rgba(255,255,255,0.5)", textShadowRadius: 5 }, sceneCaption: { color: "#244D34", fontSize: 11, fontWeight: "700", marginTop: 3 }, sceneAnimals: { position: "absolute", left: 12, right: 12, bottom: 45, flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end" }, sceneAnimal: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.28)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }, animalEmoji: { fontSize: 42 }, sceneAnimalLabel: { color: "#173D29", fontSize: 9, fontWeight: "900" }, sceneFooter: { position: "absolute", bottom: 7, left: 0, right: 0, alignItems: "center" }, sceneFooterText: { fontSize: 20 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }, sectionTitle: { color: COLORS.cream, fontSize: 19, fontWeight: "900", textAlign: "right" }, sectionSub: { color: COLORS.muted, fontSize: 11, textAlign: "right", marginTop: 3 }, shopIcon: { fontSize: 27 }, filters: { gap: 8, paddingBottom: 14 }, filter: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line }, filterActive: { backgroundColor: COLORS.green, borderColor: COLORS.green }, filterText: { color: COLORS.muted, fontSize: 11, fontWeight: "700" }, filterTextActive: { color: COLORS.bg },
  animalGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }, animalCard: { width: "48.5%", borderRadius: 17, overflow: "hidden", backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line }, animalArt: { height: 112, alignItems: "center", justifyContent: "center", position: "relative" }, cardAnimalEmoji: { fontSize: 58 }, priceTag: { position: "absolute", top: 8, right: 8, borderRadius: 10, backgroundColor: "rgba(25,40,25,0.82)", paddingHorizontal: 9, paddingVertical: 5 }, priceTagText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" }, animalInfo: { padding: 10 }, animalName: { color: COLORS.cream, fontSize: 13, fontWeight: "900", textAlign: "right" }, animalType: { color: COLORS.muted, fontSize: 10, textAlign: "right", marginTop: 2 }, profitRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 9 }, profitLabel: { color: COLORS.muted, fontSize: 9 }, profitValue: { color: COLORS.green, fontSize: 11, fontWeight: "900" }, buyButtonDisabled: { marginTop: 10, borderRadius: 9, backgroundColor: COLORS.greenDark, paddingVertical: 8, paddingHorizontal: 4, alignItems: "center" }, buyButtonText: { color: COLORS.muted, fontSize: 9, fontWeight: "700", textAlign: "center" },
  notice: { flexDirection: "row", gap: 9, alignItems: "flex-start", backgroundColor: "rgba(244,201,93,0.09)", borderColor: "rgba(244,201,93,0.25)", borderWidth: 1, borderRadius: 13, padding: 12, marginTop: 18 }, noticeText: { flex: 1, color: COLORS.muted, fontSize: 10, lineHeight: 17, textAlign: "right" }, bottomLinks: { flexDirection: "row", justifyContent: "space-around", paddingTop: 20 }, bottomLink: { alignItems: "center", gap: 5 }, bottomLinkText: { color: COLORS.muted, fontSize: 10, fontWeight: "700" },
});
