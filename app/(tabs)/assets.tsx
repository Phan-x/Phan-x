/**
 * المحفظة — إعادة بناء كاملة على نمط التصميم المرجعي (assets/wallet/reference_design.png).
 *
 * بنية الشاشة (سبب إصلاح التمرير جذرياً):
 *   Root (ثابت، ملء الشاشة، لا يتحرك)
 *    ├─ الخلفية (مزرعة) ثابتة
 *    ├─ الشريط العلوي الثابت: الأرصدة + عنوان المحفظة + زر الإغلاق + زينة
 *    └─ ScrollView واحد (flex:1) يحوي كل شيء آخر: بطاقتا الأرصدة، الأزرار، التحويلات، سجل العمليات.
 *  لا يوجد أي تمرير متداخل، ولا ارتفاع ثابت يقصّ المحتوى على الشاشات القصيرة (هاتف أفقي).
 *  على الويب: الصفحة الخلفية مقفلة (overflow hidden)، والتمرير داخل المحفظة فقط (لمس / عجلة الماوس).
 *
 * - الأرصدة والسجل من الخادم فقط؛ العميل لا يعدّل أي رصيد.
 * - النوافذ (إيداع/سحب/تحويل/تأكيد) طبقات داخل الشاشة نفسها (ليست Modal) لتتراكب بشكل موثوق.
 * - الشبكات: بطاقة لكل شبكة بشعارها الأصلي (رابط رسمي) مع شعار محلي احتياطي، ولا تُعرض إلا الشبكة المدعومة فعلاً من الخادم.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "qrcode";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";

const BG = require("../../assets/farm/world_land.jpg");
const IMG = {
  coin: require("../../assets/wallet/icons/coin.png"),
  usdt: require("../../assets/wallet/icons/usdt.png"),
  coinS: require("../../assets/wallet/icons/coin_small.png"),
  usdtS: require("../../assets/wallet/icons/usdt_small.png"),
  arrow: require("../../assets/wallet/icons/arrow.png"),
  badge: require("../../assets/wallet/icons/badge_discount.png"),
  notepad: require("../../assets/wallet/icons/notepad.png"),
  txDeposit: require("../../assets/wallet/icons/tx_deposit.png"),
  txSwap: require("../../assets/wallet/icons/tx_swap.png"),
  txWithdraw: require("../../assets/wallet/icons/tx_withdraw.png"),
  clock: require("../../assets/wallet/icons/clock.png"),
  check: require("../../assets/wallet/icons/check.png"),
  close: require("../../assets/wallet/buttons/close.png"),
  plus: require("../../assets/wallet/buttons/plus.png"),
  withdraw: require("../../assets/wallet/buttons/withdraw_icon.png"),
  deposit: require("../../assets/wallet/buttons/deposit_icon.png"),
  titleWallet: require("../../assets/wallet/decor/title_wallet.png"),
  barrel: require("../../assets/wallet/decor/barrel.png"),
  leavesL: require("../../assets/wallet/decor/leaves_left.png"),
  leavesR: require("../../assets/wallet/decor/leaves_right.png"),
  net: {
    TRC20: require("../../assets/wallet/networks/tron.png"),
    ERC20: require("../../assets/wallet/networks/ethereum.png"),
    BEP20: require("../../assets/wallet/networks/bnb.png"),
    TON: require("../../assets/wallet/networks/ton.png"),
  } as Record<string, any>,
};

const C = {
  wood: "#B8742E", woodDark: "#7A4416", woodLight: "#E9A546", woodHi: "#F6C26B",
  cream: "#FFF3D2", creamDark: "#F2D9A0", ink: "#4A2E0B", mute: "#8A6A35",
  green: "#3FAE2F", greenDark: "#277A1D", orange: "#F59B1E", orangeDark: "#C46A08",
  red: "#D9342B", redDark: "#9E1F18",
};
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });
const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 40).padEnd(20, "x");
const rtl: any = { writingDirection: "rtl", textAlign: "right" };
const webRoot: any = Platform.OS === "web" ? { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, height: "100dvh", zIndex: 50 } : null;
const webScroll: any = Platform.OS === "web" ? { overscrollBehavior: "contain", touchAction: "pan-y", WebkitOverflowScrolling: "touch" } : null;

/** ويب: يمنع تمرير الصفحة الخلفية ما دامت المحفظة مفتوحة؛ يُزال عند المغادرة. */
function useWebLock() {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const st = document.createElement("style");
    st.textContent = "html,body{overflow:hidden!important;overscroll-behavior:none!important;height:100%!important}";
    document.head.appendChild(st);
    return () => { st.remove(); };
  }, []));
}

type Kind = "deposit" | "withdrawal" | "coin_to_usdt" | "usdt_to_coin";
const KIND_LABEL: Record<Kind, string> = { deposit: "إيداع USDT", withdrawal: "سحب USDT", coin_to_usdt: "تحويل عملات إلى USDT (خصم 5%)", usdt_to_coin: "تحويل USDT إلى عملات" };
const STATUS_LABEL = { pending: "قيد الانتظار", completed: "مؤكد", rejected: "مرفوض" } as const;

type Net = {
  code: string; name: string; chain: string; logo: string | null; color: string; feeUsd: number; feeToken: string;
  minDeposit: number; minWithdraw: number; txidHint: string; address?: string; addressPattern: string | null; sameAddressFormatAs: string | null;
};

/* ---------- أبعاد متجاوبة + أنماط ---------- */
const SCtx = createContext<ReturnType<typeof makeStyles> & { wide: boolean; short: boolean }>(null as any);
const useS = () => useContext(SCtx);

