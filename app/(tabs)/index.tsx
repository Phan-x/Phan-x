import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, Path, Polygon, Polyline, Rect, Stop } from "react-native-svg";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { WalkingAnimal } from "@/components/walking-animal";
import { AnimalArt, AvatarFlower, BarnIcon, BasketIcon, CoinIcon, GearIcon, GiftIcon, MailIcon, ProductArt, ShopIcon, StarIcon, WORLD, WorldSprite, type SpriteName } from "@/components/farm-art";

type Cat = "chicken" | "sheep" | "goat" | "cow" | "pig" | "bee";
const CATS = WORLD.cats as unknown as Record<Cat, { name: string; sprite: string; w: number; slots: number[][]; label: number[] }>;
const CAT_KEYS = Object.keys(CATS) as Cat[];
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const WW = WORLD.W, WH = WORLD.H;
const pts = (a: number[][]) => a.map((p) => p.join(",")).join(" ");

/* ---------- الأرض: عشب وبحر وسياج وطرق ---------- */
function Fence({ poly }: { poly: number[][] }) {
  const posts: number[][] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 38));
    for (let k = 0; k < n; k++) posts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const up = (p: number[][], dy: number) => p.map(([x, y]) => [x, y - dy]);
  return (<>
    <Polygon points={pts(up(poly, 7))} fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinejoin="round" />
    <Polygon points={pts(up(poly, 17))} fill="none" stroke="#F1F1EA" strokeWidth={4} strokeLinejoin="round" />
    {posts.map(([x, y], i) => <Rect key={i} x={x - 4} y={y - 26} width={8} height={26} rx={2} fill="#FFFFFF" stroke="#B9B9AE" strokeWidth={1.4} />)}
  </>);
}
const Ground = React.memo(function Ground({ s, oy, h }: { s: number; oy: number; h: number }) {
  const dots = useMemo(() => Array.from({ length: 70 }, (_, i) => [(i * 997) % WW, (i * 613) % WH, 40 + ((i * 37) % 70), i % 2]), []);
  return (
    <Svg width={WW * s} height={h} viewBox={`0 ${-oy / s} ${WW} ${h / s}`} style={{ position: "absolute", left: 0, top: -oy }}>
      <Defs>
        <LinearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#82CC4B" /><Stop offset="1" stopColor="#68B63C" /></LinearGradient>
        <LinearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#38B6E8" /><Stop offset="1" stopColor="#1B7FD0" /></LinearGradient>
      </Defs>
      <Rect x={0} y={-oy / s - 20} width={WW} height={h / s + 40} fill="url(#gr)" />
      {dots.map(([x, y, r, k], i) => <Ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.45} fill={k ? "#8FD65A" : "#5FAA35"} opacity={0.35} />)}
      {/* الشاطئ والبحر: يمين */}
      <Path d="M1672,-1500 L1672,2500 L1520,2500 L1520,941 C1450,830 1470,720 1535,640 C1470,560 1480,440 1520,360 C1470,260 1555,130 1480,0 L1480,-1500Z" fill="#F0D98E" />
      <Path d="M1672,-1500 L1672,2500 L1565,2500 L1565,941 C1505,830 1515,720 1580,640 C1525,560 1535,440 1575,360 C1530,260 1600,130 1540,0 L1540,-1500Z" fill="url(#wt)" />
      {/* البحر: أسفل اليسار */}
      <Path d="M0,2500 L0,630 C90,690 170,760 280,805 C350,860 410,905 470,941 L720,1100 L720,2500Z" fill="#F0D98E" />
      <Path d="M0,2500 L0,690 C80,745 150,805 250,845 C310,890 360,920 405,941 L640,1100 L640,2500Z" fill="url(#wt)" />
      {/* حجارة الطرق */}
      {WORLD.paths.map((d, i) => <Path key={i} d={d} stroke="#EADFB8" strokeWidth={24} strokeDasharray="1 34" strokeLinecap="round" fill="none" opacity={0.9} />)}
      {/* حوض ماء */}
      <Polygon points={pts(WORLD.trough)} fill="#7C5A32" /><Polygon points={pts(WORLD.trough.map(([x, y]) => [x, y - 4]))} fill="#4DB7EC" stroke="#8A6A3A" strokeWidth={3} />
      {/* المرعى */}
      <Polygon points={pts(WORLD.pasture)} fill="#9BDC62" opacity={0.85} />
      <Fence poly={WORLD.pasture} />
      {/* حظيرة الخنازير (طين) */}
      <Polygon points={pts(WORLD.pen)} fill="#A9783F" /><Ellipse cx={810} cy={738} rx={90} ry={34} fill="#8A5D2E" opacity={0.7} />
      <Fence poly={WORLD.pen} />
      {/* المرسى */}
      <Polygon points={pts(WORLD.dock)} fill="#B87D45" stroke="#6B4423" strokeWidth={3} />
      <Polyline points="1415,330 1575,263" stroke="#6B4423" strokeWidth={3} /><Polyline points="1430,342 1590,274" stroke="#6B4423" strokeWidth={3} />
    </Svg>
  );
});

