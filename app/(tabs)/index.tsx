import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { AnimalArt, ArrowIcon, AvatarFlower, Barn, BarnIcon, BasketIcon, BlossomTree, ChatIcon, CoinIcon, Flower, GearIcon, GiftIcon, GreenTree, HayCart, House, Lamp, MailIcon, PineTree, ProductArt, ShopIcon, Sign, Silo, StarIcon, Tree, Welcome, Well, Wheat, Windmill } from "@/components/farm-art";

type PenKey = "chicken" | "sheep" | "goat" | "bee" | "cow" | "pig";
const PENS: { key: PenKey; name: string; left: string; top: string }[] = [
  { key: "chicken", name: "حظيرة الدجاج", left: "3%", top: "22%" },
  { key: "sheep", name: "حظيرة الأغنام", left: "33%", top: "19%" },
  { key: "goat", name: "حظيرة الماعز", left: "62%", top: "22%" },
  { key: "bee", name: "منطقة النحل", left: "3%", top: "51%" },
  { key: "cow", name: "حظيرة الأبقار", left: "33%", top: "49%" },
  { key: "pig", name: "حظيرة الخنازير", left: "62%", top: "51%" },
];
const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

function Wander({ children, seed }: { children: React.ReactNode; seed: number }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(x, { toValue: 10 + (seed % 5), duration: 1800 + seed * 170, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(x, { toValue: -10 - (seed % 4), duration: 2000 + seed * 130, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [x, seed]);
  return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
}

function Bubble({ type, onPress }: { type: string; onPress: () => void }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(y, { toValue: -5, duration: 600, useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}><Pressable onPress={onPress} hitSlop={8} style={s.bubble}><ProductArt type={type} size={24} /></Pressable></Animated.View>;
}

function FloatText({ text, left, top, onDone }: { text: string; left: string; top: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1300, useNativeDriver: true }).start(onDone); }, [v]);
  return <Animated.View pointerEvents="none" style={[s.floatWrap, { left: left as any, top: top as any, opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) }, { scale: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.25, 1] }) }] }]}><Text style={s.float}>{text}</Text><CoinIcon size={22} /></Animated.View>;
}