function makeStyles(wide: boolean, short: boolean) {
  const topH = short ? 56 : 64;
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: "#9BD36B", overflow: "hidden" },
    topbar: { height: topH, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10 },
    topbar2: { height: topH + 52, paddingHorizontal: 10, paddingTop: 4 },
    topRow: { height: topH - 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    pills: { flexDirection: "row", gap: 8, alignItems: "center", flexShrink: 1 },
    pill: { height: 42, minWidth: short ? 118 : 128, maxWidth: 172, flexShrink: 1, flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: 4, gap: 5, borderRadius: 21, backgroundColor: "rgba(52,72,110,0.62)", borderWidth: 2, borderColor: "rgba(255,255,255,0.35)" },
    pillIcon: { width: 32, height: 32 },
    pillText: { flex: 1, color: "#fff", fontWeight: "900", fontSize: 17, textAlign: "center" },
    pillPlus: { width: 34, height: 34 },
    closeBtn: { width: 52, height: 52 },
    titleLayer: { position: "absolute", left: 0, right: 0, top: 0, height: topH, alignItems: "center", justifyContent: "center" },
    titleRow: { height: 52, alignItems: "center", justifyContent: "center" },
    titlePlank: { minWidth: short ? 176 : 210, height: 44, borderRadius: 16, backgroundColor: C.wood, borderColor: C.woodDark, borderWidth: 3, borderBottomWidth: 6, alignItems: "center", justifyContent: "center", paddingLeft: 56, paddingRight: 28 },
    title: { color: "#fff", fontSize: 26, fontWeight: "900", textShadowColor: C.woodDark, textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
    titleIcon: { position: "absolute", left: -6, top: -10, width: 56, height: 54 },
    leafL: { position: "absolute", left: -58, top: -14, width: 70, height: 52 },
    leafR: { position: "absolute", right: -58, top: -14, width: 70, height: 52 },

    scroll: { flex: 1 },
    content: { alignItems: "center", paddingTop: 6 },
    inner: { width: "100%", maxWidth: 1000 },

    frameOuter: { backgroundColor: C.woodDark, borderRadius: 30, paddingBottom: 8 },
    frameInner: { backgroundColor: C.woodLight, borderRadius: 28, borderWidth: 4, borderColor: C.wood, padding: 10, gap: 10, overflow: "hidden" },
    frameHi: { position: "absolute", top: 0, left: 0, right: 0, height: 12, backgroundColor: "rgba(255,255,255,0.28)" },
    grain: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: "rgba(122,68,22,0.12)" },

    balRow: { flexDirection: "row", gap: 10 },
    balCard: { flex: 1, minHeight: short ? 70 : 84, backgroundColor: C.cream, borderColor: C.creamDark, borderWidth: 3, borderBottomWidth: 5, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 8 },
    balIcon: { width: short ? 54 : 64, height: short ? 54 : 64 },
    balLabel: { color: C.ink, fontWeight: "800", fontSize: 15 },
    balValue: { color: C.ink, fontWeight: "900", fontSize: short ? 28 : 32, maxWidth: "100%" },

    actions: { flexDirection: wide ? "row" : "column", gap: 10 },
    actionGroup: { flexDirection: "row", gap: 10, flex: wide ? 1.25 : undefined, backgroundColor: "rgba(255,243,210,0.55)", borderRadius: 22, borderWidth: 3, borderColor: C.creamDark, padding: 8 },
    convRowWrap: { flexDirection: "row", gap: 10, flex: wide ? 1.5 : undefined },
    bigBtn: { flex: 1, minHeight: wide ? 96 : 76, borderRadius: 22, borderWidth: 3, borderBottomWidth: 7, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8 },
    bigBtnIcon: { width: 58, height: 58 },
    bigBtnText: { color: "#fff", fontWeight: "900", fontSize: 24, textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 2 } },

    convCard: { flex: 1, minHeight: 130, backgroundColor: C.cream, borderColor: C.creamDark, borderWidth: 3, borderBottomWidth: 5, borderRadius: 20, padding: 8, alignItems: "center", justifyContent: "space-between", gap: 4 },
    convTitle: { color: C.ink, fontWeight: "900", fontSize: 13, textAlign: "center", minHeight: 34 },
    convRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    convIcon: { width: 40, height: 40 },
    convArrow: { width: 34, height: 20 },
    badge: { position: "absolute", top: -14, left: 4, width: 74, height: 30, zIndex: 2 },

    btn3: { minHeight: 52, borderRadius: 18, borderWidth: 3, borderBottomWidth: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, flexDirection: "row", gap: 8 },
    btn3Text: { color: "#fff", fontWeight: "900", fontSize: 19, textShadowColor: "rgba(0,0,0,0.3)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },

    histHead: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: C.wood, borderColor: C.woodDark, borderWidth: 3, borderBottomWidth: 5, borderRadius: 18 },
    histTitle: { color: "#fff", fontWeight: "900", fontSize: 22, textShadowColor: C.woodDark, textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
    histWrap: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
    barrel: { width: 104, height: 140, marginBottom: -6 },
    histBody: { flex: 1, backgroundColor: C.cream, borderColor: C.creamDark, borderWidth: 3, borderBottomWidth: 5, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
    empty: { textAlign: "center", color: C.mute, marginVertical: 24, fontWeight: "800", fontSize: 16 },
    hRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1.5, borderBottomColor: C.creamDark },
    hIcon: { width: 34, height: 34 },
    hTitle: { color: C.ink, fontWeight: "900", fontSize: 15 },
    hMeta: { color: C.mute, fontWeight: "700", fontSize: 12, marginTop: 2 },
    hAmt: { fontWeight: "900", fontSize: 17, minWidth: 96, textAlign: "left" },

    overlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, backgroundColor: "rgba(30,15,0,0.58)" },
    sheetWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 8 },
    sheet: { backgroundColor: C.cream, borderColor: C.wood, borderWidth: 4, borderBottomWidth: 8, borderRadius: 26, overflow: "hidden" },
    sheetHead: { height: 58, backgroundColor: C.wood, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10 },
    sheetTitle: { flex: 1, color: "#fff", fontSize: 22, fontWeight: "900", textShadowColor: C.woodDark, textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
    sheetClose: { width: 46, height: 46 },
    sheetBody: { padding: 12, gap: 12 },
    sheetFoot: { flexDirection: "row", gap: 10, padding: 10, backgroundColor: C.creamDark, borderTopWidth: 3, borderTopColor: C.wood },

    fieldLabel: { color: C.ink, fontWeight: "900", fontSize: 15, marginBottom: 4 },
    input: { minHeight: 54, backgroundColor: "#fff", borderColor: C.wood, borderWidth: 3, borderRadius: 16, paddingHorizontal: 12, fontSize: 18, color: C.ink, fontWeight: "800" },
    hint: { color: C.mute, fontWeight: "700", fontSize: 13, lineHeight: 20 },
    warn: { color: C.redDark, fontWeight: "800", fontSize: 13, lineHeight: 20 },
    amber: { color: C.orangeDark, fontWeight: "800", fontSize: 13, lineHeight: 20 },
    summary: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 3, borderColor: C.creamDark, padding: 10, gap: 8 },
    sumRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
    sumK: { color: C.mute, fontWeight: "800", fontSize: 14 },
    sumV: { color: C.ink, fontWeight: "900", fontSize: 15, flexShrink: 1 },
    chipAll: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.orange, borderColor: C.orangeDark, borderWidth: 3, borderBottomWidth: 5, alignItems: "center", justifyContent: "center" },

    netCard: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 72, borderRadius: 18, borderWidth: 3, borderColor: C.creamDark, backgroundColor: "#fff", padding: 8 },
    netCardOn: { borderColor: C.green, backgroundColor: "#EAF8DF" },
    netName: { color: C.ink, fontWeight: "900", fontSize: 18 },
    netChain: { color: C.mute, fontWeight: "700", fontSize: 12 },
    netMeta: { color: C.ink, fontWeight: "800", fontSize: 12, lineHeight: 18 },
    netTick: { width: 28, height: 28 },
    selBanner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#EAF8DF", borderColor: C.green, borderWidth: 3, borderRadius: 16, padding: 8 },
    addrBox: { backgroundColor: "#fff", borderColor: C.creamDark, borderWidth: 3, borderRadius: 18, padding: 10, gap: 8 },
    addr: { color: C.ink, fontWeight: "800", fontSize: 13, textAlign: "center" },
    depRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
    depTxt: { color: C.ink, fontWeight: "800", fontSize: 13 },
    depStatus: { fontWeight: "900", fontSize: 13, color: C.orangeDark },
  });
}