/* ---------- حركة ---------- */
function Wander({ seed, children }: { seed: number; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(x, { toValue: 7 + (seed % 5), duration: 1800 + seed * 170, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(x, { toValue: -7 - (seed % 4), duration: 2000 + seed * 130, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    l.start(); return () => l.stop();
  }, [x, seed]);
  return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
}
function Bob({ children }: { children: React.ReactNode }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([Animated.timing(y, { toValue: -6, duration: 600, useNativeDriver: true }), Animated.timing(y, { toValue: 0, duration: 600, useNativeDriver: true })]));
    l.start(); return () => l.stop();
  }, [y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}
function FloatText({ text, x, y, onDone }: { text: string; x: number; y: number; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1300, useNativeDriver: true }).start(onDone); }, [v]);
  return (
    <Animated.View pointerEvents="none" style={[s.floatWrap, { left: x - 40, top: y - 70, zIndex: 99999, opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) }, { scale: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.25, 1] }) }] }]}>
      <Text style={s.float}>{text}</Text><CoinIcon size={22} />
    </Animated.View>
  );
}

export default function FarmScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const utils = trpc.useUtils();
  const [box, setBox] = useState({ w: 400, h: 700 });
  const [openCat, setOpenCat] = useState<Cat | null>(null);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [floats, setFloats] = useState<{ id: number; text: string; x: number; y: number }[]>([]);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);
  const scroller = useRef<ScrollView>(null);
  const didCenter = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);

  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 8000, refetchOnWindowFocus: true });
  const lastPos = useRef({ x: 400, y: 400 });
  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (r: any) => {
      setFloats((f) => [...f, { id: Date.now(), text: `+${Number(r.amount).toFixed(2)}`, x: lastPos.current.x, y: lastPos.current.y }]);
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
    },
    onError: (e) => setToast(`تعذر الجمع: ${e.message}`),
  });

  // مقياس العالم: صغير بما يكفي ليظهر جزء كبير من المزرعة على الهاتف، والباقي بالتمرير الأفقي
  const sc = Math.min(box.h / WH, Math.max(0.3, box.w / 820));
  const worldW = WW * sc;
  const worldH = WH * sc;
  const oy = Math.max(0, box.h - worldH - 92);   // مساحة عشب للشريط العلوي، والأزرار السفلية فوق الأرض
  const chipScale = Math.min(1, Math.max(0.85, sc * 2));
  const animals: any[] = state.data?.animals ?? [];
  const productions: any[] = state.data?.productions ?? [];
  const pending = useMemo(() => productions.filter((p) => !p.collectedAt), [productions]);
  const pendingByAnimal = useMemo(() => new Map(pending.map((p) => [p.animalId, p])), [pending]);
  const coins = Number(state.data?.wallet ?? 0);
  const collected = productions.length - pending.length;
  const tasks = [
    { t: "اشترِ أول حيوان من المتجر", ok: animals.length >= 1 },
    { t: "امتلك 3 حيوانات", ok: animals.length >= 3 },
    { t: "اجمع أول منتج", ok: collected >= 1 },
  ];
  const done = tasks.filter((t) => t.ok).length;
  const level = 1 + Math.floor(animals.length / 3);
  const prog = (animals.length % 3) / 3;
  const doCollect = (x: number, y: number, id: number) => { lastPos.current = { x: x * sc, y: y * sc }; collect.mutate({ productionId: id }); };

  // عناصر العالم مرتبة بالعمق
  const items = useMemo(() => {
    const out: React.ReactNode[] = [];
    WORLD.scenery.forEach((it, i) => out.push(<WorldSprite key={`s${i}`} name={it.n as SpriteName} x={it.x} y={it.y} w={it.w} scale={sc} />));
    CAT_KEYS.forEach((key) => {
      const c = CATS[key];
      const list = animals.filter((a) => a.animalType === key);
      if (list.length === 0 && key === "bee") out.push(<WorldSprite key="bee0" name="beehive" x={c.slots[0][0]} y={c.slots[0][1]} w={c.w} scale={sc} opacity={0.55} />);
      list.slice(0, 4).forEach((a, i) => {
        const [x, y] = c.slots[i];
        const prod = pendingByAnimal.get(a.id);
        const w = c.w * sc, h = w * ((WORLD.aspect as any)[c.sprite] ?? 1);
        const bubble = prod ? <View style={{ position: "absolute", left: w / 2 - 15, top: -30 }}><Bob><Pressable onPress={() => doCollect(x, y - h * 0.9 / sc, prod.id)} hitSlop={10} style={s.bubble}><ProductArt type={prod.productType} size={24} /></Pressable></Bob></View> : null;
        out.push(
          <View key={`a${a.id}`} style={{ position: "absolute", left: x * sc - w / 2, top: y * sc - h, width: w, height: h, zIndex: Math.round(y) }}>
            {key === "bee" ? (
              <Pressable onPress={() => setOpenCat(key)} style={{ flex: 1 }}><AnimalArt type={key} size={w} /></Pressable>
            ) : (
              <WalkingAnimal type={key} w={w} h={h} sc={sc} home={[x, y]} area={key === "pig" ? WORLD.pen : WORLD.pasture} seed={a.id + i} onPress={() => setOpenCat(key)}>{bubble}</WalkingAnimal>
            )}
            {key === "bee" ? bubble : null}
          </View>,
        );
      });
      const [lx, ly] = c.label;
      out.push(
        <View key={`l${key}`} pointerEvents="box-none" style={{ position: "absolute", left: lx * sc - 70, top: ly * sc, width: 140, alignItems: "center", zIndex: 9000 }}>
          <Pressable onPress={() => (list.length === 0 ? router.push("/(tabs)/store") : setOpenCat(key))} hitSlop={6} style={[s.chip, { transform: [{ scale: chipScale }] }]}>
            <Text style={s.chipText} numberOfLines={1}>{c.name}</Text>
            {list.length === 0 ? <View style={s.chipPlus}><Text style={s.chipPlusText}>+</Text></View> : list.length > 4 ? <Text style={s.chipMore}>+{list.length - 4}</Text> : null}
          </Pressable>
        </View>,
      );
    });
    return out;
  }, [animals, pendingByAnimal, sc, chipScale]);

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right"]}>
      <View style={s.field} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }}>
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} bounces={false}
          contentContainerStyle={{ width: worldW, height: box.h }}
          onContentSizeChange={() => { if (!didCenter.current && worldW > box.w) { didCenter.current = true; scroller.current?.scrollTo({ x: Math.max(0, Math.min(worldW - box.w, 560 * sc - box.w / 2)), animated: false }); } }}>
          <View style={{ width: worldW, height: box.h }}>
            <View style={{ position: "absolute", left: 0, top: oy, width: worldW, height: worldH }}>
            <Ground s={sc} oy={oy} h={box.h} />
            {items}
            {floats.map((f) => <FloatText key={f.id} text={f.text} x={f.x} y={f.y} onDone={() => setFloats((l) => l.filter((q) => q.id !== f.id))} />)}
            </View>
          </View>
        </ScrollView>

        {toast ? <View style={[s.errBar, { top: undefined, bottom: 100, left: 12, right: 12 }]}><Text style={s.errBarText}>{toast}</Text></View> : null}
        {state.error ? <View style={s.errBar}><Text style={s.errBarText}>تعذر تحميل المزرعة: {state.error.message}</Text></View> : null}
        {/* ===== الشريط العلوي ===== */}
        <View style={s.topBar} pointerEvents="box-none">
          <Pressable onPress={() => router.push("/(tabs)/profile")} style={s.avatar}><AvatarFlower size={44} /></Pressable>
          <View style={s.levelPill}>
            <View style={s.levelStar}><StarIcon size={30} /><Text style={s.levelNum}>{level}</Text></View>
            <View style={s.barBg}><View style={[s.barFill, { width: `${Math.max(6, prog * 100)}%` }]} /><Text style={s.barText}>{animals.length % 3} / 3</Text></View>
          </View>
          <View style={[s.pill, { flex: 1 }]}>
            <CoinIcon size={28} /><Text style={s.pillText}>{fmt(coins)}</Text>
            <Pressable onPress={() => router.push("/receive")} style={s.plus}><Text style={s.plusText}>+</Text></Pressable>
          </View>
        </View>
        <View style={s.topRight} pointerEvents="box-none">
          <MiniBtn icon={<MailIcon size={30} />} onPress={() => router.push("/notifications")} />
          <MiniBtn icon={<GearIcon size={30} />} onPress={() => router.push("/settings")} />
        </View>

        {/* ===== يسار: المهام ===== */}
        <View style={s.leftCol} pointerEvents="box-none">
          <Pressable onPress={() => setTasksOpen(true)} style={s.taskBtn}>
            <GiftIcon size={34} />
            {pending.length === 0 && done < 3 ? <View style={s.alert}><Text style={s.alertText}>!</Text></View> : null}
            <Text style={s.taskLabel}>مهام جديدة</Text>
            <Text style={s.taskCount}>{done}/3</Text>
          </Pressable>
          {pending.length > 0 ? (
            <View style={s.readyChip}><ProductArt type={pending[0].productType} size={22} /><Text style={s.readyText}>{pending.length} جاهز للجمع</Text></View>
          ) : null}
        </View>

        {/* ===== أسفل ===== */}
        <View style={s.bottomRow} pointerEvents="box-none">
          <Pressable onPress={() => router.push("/(tabs)/store")} style={s.shopBtn}>
            <ShopIcon size={58} /><Text style={s.shopLabel}>المتجر</Text>
          </Pressable>
          <View style={s.bottomGroup}>
            <LabelBtn icon={<BarnIcon size={40} />} label="الحظيرة" onPress={() => setOpenCat("chicken")} />
            <LabelBtn icon={<BasketIcon size={40} />} label="المخزن" onPress={() => router.push("/(tabs)/storage")} badge={pending.length || undefined} />
            <LabelBtn icon={<CoinIcon size={38} />} label="المحفظة" onPress={() => router.push("/(tabs)/assets")} />
            <LabelBtn icon={<GearIcon size={36} />} label="القائمة" onPress={() => router.push("/menu")} />
          </View>
        </View>
      </View>

      {/* ===== نافذة الحظيرة ===== */}
      <Modal visible={!!openCat} transparent animationType="slide" onRequestClose={() => setOpenCat(null)}>
        <View style={s.modalBg}><View style={s.modal}>
          {(() => {
            if (!openCat) return null;
            const c = CATS[openCat];
            const list = animals.filter((a) => a.animalType === openCat);
            return (<>
              <View style={s.modalHead}><Text style={s.modalTitle}>{c.name}</Text><Pressable onPress={() => setOpenCat(null)} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
              <View style={s.tabs}>
                {CAT_KEYS.map((k) => (
                  <Pressable key={k} onPress={() => setOpenCat(k)} style={[s.tab, k === openCat && s.tabOn]}>
                    <Text style={[s.tabText, k === openCat && s.tabTextOn]}>{CATS[k].name.replace("حظيرة ", "").replace("منطقة ", "")} ({animals.filter((a) => a.animalType === k).length})</Text>
                  </Pressable>
                ))}
              </View>
              {list.length === 0 ? <><Text style={s.empty}>لا حيوانات هنا بعد.</Text><Pressable style={s.buyNow} onPress={() => { setOpenCat(null); router.push("/(tabs)/store"); }}><Text style={s.collectText}>الذهاب إلى المتجر</Text></Pressable></> : list.map((a) => {
                const prod = pendingByAnimal.get(a.id);
                const rem = Math.max(0, new Date(a.nextProductionAt).getTime() - now);
                return (
                  <View key={a.id} style={s.row}>
                    <AnimalArt type={openCat} size={48} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>{a.displayName} #{a.id}</Text>
                      <Text style={s.rowMeta}>{prod ? `جاهز: ${prod.productName}` : rem > 0 ? `الإنتاج بعد ${Math.floor(rem / 3600000)}س ${Math.floor((rem % 3600000) / 60000)}د` : "جارٍ التحديث"}</Text>
                    </View>
                    {prod ? <Pressable disabled={collect.isPending} onPress={() => { lastPos.current = { x: box.w / 2, y: box.h / 2 }; collect.mutate({ productionId: prod.id }); }} style={s.collect}><Text style={s.collectText}>اجمع +{Number(prod.amount).toFixed(2)}</Text></Pressable> : <Text style={s.rowMeta}>قيد الإنتاج</Text>}
                  </View>
                );
              })}
              <Text style={s.note}>الإنتاج يُحسب على السيرفر ولا يضيع إن لم تجمعه. العملات للعب فقط.</Text>
            </>);
          })()}
        </View></View>
      </Modal>

      {/* ===== نافذة المهام ===== */}
      <Modal visible={tasksOpen} transparent animationType="fade" onRequestClose={() => setTasksOpen(false)}>
        <View style={s.modalBg}><View style={s.modal}>
          <View style={s.modalHead}><Text style={s.modalTitle}>المهام ({done}/3)</Text><Pressable onPress={() => setTasksOpen(false)} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View>
          {tasks.map((t) => (
            <View key={t.t} style={s.row}><View style={[s.check, t.ok && { backgroundColor: "#46C13A", borderColor: "#2E8F25" }]}><Text style={{ color: "#fff", fontWeight: "900" }}>{t.ok ? "✓" : ""}</Text></View><Text style={[s.rowTitle, { flex: 1 }]}>{t.t}</Text></View>
          ))}
        </View></View>
      </Modal>
    </ScreenContainer>
  );
}