export default function FarmScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const utils = trpc.useUtils();
  const [openPen, setOpenPen] = useState<PenKey | null>(null);
  const [floats, setFloats] = useState<{ id: number; text: string; left: string; top: string }[]>([]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });
  const lastPen = useRef<PenKey>("chicken");
  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (r: any) => {
      const pen = PENS.find((p) => p.key === lastPen.current)!;
      setFloats((f) => [...f, { id: Date.now(), text: `+${Number(r.amount).toFixed(2)}`, left: pen.left, top: pen.top }]);
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
    },
    onError: (e) => Alert.alert("تعذر الجمع", e.message),
  });
  const animals: any[] = state.data?.animals ?? [];
  const productions: any[] = state.data?.productions ?? [];
  const pending = useMemo(() => productions.filter((p) => !p.collectedAt), [productions]);
  const pendingByAnimal = useMemo(() => new Map(pending.map((p) => [p.animalId, p])), [pending]);
  const coins = Number(state.data?.wallet ?? 0);
  const collectedCount = productions.length - pending.length;
  const tasks = [animals.length >= 1, animals.length >= 3, collectedCount >= 1];
  const done = tasks.filter(Boolean).length;
  const level = 1 + Math.floor(animals.length / 3);
  const doCollect = (pen: PenKey, id: number) => { lastPen.current = pen; collect.mutate({ productionId: id }); };

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={s.field}>
        {/* مسارات ترابية وزخارف */}
        <View style={[s.path, { top: "47%", left: "-5%", width: "110%", transform: [{ rotate: "-2deg" }] }]} />
        <View style={[s.path, { top: "14%", left: "29%", width: 22, height: "62%" }]} />
        <View style={[s.deco, { left: "-3%", top: "8%" }]}><Tree size={76} /></View>
        <View style={[s.deco, { left: "13%", top: "7%" }]}><Silo size={72} /></View>
        <View style={[s.deco, { left: "32%", top: "5%" }]}><House size={104} /></View>
        <View style={[s.deco, { left: "62%", top: "5%" }]}><Windmill size={92} /></View>
        <View style={[s.deco, { left: "84%", top: "9%" }]}><GreenTree size={64} /></View>
        <View style={[s.deco, { left: "0%", top: "76%" }]}><Wheat size={100} /></View>
        <View style={[s.deco, { left: "26%", top: "75%" }]}><Welcome size={128} /></View>
        <View style={[s.deco, { left: "55%", top: "79%" }]}><HayCart size={64} /></View>
        <View style={[s.deco, { left: "68%", top: "75%" }]}><Barn size={92} /></View>
        <View style={[s.deco, { left: "88%", top: "81%" }]}><Well size={56} /></View>
        <View style={[s.deco, { left: "86%", top: "73%" }]}><PineTree size={60} /></View>
        <View style={[s.deco, { left: "18%", top: "85%" }]}><Flower size={58} /></View>
        <View style={[s.deco, { left: "44%", top: "85%" }]}><BlossomTree size={56} /></View>

        {PENS.map((pen) => {
          const list = animals.filter((a) => a.animalType === pen.key);
          const shown = list.slice(0, 4);
          return (
            <Pressable key={pen.key} onPress={() => setOpenPen(pen.key)} style={[s.pen, { left: pen.left as any, top: pen.top as any }]}>
              <View style={s.penInner}>
                {shown.length === 0 ? <Text style={s.penEmpty}>فارغة</Text> : (
                  <View style={s.penRow}>
                    {shown.map((a, i) => {
                      const prod = pendingByAnimal.get(a.id);
                      return (
                        <View key={a.id} style={s.animalCell}>
                          {prod ? <Bubble type={prod.productType} onPress={() => doCollect(pen.key, prod.id)} /> : <View style={{ height: 30 }} />}
                          <Wander seed={a.id + i}><AnimalArt type={pen.key} size={shown.length > 2 ? 40 : 52} /></Wander>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
              <View style={s.penLabel}><Text style={s.penLabelText}>{pen.name}{list.length > 4 ? ` +${list.length - 4}` : ""}</Text></View>
            </Pressable>
          );
        })}

        {floats.map((f) => <FloatText key={f.id} text={f.text} left={f.left} top={f.top} onDone={() => setFloats((l) => l.filter((x) => x.id !== f.id))} />)}

        {/* مهام جديدة */}
        <View style={s.taskWrap}>
          <View style={s.taskBadge}><Flower size={30} /><Text style={s.taskCount}>({done}/3)</Text></View>
          <View style={s.taskArrow}><Text style={s.taskText}>مهام جديدة</Text></View>
        </View>

        {/* الشريط العلوي */}
        <View style={s.topBar}>
          <View style={s.avatar}><AvatarFlower size={44} /></View>
          <View style={s.pill}><StarIcon size={24} /><Text style={s.pillText}>{level}</Text></View>
          <View style={[s.pill, { flex: 1 }]}><CoinIcon size={26} /><Text style={s.pillText}>{fmt(coins)}</Text>
            <Pressable onPress={() => router.push("/receive")} style={s.plus}><Text style={s.plusText}>+</Text></Pressable></View>
        </View>

        {/* أزرار جانبية */}
        <View style={s.sideCol}>
          <GameBtn icon={<MailIcon size={34} />} onPress={() => router.push("/notifications")} />
          <GameBtn icon={<GiftIcon size={34} />} onPress={() => router.push("/notifications")} />
          <GameBtn icon={<GearIcon size={34} />} onPress={() => router.push("/settings")} />
        </View>

        {/* أزرار سفلية */}
        <View style={s.bottomRow}>
          <View style={s.bottomSide}>
            <GameBtn icon={<BarnIcon size={56} />} bare onPress={() => setOpenPen("chicken")} />
            <GameBtn icon={<ChatIcon size={34} />} onPress={() => router.push("/support")} />
          </View>
          <View style={s.bottomSide}>
            <GameBtn icon={<BasketIcon size={40} />} onPress={() => router.push("/(tabs)/storage")} badge={pending.length || undefined} />
            <GameBtn icon={<ShopIcon size={56} />} bare onPress={() => router.push("/(tabs)/store")} />
            <GameBtn icon={<ArrowIcon size={34} />} onPress={() => router.push("/menu")} label="القائمة" />
          </View>
        </View>
      </View>

      <Modal visible={!!openPen} transparent animationType="slide" onRequestClose={() => setOpenPen(null)}>
        <View style={s.modalBg}>
          <View style={s.modal}>
            {(() => {
              const pen = PENS.find((p) => p.key === openPen);
              if (!pen) return null;
              const list = animals.filter((a) => a.animalType === pen.key);
              return (<>
                <View style={s.modalHead}><Text style={s.modalTitle}>{pen.name}</Text><Pressable onPress={() => setOpenPen(null)} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
                {list.length === 0 ? <Text style={s.empty}>لا حيوانات هنا بعد. اشترِ من المتجر</Text> : list.map((a) => {
                  const prod = pendingByAnimal.get(a.id);
                  const rem = Math.max(0, new Date(a.nextProductionAt).getTime() - now);
                  return (
                    <View key={a.id} style={s.row}>
                      <AnimalArt type={pen.key} size={44} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.rowTitle}>{a.displayName} #{a.id}</Text>
                        <Text style={s.rowMeta}>{prod ? `جاهز: ${prod.productName}` : rem > 0 ? `الإنتاج بعد ${Math.floor(rem / 3600000)}س ${Math.floor((rem % 3600000) / 60000)}د` : "جارٍ التحديث"}</Text>
                      </View>
                      {prod ? <Pressable disabled={collect.isPending} onPress={() => doCollect(pen.key, prod.id)} style={s.collect}><Text style={s.collectText}>اجمع +{Number(prod.amount).toFixed(2)}</Text></Pressable> : <Text style={{ fontSize: 12, color: "#8A7A58", fontWeight: "800" }}>قيد الإنتاج</Text>}
                    </View>
                  );
                })}
                <Text style={s.note}>الإنتاج يُحسب على السيرفر ولا يضيع إن لم تجمعه. العملات للعب فقط.</Text>
              </>);
            })()}
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function GameBtn({ icon, onPress, badge, label, bare }: { icon: React.ReactNode; onPress: () => void; badge?: number; label?: string; bare?: boolean }) {
  if (bare) return (<Pressable onPress={onPress} style={({ pressed }) => [{ width: 56, height: 56, alignItems: "center", justifyContent: "center" }, pressed && { transform: [{ scale: 0.94 }] }]}>{icon}{badge ? <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View> : null}</Pressable>);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.btn, pressed && { transform: [{ scale: 0.94 }] }]}>
      {label ? <Text style={{ fontSize: 15, fontWeight: "900", color: "#B4570F" }}>{label}</Text> : icon}
      {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View> : null}
    </Pressable>
  );
}

const CREAM = "#FBE7BE", EDGE = "#E3B46A";
const s = StyleSheet.create({
  field: { flex: 1, backgroundColor: "#7CC443", overflow: "hidden" },
  path: { position: "absolute", height: 20, backgroundColor: "#D9A765", borderRadius: 10, opacity: 0.9 },
  deco: { position: "absolute" },
  sign: { position: "absolute", left: "62%", top: "31%", backgroundColor: "#8A5530", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, transform: [{ rotate: "6deg" }] },
  signText: { color: "#FFF1D0", fontWeight: "900", fontSize: 10 },
  pen: { position: "absolute", width: "26%", height: "23%" },
  penInner: { flex: 1, backgroundColor: "#98D95F", borderWidth: 3, borderColor: "#A86B35", borderRadius: 12, justifyContent: "center", alignItems: "center", paddingTop: 4 },
  penRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "flex-end" },
  animalCell: { alignItems: "center", marginHorizontal: 1, width: "44%" },
  animalEmoji: { fontSize: 26 },
  penEmpty: { color: "#4F7F26", fontWeight: "800", fontSize: 11 },
  penLabel: { position: "absolute", bottom: -9, alignSelf: "center", backgroundColor: "#8A5530", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  penLabelText: { color: "#FFF1D0", fontSize: 9, fontWeight: "900" },
  bubble: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#fff", borderWidth: 2, borderColor: "#F3B63F", alignItems: "center", justifyContent: "center" },
  floatWrap: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 3 },
  float: { fontSize: 20, fontWeight: "900", color: "#FFF", textShadowColor: "#1E5A12", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  topBar: { position: "absolute", top: 8, left: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  avatar: { width: 46, height: 46, borderRadius: 6, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.78)", borderRadius: 20, paddingLeft: 8, paddingRight: 4, height: 34 },
  pillIcon: { fontSize: 18 },
  pillText: { fontWeight: "900", color: "#5A2D86", fontSize: 15, flex: 1 },
  plus: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#46C13A", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  plusText: { color: "#fff", fontWeight: "900", fontSize: 18, marginTop: -2 },
  taskWrap: { position: "absolute", left: 8, top: 66, flexDirection: "row", alignItems: "center", gap: 6 },
  taskBadge: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#CFEAFF", borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  taskCount: { position: "absolute", bottom: -9, backgroundColor: "#FBE7BE", borderRadius: 8, paddingHorizontal: 5, fontSize: 10, fontWeight: "800", color: "#5A3A12" },
  taskArrow: { backgroundColor: "#FFF6E2", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  taskText: { color: "#5A3A12", fontWeight: "800", fontSize: 13 },
  sideCol: { position: "absolute", right: 6, top: 52, gap: 6 },
  bottomRow: { position: "absolute", left: 8, right: 8, bottom: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  bottomSide: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  btn: { minWidth: 54, height: 54, paddingHorizontal: 6, borderRadius: 14, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -7, right: -7, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#FFF6E2", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10, maxHeight: "75%" },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontWeight: "900", color: "#5A3A12" },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: CREAM, alignItems: "center", justifyContent: "center" },
  closeText: { fontWeight: "900", color: "#8A5530" },
  empty: { textAlign: "center", color: "#7A6A4A", paddingVertical: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: 14, padding: 10 },
  rowTitle: { fontWeight: "900", color: "#3F2C10", textAlign: "right" },
  rowMeta: { fontSize: 11, color: "#7A6A4A", marginTop: 3, textAlign: "right" },
  collect: { backgroundColor: "#46C13A", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 2, borderColor: "#2E8F25" },
  collectText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  note: { fontSize: 10, color: "#8A7A58", textAlign: "center", lineHeight: 16 },
});