/* ---------- عناصر صغيرة ---------- */
function NetLogo({ code, uri, size = 44 }: { code: string; uri?: string | null; size?: number }) {
  const [ok, setOk] = useState(false);
  const local = IMG.net[code];
  return (
    <View style={{ width: size, height: size }}>
      {!ok && local ? <Image source={local} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
      {uri ? <Image source={{ uri }} resizeMode="contain" onLoad={() => setOk(true)} onError={() => setOk(false)} style={[StyleSheet.absoluteFill, { opacity: ok ? 1 : 0 }]} /> : null}
    </View>
  );
}

function Btn3D({ label, color, dark, onPress, icon, disabled, flex }: { label: string; color: string; dark: string; onPress: () => void; icon?: any; disabled?: boolean; flex?: boolean }) {
  const st = useS();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.btn3, flex && { flex: 1 }, { backgroundColor: color, borderColor: dark }, disabled && { opacity: 0.55 }, pressed && { transform: [{ scale: 0.97 }] }]}>
      {icon ? <Image source={icon} resizeMode="contain" style={{ width: 30, height: 30 }} /> : null}
      <Text style={[st.btn3Text, rtl, { textAlign: "center" }]}>{label}</Text>
    </Pressable>
  );
}

function Pill({ icon, value, onPlus, label }: { icon: any; value: string; onPlus: () => void; label: string }) {
  const st = useS();
  return (
    <View style={st.pill} accessibilityLabel={`${label} ${value}`}>
      <Image source={icon} resizeMode="contain" style={st.pillIcon} />
      <Text style={st.pillText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Pressable onPress={onPlus} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label} — إضافة`}>
        <Image source={IMG.plus} resizeMode="contain" style={st.pillPlus} />
      </Pressable>
    </View>
  );
}

function BalanceCard({ icon, label, value }: { icon: any; label: string; value: string }) {
  const st = useS();
  return (
    <View style={st.balCard} accessibilityLabel={`${label} ${value}`}>
      <Image source={icon} resizeMode="contain" style={st.balIcon} />
      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={[st.balLabel, rtl, { textAlign: "center" }]}>{label}</Text>
        <Text style={st.balValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    </View>
  );
}

function BigButton({ icon, label, color, dark, onPress }: { icon: any; label: string; color: string; dark: string; onPress: () => void }) {
  const st = useS();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.bigBtn, { backgroundColor: color, borderColor: dark }, pressed && { transform: [{ scale: 0.97 }] }]}>
      <Text style={[st.bigBtnText, rtl, { textAlign: "center" }]}>{label}</Text>
      <Image source={icon} resizeMode="contain" style={st.bigBtnIcon} />
    </Pressable>
  );
}

function ConvertCard({ title, from, to, badge, onPress }: { title: string; from: any; to: any; badge?: boolean; onPress: () => void }) {
  const st = useS();
  return (
    <View style={st.convCard}>
      {badge ? <Image source={IMG.badge} resizeMode="contain" style={st.badge} /> : null}
      <Text style={[st.convTitle, rtl, { textAlign: "center" }]} numberOfLines={2}>{title}</Text>
      <View style={st.convRow}>
        <Image source={from} resizeMode="contain" style={st.convIcon} />
        <Image source={IMG.arrow} resizeMode="contain" style={st.convArrow} />
        <Image source={to} resizeMode="contain" style={st.convIcon} />
      </View>
      <View style={{ alignSelf: "stretch" }}><Btn3D label="تحويل" color={C.green} dark={C.greenDark} onPress={onPress} /></View>
    </View>
  );
}

function WoodFrame({ children }: { children: React.ReactNode }) {
  const st = useS();
  return (
    <View style={st.frameOuter}>
      <View style={st.frameInner}>
        <View pointerEvents="none" style={st.frameHi} />
        {[18, 40, 63, 86].map((p) => <View key={p} pointerEvents="none" style={[st.grain, { top: `${p}%` as any }]} />)}
        {children}
      </View>
    </View>
  );
}

function Overlay({ children, z = 100, onBackdrop }: { children: React.ReactNode; z?: number; onBackdrop?: () => void }) {
  const st = useS();
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.overlay, { zIndex: z }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onBackdrop} accessibilityLabel="إغلاق" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[st.sheetWrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

function Sheet({ title, onClose, footer, children }: { title: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const st = useS();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Overlay onBackdrop={onClose}>
      <View style={[st.sheet, { width: Math.min(width - 24, 620), maxHeight: height - insets.top - insets.bottom - 16 }]}>
        <View style={st.sheetHead}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="إغلاق"><Image source={IMG.close} resizeMode="contain" style={st.sheetClose} /></Pressable>
          <Text style={[st.sheetTitle, rtl, { textAlign: "center" }]} numberOfLines={1}>{title}</Text>
          <View style={st.sheetClose} />
        </View>
        <ScrollView style={[{ flexGrow: 0, flexShrink: 1 }, webScroll]} contentContainerStyle={st.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator bounces={false}>{children}</ScrollView>
        {footer ? <View style={st.sheetFoot}>{footer}</View> : null}
      </View>
    </Overlay>
  );
}

const Row = ({ k, v, strong, net }: { k: string; v: string; strong?: boolean; net?: Net | null }) => {
  const st = useS();
  return (
    <View style={st.sumRow}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
        {net ? <NetLogo code={net.code} uri={net.logo} size={24} /> : null}
        <Text style={[st.sumV, strong && { color: C.greenDark, fontSize: 18 }]}>{v}</Text>
      </View>
      <Text style={[st.sumK, rtl]}>{k}</Text>
    </View>
  );
};
const Field = ({ label, right, ...p }: any) => {
  const st = useS();
  return (
    <View>
      <Text style={[st.fieldLabel, rtl]}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "stretch" }}>
        <TextInput {...p} placeholderTextColor="#A98B5A" style={[st.input, { flex: 1 }]} />
        {right}
      </View>
    </View>
  );
};

function NetPicker({ nets, selected, onSelect, mode }: { nets: Net[]; selected?: string; onSelect: (c: string) => void; mode: "deposit" | "withdraw" }) {
  const st = useS();
  return (
    <View style={{ gap: 8 }}>
      {nets.map((n) => {
        const on = n.code === selected;
        return (
          <Pressable key={n.code} onPress={() => onSelect(n.code)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${n.name} ${n.chain}`} style={[st.netCard, on && st.netCardOn]}>
            {on ? <Image source={IMG.check} resizeMode="contain" style={st.netTick} /> : <View style={st.netTick} />}
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={[st.netName]}>{n.name}</Text>
              <Text style={[st.netChain, rtl]}>{n.chain}</Text>
              <Text style={[st.netMeta, rtl]}>رسوم الشبكة (تقديرية): {n.feeToken}</Text>
              <Text style={[st.netMeta, rtl]}>الحد الأدنى لل{mode === "deposit" ? "إيداع" : "سحب"}: {fmt(mode === "deposit" ? n.minDeposit : n.minWithdraw, 2)} USDT</Text>
            </View>
            <NetLogo code={n.code} uri={n.logo} size={48} />
          </Pressable>
        );
      })}
    </View>
  );
}