function MiniBtn({ icon, onPress }: { icon: React.ReactNode; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [s.mini, pressed && { transform: [{ scale: 0.94 }] }]}>{icon}</Pressable>;
}
function LabelBtn({ icon, label, onPress, badge }: { icon: React.ReactNode; label: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.lbtn, pressed && { transform: [{ scale: 0.94 }] }]}>
      {icon}<Text style={s.lbtnText}>{label}</Text>
      {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View> : null}
    </Pressable>
  );
}

const CREAM = "#F8E3B3", EDGE = "#D9A859", BROWN = "#7A4A1E";
const s = StyleSheet.create({
  field: { flex: 1, backgroundColor: "#6DB83F", overflow: "hidden" },
  errBar: { position: "absolute", top: 120, left: 100, right: 70, backgroundColor: "#FDE8E4", borderColor: "#E5352B", borderWidth: 1.5, borderRadius: 10, padding: 8, zIndex: 99999 },
  errBarText: { color: "#8E1F18", fontSize: 11, fontWeight: "800", textAlign: "right" },
  bubble: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#fff", borderWidth: 2, borderColor: "#F3B63F", alignItems: "center", justifyContent: "center" },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(122,74,30,0.92)", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: "#5C3719" },
  chipText: { color: "#FFF1D0", fontSize: 9, fontWeight: "900" },
  chipPlus: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#46C13A", alignItems: "center", justifyContent: "center" },
  chipPlusText: { color: "#fff", fontSize: 11, fontWeight: "900", lineHeight: 13 },
  chipMore: { color: "#FFD98A", fontSize: 9, fontWeight: "900" },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tab: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: CREAM, borderWidth: 2, borderColor: EDGE },
  tabOn: { backgroundColor: "#8A5530", borderColor: "#5C3719" },
  tabText: { fontSize: 11, fontWeight: "900", color: BROWN },
  tabTextOn: { color: "#FFF1D0" },
  buyNow: { alignSelf: "center", backgroundColor: "#46C13A", borderRadius: 12, borderWidth: 2, borderColor: "#2E8F25", paddingHorizontal: 18, paddingVertical: 8 },
  floatWrap: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 3 },
  float: { fontSize: 22, fontWeight: "900", color: "#FFF", textShadowColor: "#1E5A12", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  topBar: { position: "absolute", top: 8, left: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 6 },
  avatar: { width: 52, height: 52, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  levelPill: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(235,245,225,0.92)", borderRadius: 20, height: 36, paddingRight: 8, minWidth: 96 },
  levelStar: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  levelNum: { position: "absolute", color: "#fff", fontWeight: "900", fontSize: 13, textShadowColor: "#5B2A9A", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  barBg: { flex: 1, height: 16, borderRadius: 8, backgroundColor: "#BFD0C0", overflow: "hidden", justifyContent: "center" },
  barFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "#4BA3F0" },
  barText: { textAlign: "center", fontSize: 10, fontWeight: "900", color: "#fff" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(235,245,225,0.92)", borderRadius: 20, paddingLeft: 4, paddingRight: 4, height: 36 },
  pillText: { fontWeight: "900", color: "#5A3416", fontSize: 17, flex: 1, textAlign: "left" },
  plus: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#46C13A", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  plusText: { color: "#fff", fontWeight: "900", fontSize: 19, marginTop: -2 },
  topRight: { position: "absolute", right: 8, top: 66, gap: 8 },
  mini: { width: 46, height: 46, borderRadius: 13, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", justifyContent: "center" },
  leftCol: { position: "absolute", left: 8, top: 66, gap: 8, alignItems: "flex-start" },
  taskBtn: { width: 86, borderRadius: 14, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", paddingVertical: 4 },
  taskLabel: { fontSize: 11, fontWeight: "900", color: BROWN },
  taskCount: { fontSize: 11, fontWeight: "900", color: "#B4570F" },
  alert: { position: "absolute", top: -8, right: -8, width: 22, height: 22, borderRadius: 11, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  alertText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  readyChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff", borderRadius: 16, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 2, borderColor: "#F3B63F" },
  readyText: { fontSize: 11, fontWeight: "900", color: BROWN },
  bottomRow: { position: "absolute", left: 8, right: 8, bottom: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  shopBtn: { width: 74, alignItems: "center" },
  shopLabel: { marginTop: -4, fontWeight: "900", fontSize: 13, color: "#fff", textShadowColor: "#5C3719", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  bottomGroup: { flexDirection: "row", gap: 5 },
  lbtn: { width: 62, height: 66, borderRadius: 14, backgroundColor: CREAM, borderWidth: 3, borderColor: EDGE, alignItems: "center", justifyContent: "center", gap: 1 },
  lbtnText: { fontSize: 10.5, fontWeight: "900", color: BROWN },
  badge: { position: "absolute", top: -8, right: -6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: "#fff" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#FFF6E2", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10, maxHeight: "75%" },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontWeight: "900", color: "#5A3A12" },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: CREAM, alignItems: "center", justifyContent: "center" },
  closeText: { fontWeight: "900", color: "#8A5530", fontSize: 20, marginTop: -2 },
  empty: { textAlign: "center", color: "#7A6A4A", paddingVertical: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: 14, padding: 10 },
  rowTitle: { fontWeight: "900", color: "#3F2C10", textAlign: "right" },
  rowMeta: { fontSize: 11, color: "#7A6A4A", marginTop: 3, textAlign: "right" },
  collect: { backgroundColor: "#46C13A", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 2, borderColor: "#2E8F25" },
  collectText: { color: "#fff", fontWeight: "900", fontSize: 12 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: "#C9B88A", alignItems: "center", justifyContent: "center" },
  note: { fontSize: 10, color: "#8A7A58", textAlign: "center", lineHeight: 16 },
});