function SelectedNet({ net }: { net: Net }) {
  const st = useS();
  return (
    <View style={st.selBanner}>
      <NetLogo code={net.code} uri={net.logo} size={36} />
      <Text style={[st.netName, rtl, { flex: 1 }]}>الشبكة المختارة: {net.name} ({net.chain})</Text>
    </View>
  );
}

function HistoryRow({ t, netMap }: { t: any; netMap: Record<string, Net> }) {
  const st = useS();
  const kind = t.kind as Kind;
  const icon = kind === "deposit" ? IMG.txDeposit : kind === "withdrawal" ? IMG.txWithdraw : IMG.txSwap;
  const out = kind === "withdrawal";
  let amountText = "";
  if (kind === "usdt_to_coin") amountText = `+ ${fmt(Number(t.net))} عملة`;
  else if (kind === "coin_to_usdt") amountText = `+ ${fmt(Number(t.net), 4)} USDT`;
  else amountText = `${out ? "-" : "+"} ${fmt(Number(t.amount), 4)} USDT`;
  const fee = Number(t.fee);
  const statusColor = t.status === "rejected" ? C.red : t.status === "pending" ? C.orangeDark : C.greenDark;
  const net = t.network ? netMap[String(t.network)] : undefined;
  return (
    <View style={st.hRow}>
      <Image source={t.status === "completed" ? IMG.check : t.status === "pending" ? IMG.clock : IMG.close} resizeMode="contain" style={st.hIcon} />
      <Text style={[st.hAmt, { color: out ? C.red : C.greenDark }]} numberOfLines={1} adjustsFontSizeToFit>{amountText}</Text>
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={[st.hTitle, rtl]}>{KIND_LABEL[kind]}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Text style={[st.hMeta, rtl, { color: statusColor }]}>{STATUS_LABEL[t.status as keyof typeof STATUS_LABEL]}</Text>
          <Text style={st.hMeta}>·</Text>
          <Text style={st.hMeta}>{stamp(t.createdAt)}</Text>
          {fee > 0 ? <Text style={[st.hMeta, rtl]}>· رسوم {fmt(fee, 4)}</Text> : null}
          {t.network ? <><Text style={st.hMeta}>·</Text>{net ? <NetLogo code={net.code} uri={net.logo} size={16} /> : null}<Text style={st.hMeta}>{t.network}</Text></> : null}
        </View>
      </View>
      <Image source={icon} resizeMode="contain" style={st.hIcon} />
    </View>
  );
}

type DlgOpts = { title: string; message?: string; rows?: { k: string; v: string; net?: Net | null }[]; warn?: string; confirmLabel?: string; cancelLabel?: string | null };

/* ====================================================================== */
export default function WalletScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const utils = trpc.useUtils();
  const { width, height } = useWindowDimensions();
  const wide = width >= 760;
  const short = height < 520;
  const st = useMemo(() => ({ ...makeStyles(wide, short), wide, short }), [wide, short]);
  useWebLock();

  const enabled = !!user;
  const balances = trpc.wallet.balances.useQuery(undefined, { enabled, refetchInterval: 20000, refetchOnWindowFocus: true });
  const history = trpc.wallet.history.useQuery(undefined, { enabled, refetchInterval: 20000, refetchOnWindowFocus: true });
  const config = trpc.wallet.config.useQuery(undefined, { enabled });
  const cfg = config.data;

  const coins = Number((balances.data ?? []).find((b: any) => b.currency === "COIN")?.amount ?? 0);
  const usdt = Number((balances.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const rate = cfg?.coinsPerUsdt ?? 100;
  const feePct = cfg?.coinToUsdtFeePercent ?? 5;
  const depNets: Net[] = (cfg?.depositNetworks as any) ?? [];
  const wdNets: Net[] = (cfg?.withdrawNetworks as any) ?? [];
  const netMap = useMemo(() => Object.fromEntries([...depNets, ...wdNets].map((n) => [n.code, n])), [depNets, wdNets]);

  const [modal, setModal] = useState<null | "withdraw" | "deposit" | "coin2usdt" | "usdt2coin">(null);
  const refresh = () => Promise.all([utils.wallet.balances.invalidate(), utils.wallet.history.invalidate(), utils.wallet.transactions.invalidate(), utils.farm.state.invalidate()]);

  /* ---------- نافذة التأكيد/الرسائل الداخلية ---------- */
  const [dlg, setDlg] = useState<(DlgOpts & { resolve: (v: boolean) => void }) | null>(null);
  const ask = (o: DlgOpts) => new Promise<boolean>((resolve) => setDlg({ ...o, resolve }));
  const say = (title: string, message?: string) => ask({ title, message, confirmLabel: "حسناً", cancelLabel: null });
  const closeDlg = (v: boolean) => { dlg?.resolve(v); setDlg(null); };

  // فتح نافذة الإيداع الجديدة مباشرةً عند القدوم من زر «+» بجانب USDT في الملف الشخصي (?deposit=1)
  const { deposit: depositParam } = useLocalSearchParams<{ deposit?: string }>();
  useEffect(() => {
    if (depositParam === "1") {
      setModal("deposit");
      router.setParams({ deposit: undefined } as never);
    }
  }, [depositParam]);

  // زر الرجوع في أندرويد: يغلق النافذة المفتوحة أولاً ثم يعود للمزرعة
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (dlg) { closeDlg(false); return true; }
      if (modal) { setModal(null); return true; }
      return false;
    });
    return () => sub.remove();
  }, [dlg, modal]);

  /* ---------- USDT -> عملات (بدون خصم) ---------- */
  const [u2cText, setU2cText] = useState("");
  const u2cKey = useRef(newKey());
  const u2c = trpc.wallet.convertUsdtToCoins.useMutation({
    onSuccess: async (r: any) => { await refresh(); u2cKey.current = newKey(); setU2cText(""); setModal(null); say("تم التحويل", `أُضيف ${fmt(Number(r.coins))} عملة إلى رصيدك.`); },
    onError: (e) => { say("تعذر التحويل", e.message); },
  });
  const u2cAmount = Number(u2cText.replace(",", ".")) || 0;
  const u2cValid = u2cAmount >= (cfg?.minConvertUsdt ?? 0.01) && u2cAmount <= usdt;
  const submitU2c = async () => {
    if (u2c.isPending) return;
    if (!u2cValid) return void say("تحقق من المبلغ", u2cAmount > usdt ? "رصيد USDT غير كافٍ." : "أدخل مبلغاً صحيحاً.");
    const ok = await ask({ title: "تأكيد التحويل", rows: [{ k: "ستحوّل", v: `${fmt(u2cAmount, 8)} USDT` }, { k: "سعر الصرف", v: `1 USDT = ${fmt(rate)} عملة` }, { k: "الخصم", v: "لا يوجد (0%)" }, { k: "ستحصل على", v: `${fmt(u2cAmount * rate)} عملة` }], confirmLabel: "تأكيد العملية", cancelLabel: "إلغاء العملية" });
    if (ok) u2c.mutate({ amount: String(u2cAmount), idempotencyKey: u2cKey.current });
  };

  /* ---------- عملات -> USDT (خصم 5%) ---------- */
  const [c2uText, setC2uText] = useState("");
  const c2uKey = useRef(newKey());
  const c2u = trpc.wallet.convertCoinsToUsdt.useMutation({
    onSuccess: async (r: any) => { await refresh(); c2uKey.current = newKey(); setC2uText(""); setModal(null); say("تم التحويل", `أُضيف ${fmt(Number(r.usdt), 4)} USDT إلى رصيدك.`); },
    onError: (e) => { say("تعذر التحويل", e.message); },
  });
  const c2uCoins = Number(c2uText.replace(",", ".")) || 0;
  const c2uGross = c2uCoins / rate;
  const c2uFee = c2uGross * (feePct / 100);
  const c2uNet = c2uGross - c2uFee;
  const submitC2u = async () => {
    if (cfg && !cfg.cashout.enabled) return void say("غير متاح حالياً", cfg.cashout.message);
    if (c2u.isPending) return;
    if (c2uCoins <= 0 || c2uCoins > coins) return void say("تحقق من المبلغ", c2uCoins > coins ? "رصيد العملات غير كافٍ." : "أدخل عدد العملات.");
    const ok = await ask({ title: "تأكيد التحويل", rows: [{ k: "عدد العملات", v: fmt(c2uCoins) }, { k: "قبل الخصم", v: `${fmt(c2uGross, 4)} USDT` }, { k: `خصم ${feePct}%`, v: `- ${fmt(c2uFee, 4)} USDT` }, { k: "الصافي", v: `${fmt(c2uNet, 4)} USDT` }], confirmLabel: "تأكيد العملية", cancelLabel: "إلغاء العملية" });
    if (ok) c2u.mutate({ amount: String(c2uCoins), idempotencyKey: c2uKey.current });
  };

  /* ---------- السحب ---------- */
  const [wNetCode, setWNetCode] = useState<string | undefined>(undefined);
  const wNet = wdNets.find((n) => n.code === wNetCode) ?? wdNets[0];
  const [wAmount, setWAmount] = useState("");
  const [wAddr, setWAddr] = useState("");
  const wd = trpc.wallet.createWithdrawal.useMutation({
    onSuccess: async () => { await refresh(); setWAmount(""); setWAddr(""); setModal(null); say("تم تسجيل طلب السحب", "خُصم المبلغ من رصيدك وحالته «قيد الانتظار». سيُرسَل إلى عنوانك بعد مراجعة الإدارة. إذا رُفض الطلب يُعاد المبلغ إلى رصيدك."); },
    onError: (e) => { say("تعذر السحب", e.message); },
  });
  const wNum = Number(wAmount.replace(",", ".")) || 0;
  const wMin = wNet?.minWithdraw ?? cfg?.minWithdrawUsdt ?? 5;
  const wAddrT = wAddr.trim();
  const wAddrOk = !wNet?.addressPattern || new RegExp(wNet.addressPattern).test(wAddrT);
  const submitWithdraw = async () => {
    if (!wNet || wd.isPending) return;
    if (cfg && !cfg.cashout.enabled) return void say("غير متاح حالياً", cfg.cashout.message);
    if (wNum < wMin) return void say("تحقق من المبلغ", `الحد الأدنى للسحب ${wMin} USDT.`);
    if (wNum > usdt) return void say("تحقق من المبلغ", "رصيد USDT غير كافٍ.");
    if (!wAddrT || !wAddrOk) return void say("عنوان غير متوافق", `العنوان لا يطابق صيغة شبكة ${wNet.name}. لن يُنفَّذ السحب على شبكة غير متوافقة مع عنوان المحفظة.`);
    const ok = await ask({
      title: "تأكيد طلب السحب",
      rows: [{ k: "المبلغ", v: `${fmt(wNum, 8)} USDT` }, { k: "الشبكة", v: `${wNet.name} (${wNet.chain})`, net: wNet }, { k: "العنوان", v: wAddrT }],
      warn: "تأكد من أن العنوان يستقبل على هذه الشبكة تحديداً: التحويل على شبكة خاطئة لا يمكن استرجاعه.",
      confirmLabel: "تأكيد العملية", cancelLabel: "إلغاء العملية",
    });
    if (ok) wd.mutate({ currency: "USDT", amount: wNum, network: wNet.code, address: wAddrT });
  };

  /* ---------- الإيداع ---------- */
  const [netCode, setNetCode] = useState<string | undefined>(undefined);
  const net = depNets.find((n) => n.code === netCode) ?? depNets[0];
  const [depAmount, setDepAmount] = useState("");
  const [txid, setTxid] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    setQr(null);
    if (net?.address) QRCode.toDataURL(net.address, { margin: 1, width: 360, errorCorrectionLevel: "Q" }).then(setQr).catch(() => setQr(null));
  }, [net?.address, net?.code]);
  const dep = trpc.wallet.createDeposit.useMutation({
    onSuccess: async () => { await refresh(); setDepAmount(""); setTxid(""); say("تم تسجيل الطلب", "حالته «قيد الانتظار». لن يُضاف الرصيد إلا بعد أن تتحقق الإدارة من وصول التحويل فعلياً على الشبكة الصحيحة."); },
    onError: (e) => { say("تعذر تسجيل الإيداع", e.message); },
  });
  const depNum = Number(depAmount.replace(",", ".")) || 0;
  const depMin = net?.minDeposit ?? cfg?.minDepositUsdt ?? 1;
  const submitDeposit = async () => {
    if (!net || dep.isPending) return;
    if (depNum < depMin) return void say("تحقق من المبلغ", `الحد الأدنى للإيداع ${depMin} USDT.`);
    const ok = await ask({
      title: "تأكيد طلب الإيداع",
      rows: [{ k: "المبلغ", v: `${fmt(depNum, 8)} USDT` }, { k: "الشبكة", v: `${net.name} (${net.chain})`, net }, { k: "TXID", v: txid.trim() || "بدون TXID" }],
      warn: `يجب أن تكون قد أرسلت المبلغ فعلاً إلى العنوان المعروض عبر شبكة ${net.name}. لا يُضاف الرصيد قبل تحقق الإدارة.`,
      confirmLabel: "تأكيد العملية", cancelLabel: "إلغاء العملية",
    });
    if (ok) dep.mutate({ currency: "USDT", amount: depNum, network: net.code, txid: txid.trim() || undefined });
  };
  const copy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) { navigator.clipboard.writeText(text); say("تم النسخ", "تم نسخ العنوان."); }
    else say("العنوان", text);
  };

  const items: any[] = history.data ?? [];
  const myDeposits = useMemo(() => items.filter((i) => i.kind === "deposit"), [items]);
  const close = () => router.replace("/(tabs)");
  const openDeposit = () => setModal("deposit");

  const titleBlock = (
    <>
      <Image source={IMG.leavesL} resizeMode="contain" style={st.leafL} />
      <Image source={IMG.leavesR} resizeMode="contain" style={st.leafR} />
      <View style={st.titlePlank}>
        <Text style={[st.title, rtl, { textAlign: "center" }]}>المحفظة</Text>
        <Image source={IMG.titleWallet} resizeMode="contain" style={st.titleIcon} />
      </View>
    </>
  );
  const pills = (
    <View style={st.pills}>
      <Pill icon={IMG.coinS} value={fmt(coins, 0)} onPlus={() => setModal("usdt2coin")} label="عملات المزرعة" />
      <Pill icon={IMG.usdtS} value={fmt(usdt)} onPlus={openDeposit} label="رصيد USDT" />
    </View>
  );
  const closeBtn = (
    <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="إغلاق المحفظة والعودة إلى المزرعة" hitSlop={8} style={({ pressed }) => [st.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
      <Image source={IMG.close} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
    </Pressable>
  );

  return (
    <SCtx.Provider value={st}>
      <View style={[st.root, webRoot, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        {/* خلفية ثابتة */}
        <Image source={BG} resizeMode="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />

        {/* ===== الشريط العلوي الثابت (الأرصدة + العنوان + الإغلاق) ===== */}
        {wide ? (
          <View style={st.topbar}>
            {pills}
            <View style={st.titleLayer} pointerEvents="none"><View style={{ alignItems: "center", justifyContent: "center" }}>{titleBlock}</View></View>
            {closeBtn}
          </View>
        ) : (
          <View style={st.topbar2}>
            <View style={st.topRow}>{pills}{closeBtn}</View>
            <View style={st.titleRow}>{titleBlock}</View>
          </View>
        )}

        {/* ===== المنطقة الوحيدة القابلة للتمرير ===== */}
        <ScrollView
          style={[st.scroll, webScroll]}
          contentContainerStyle={[st.content, { paddingHorizontal: 10, paddingBottom: Math.max(insets.bottom, 8) + 14 }]}
          showsVerticalScrollIndicator
          bounces={false}
          overScrollMode="never"
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          <View style={st.inner}>
            <WoodFrame>
              <View style={st.balRow}>
                <BalanceCard icon={IMG.coin} label="عملات المزرعة" value={fmt(coins, 2)} />
                <BalanceCard icon={IMG.usdt} label="رصيد USDT" value={fmt(usdt, 4)} />
              </View>

              <View style={st.actions}>
                <View style={st.actionGroup}>
                  <BigButton icon={IMG.withdraw} label="السحب" color={C.green} dark={C.greenDark} onPress={() => setModal("withdraw")} />
                  <BigButton icon={IMG.deposit} label="إيداع" color={C.orange} dark={C.orangeDark} onPress={openDeposit} />
                </View>
                <View style={st.convRowWrap}>
                  <ConvertCard title="تحويل عملات المزرعة إلى USDT" from={IMG.coinS} to={IMG.usdtS} badge onPress={() => setModal("coin2usdt")} />
                  <ConvertCard title="تحويل USDT إلى عملات المزرعة" from={IMG.usdtS} to={IMG.coinS} onPress={() => setModal("usdt2coin")} />
                </View>
              </View>

              <View style={st.histHead}>
                <Image source={IMG.notepad} resizeMode="contain" style={{ width: 34, height: 34 }} />
                <Text style={[st.histTitle, rtl, { textAlign: "center" }]}>سجل العمليات</Text>
              </View>
              <View style={st.histWrap}>
                <View style={st.histBody}>
                  {history.isLoading ? <ActivityIndicator color={C.woodDark} style={{ marginVertical: 24 }} /> : items.length === 0 ? <Text style={[st.empty, rtl, { textAlign: "center" }]}>لا توجد عمليات بعد.</Text> : items.map((t) => <HistoryRow key={t.id} t={t} netMap={netMap} />)}
                </View>
                {wide ? <Image source={IMG.barrel} resizeMode="contain" style={st.barrel} /> : null}
              </View>
            </WoodFrame>
          </View>
        </ScrollView>

        {/* ===== نافذة السحب ===== */}
        {modal === "withdraw" ? (
          <Sheet title="السحب" onClose={() => setModal(null)}
            footer={<>
              <Btn3D flex label="إلغاء العملية" color={C.red} dark={C.redDark} onPress={() => setModal(null)} />
              <Btn3D flex label={wd.isPending ? "جارٍ الإرسال..." : "تأكيد العملية"} color={C.green} dark={C.greenDark} disabled={wd.isPending || !wNet} onPress={submitWithdraw} />
            </>}>
            <Text style={[st.hint, rtl]}>رصيدك: {fmt(usdt, 4)} USDT</Text>
            {wdNets.length === 0 ? <Text style={[st.warn, rtl]}>{config.isLoading ? "جارٍ التحميل..." : "لا توجد شبكات سحب مدعومة حالياً."}</Text> : (
              <>
                <Text style={[st.fieldLabel, rtl]}>اختر الشبكة</Text>
                <NetPicker nets={wdNets} selected={wNet?.code} onSelect={setWNetCode} mode="withdraw" />
                {wNet ? <SelectedNet net={wNet} /> : null}
                <Field label="المبلغ (USDT)" value={wAmount} onChangeText={setWAmount} keyboardType="decimal-pad" placeholder="0.00"
                  right={<Pressable onPress={() => setWAmount(String(Math.floor(usdt * 1e8) / 1e8))} style={st.chipAll} accessibilityRole="button" accessibilityLabel="سحب الرصيد كاملاً"><Text style={st.btn3Text}>الكل</Text></Pressable>} />
                <Field label={`عنوان محفظتك على شبكة ${wNet?.name ?? ""}`} value={wAddr} onChangeText={setWAddr} autoCapitalize="none" autoCorrect={false} placeholder="الصق عنوان المحفظة" />
                {wAddrT && !wAddrOk ? <Text style={[st.warn, rtl]}>هذا العنوان لا يطابق صيغة شبكة {wNet?.name}. اختر الشبكة الصحيحة أو صحّح العنوان — لن يُقبل السحب.</Text> : null}
                {wAddrT && wAddrOk && wNet?.sameAddressFormatAs ? <Text style={[st.amber, rtl]}>عناوين {wNet.name} و{wNet.sameAddressFormatAs} متشابهة الصيغة؛ تأكد أن محفظتك تستقبل على {wNet.name} تحديداً.</Text> : null}
                <Text style={[st.hint, rtl]}>الحد الأدنى للسحب {wMin} USDT. يُخصم المبلغ فور إرسال الطلب ويبقى «قيد الانتظار» حتى تراجعه الإدارة وتُرسل المبلغ؛ وإذا رُفض يُعاد إلى رصيدك. رسوم الشبكة المعروضة تقديرية.</Text>
              </>
            )}
          </Sheet>
        ) : null}

        {/* ===== نافذة الإيداع ===== */}
        {modal === "deposit" ? (
          <Sheet title="الإيداع" onClose={() => setModal(null)}
            footer={<>
              <Btn3D flex label="إلغاء العملية" color={C.red} dark={C.redDark} onPress={() => setModal(null)} />
              <Btn3D flex label={dep.isPending ? "جارٍ الإرسال..." : "أرسلت التحويل"} color={C.orange} dark={C.orangeDark} disabled={dep.isPending || !net} onPress={submitDeposit} />
            </>}>
            {depNets.length === 0 ? <Text style={[st.warn, rtl]}>{config.isLoading ? "جارٍ التحميل..." : "لا توجد شبكات إيداع مدعومة حالياً."}</Text> : (
              <>
                <Text style={[st.fieldLabel, rtl]}>اختر الشبكة</Text>
                <NetPicker nets={depNets} selected={net?.code} onSelect={setNetCode} mode="deposit" />
                {net ? (
                  <>
                    <SelectedNet net={net} />
                    <View style={st.addrBox}>
                      {qr ? <Image source={{ uri: qr }} style={{ width: 160, height: 160, alignSelf: "center", borderRadius: 8 }} /> : <ActivityIndicator color={C.woodDark} style={{ height: 160 }} />}
                      <Text selectable style={st.addr}>{net.address}</Text>
                      <Btn3D label="نسخ العنوان" color={C.wood} dark={C.woodDark} onPress={() => copy(net.address!)} />
                      <Text style={[st.warn, rtl]}>أرسل USDT فقط عبر شبكة {net.name} ({net.chain}). التحويل عبر شبكة أخرى قد يضيع نهائياً.</Text>
                    </View>
                  </>
                ) : null}
                <Field label="المبلغ المرسَل (USDT)" value={depAmount} onChangeText={setDepAmount} keyboardType="decimal-pad" placeholder="0.00" />
                <Field label="رقم المعاملة TXID (يسرّع المراجعة)" value={txid} onChangeText={setTxid} autoCapitalize="none" autoCorrect={false} placeholder="الصق رقم المعاملة" />
                {net?.txidHint ? <Text style={[st.hint, rtl]}>صيغة TXID على {net.name}: {net.txidHint}</Text> : null}
                <Text style={[st.hint, rtl]}>الحد الأدنى للإيداع {depMin} USDT. بعد الإرسال تُسجَّل العملية «قيد الانتظار»، ويُضاف الرصيد (1 USDT = {rate} عملة) فقط بعد أن تتحقق الإدارة من وصول التحويل على الشبكة الصحيحة. رسوم الشبكة المعروضة تقديرية.</Text>
                {myDeposits.length > 0 ? (
                  <View style={{ gap: 4 }}>
                    <Text style={[st.fieldLabel, rtl]}>طلبات الإيداع</Text>
                    {myDeposits.slice(0, 8).map((d) => (
                      <View key={d.id} style={st.depRow}>
                        <Text style={[st.depStatus, d.status === "completed" && { color: C.greenDark }, d.status === "rejected" && { color: C.red }]}>{STATUS_LABEL[d.status as keyof typeof STATUS_LABEL]}</Text>
                        <Text style={st.depTxt}>{fmt(Number(d.amount), 4)} USDT · {d.network ?? ""}{d.txid ? ` · ${String(d.txid).slice(0, 8)}…` : ""}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </Sheet>
        ) : null}

        {/* ===== USDT -> عملات ===== */}
        {modal === "usdt2coin" ? (
          <Sheet title="تحويل USDT إلى عملات المزرعة" onClose={() => setModal(null)}
            footer={<>
              <Btn3D flex label="إلغاء العملية" color={C.red} dark={C.redDark} onPress={() => setModal(null)} />
              <Btn3D flex label={u2c.isPending ? "جارٍ التحويل..." : "تأكيد العملية"} color={C.green} dark={C.greenDark} disabled={u2c.isPending || !u2cValid} onPress={submitU2c} />
            </>}>
            <Text style={[st.hint, rtl]}>رصيدك: {fmt(usdt, 4)} USDT</Text>
            <Field label="مبلغ USDT" value={u2cText} onChangeText={setU2cText} keyboardType="decimal-pad" placeholder="0.00"
              right={<Pressable onPress={() => setU2cText(String(Math.floor(usdt * 1e8) / 1e8))} style={st.chipAll} accessibilityRole="button" accessibilityLabel="تحويل الرصيد كاملاً"><Text style={st.btn3Text}>الكل</Text></Pressable>} />
            <View style={st.summary}>
              <Row k="سعر الصرف" v={`1 USDT = ${fmt(rate)} عملة`} />
              <Row k="الخصم" v="لا يوجد (0%)" />
              <Row k="ستحصل على" v={`${fmt(u2cAmount * rate)} عملة`} strong />
            </View>
          </Sheet>
        ) : null}

        {/* ===== عملات -> USDT ===== */}
        {modal === "coin2usdt" ? (
          <Sheet title="تحويل عملات المزرعة إلى USDT" onClose={() => setModal(null)}
            footer={<>
              <Btn3D flex label="إلغاء العملية" color={C.red} dark={C.redDark} onPress={() => setModal(null)} />
              <Btn3D flex label={c2u.isPending ? "جارٍ التحويل..." : "تأكيد العملية"} color={C.green} dark={C.greenDark} disabled={c2u.isPending || (!!cfg && !cfg.cashout.enabled)} onPress={submitC2u} />
            </>}>
            {cfg && !cfg.cashout.enabled ? <Text style={[st.warn, rtl]}>{cfg.cashout.message}</Text> : null}
            <Text style={[st.hint, rtl]}>رصيدك: {fmt(coins)} عملة</Text>
            <Field label="عدد عملات المزرعة" value={c2uText} onChangeText={setC2uText} keyboardType="decimal-pad" placeholder="1000"
              right={<Pressable onPress={() => setC2uText(String(Math.floor(coins * 1e8) / 1e8))} style={st.chipAll} accessibilityRole="button" accessibilityLabel="تحويل كل العملات"><Text style={st.btn3Text}>الكل</Text></Pressable>} />
            <View style={st.summary}>
              <Row k="سعر الصرف" v={`${fmt(rate)} عملة = 1 USDT`} />
              <Row k="المبلغ قبل الخصم" v={`${fmt(c2uGross, 4)} USDT`} />
              <Row k={`خصم ${feePct}%`} v={`- ${fmt(c2uFee, 4)} USDT`} />
              <Row k="الصافي بعد الخصم" v={`${fmt(c2uNet, 4)} USDT`} strong />
            </View>
          </Sheet>
        ) : null}

        {/* ===== نافذة التأكيد / الرسائل (فوق كل شيء) ===== */}
        {dlg ? (
          <View style={[st.overlay, { zIndex: 200 }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => closeDlg(false)} />
            <View style={[st.sheetWrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
              <View style={[st.sheet, { width: Math.min(width - 24, 460), maxHeight: height - insets.top - insets.bottom - 16 }]}>
                <View style={st.sheetHead}><Text style={[st.sheetTitle, rtl, { textAlign: "center" }]}>{dlg.title}</Text></View>
                <ScrollView style={[{ flexGrow: 0, flexShrink: 1 }, webScroll]} contentContainerStyle={st.sheetBody} bounces={false}>
                  {dlg.message ? <Text style={[st.hint, rtl, { fontSize: 15 }]}>{dlg.message}</Text> : null}
                  {dlg.rows ? <View style={st.summary}>{dlg.rows.map((r) => <Row key={r.k} k={r.k} v={r.v} net={r.net} />)}</View> : null}
                  {dlg.warn ? <Text style={[st.warn, rtl]}>{dlg.warn}</Text> : null}
                </ScrollView>
                <View style={st.sheetFoot}>
                  {dlg.cancelLabel !== null ? <Btn3D flex label={dlg.cancelLabel ?? "إلغاء العملية"} color={C.red} dark={C.redDark} onPress={() => closeDlg(false)} /> : null}
                  <Btn3D flex label={dlg.confirmLabel ?? "تأكيد العملية"} color={C.green} dark={C.greenDark} onPress={() => closeDlg(true)} />
                </View>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </SCtx.Provider>
  );
}
