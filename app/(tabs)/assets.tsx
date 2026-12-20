/**
 * المحفظة (إعادة تصميم كاملة — المرجع: assets/wallet/reference_design.png).
 *
 * - الصور مقصوصة كعناصر مستقلة في assets/wallet (icons / buttons / decor)؛ لا تُستخدم صورة التصميم كخلفية.
 * - شاشة كاملة بلا شريط تنقل سفلي (مخفي في (tabs)/_layout) مع زر إغلاق يعيد إلى المزرعة.
 * - الأرصدة والسجل من الخادم فقط (wallet.balances / wallet.history) وتتحدث بعد كل عملية.
 * - لا يعدّل العميل أي رصيد: كل عملية طلب إلى الخادم الذي يخصم ويضيف داخل معاملة قاعدة بيانات.
 * - ما لا يعمل فعلياً (التحويل إلى USDT والسحب) يُعرض برسالة واضحة بدل تنفيذ وهمي.
 * - الجزء العلوي (الأرصدة والأزرار) ثابت، وسجل العمليات وحده قابل للتمرير.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "qrcode";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { confirmAsync, notify } from "@/lib/_core/native-alert";

const BG = require("../../assets/farm/world_land.jpg");
const IMG = {
  pill: require("../../assets/farm/ui/pill_slice.png"),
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
  withdraw: require("../../assets/wallet/buttons/withdraw_icon.png"),
  deposit: require("../../assets/wallet/buttons/deposit_icon.png"),
  titleWallet: require("../../assets/wallet/decor/title_wallet.png"),
};

const C = { wood: "#B8742E", woodDark: "#7A4416", woodLight: "#E9A546", cream: "#FFF3D2", creamDark: "#F2D9A0", ink: "#4A2E0B", green: "#3FAE2F", greenDark: "#277A1D", orange: "#F59B1E", orangeDark: "#C46A08", red: "#D9392B" };
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });
const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 40).padEnd(20, "x");
const rtl: any = { writingDirection: "rtl" };
const webRoot: any = Platform.OS === "web" ? { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, height: "100dvh", zIndex: 50 } : null;

/** ويب: يمنع تمرير الصفحة نفسها ما دامت المحفظة مفتوحة؛ يُزال عند المغادرة. */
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
const KIND_LABEL: Record<Kind, string> = { deposit: "إيداع USDT", withdrawal: "سحب USDT", coin_to_usdt: "تحويل عملات إلى USDT", usdt_to_coin: "تحويل USDT إلى عملات" };
const STATUS_LABEL = { pending: "قيد الانتظار", completed: "مؤكد", rejected: "مرفوض" } as const;

function Pill({ icon, value }: { icon: any; value: string }) {
  return (
    <View style={s.pill}>
      <Image source={IMG.pill} resizeMode="stretch" style={StyleSheet.absoluteFill} />
      <Image source={icon} resizeMode="contain" style={s.pillIcon} />
      <Text style={s.pillText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function BalanceCard({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={s.balCard} accessibilityLabel={`${label} ${value}`}>
      <Image source={icon} resizeMode="contain" style={s.balIcon} />
      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={[s.balLabel, rtl]}>{label}</Text>
        <Text style={s.balValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    </View>
  );
}

function BigButton({ icon, label, color, dark, onPress }: { icon: any; label: string; color: string; dark: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.bigBtn, { backgroundColor: color, borderColor: dark }, pressed && { transform: [{ scale: 0.97 }] }]}>
      <Image source={icon} resizeMode="contain" style={s.bigBtnIcon} />
      <Text style={[s.bigBtnText, rtl]}>{label}</Text>
    </Pressable>
  );
}

function ConvertCard({ title, from, to, badge, onPress }: { title: string; from: any; to: any; badge?: boolean; onPress: () => void }) {
  return (
    <View style={s.convCard}>
      {badge ? <Image source={IMG.badge} resizeMode="contain" style={s.badge} /> : null}
      <Text style={[s.convTitle, rtl]} numberOfLines={2}>{title}</Text>
      <View style={s.convRow}>
        <Image source={from} resizeMode="contain" style={s.convIcon} />
        <Image source={IMG.arrow} resizeMode="contain" style={s.convArrow} />
        <Image source={to} resizeMode="contain" style={s.convIcon} />
      </View>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [s.greenBtn, pressed && { opacity: 0.85 }]}>
        <Text style={[s.greenBtnText, rtl]}>تحويل</Text>
      </Pressable>
    </View>
  );
}

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.sheetHead}>
            <Text style={[s.sheetTitle, rtl]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="إغلاق" style={s.sheetClose}><Text style={s.sheetCloseText}>✕</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 10 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <View style={s.sumRow}><Text style={[s.sumV, strong && { color: C.greenDark, fontSize: 17 }]}>{v}</Text><Text style={[s.sumK, rtl]}>{k}</Text></View>
);
const Field = ({ label, ...p }: any) => (
  <View><Text style={[s.fieldLabel, rtl]}>{label}</Text><TextInput {...p} placeholderTextColor="#A98B5A" style={s.input} /></View>
);

export default function WalletScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const utils = trpc.useUtils();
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

  const [modal, setModal] = useState<null | "withdraw" | "deposit" | "coin2usdt" | "usdt2coin">(null);
  const refresh = () => Promise.all([utils.wallet.balances.invalidate(), utils.wallet.history.invalidate(), utils.wallet.transactions.invalidate(), utils.farm.state.invalidate()]);

  /* ---------- USDT -> عملات (فعّال، بدون خصم) ---------- */
  const [u2cText, setU2cText] = useState("");
  const u2cKey = useRef(newKey()); // مفتاح منع التكرار: يتغير فقط بعد نجاح العملية، فإعادة الضغط/إعادة الإرسال لا تنفذ مرتين
  const u2c = trpc.wallet.convertUsdtToCoins.useMutation({
    onSuccess: async (r: any) => { await refresh(); u2cKey.current = newKey(); setU2cText(""); setModal(null); notify("تم التحويل", `أُضيف ${fmt(Number(r.coins))} عملة إلى رصيدك.`); },
    onError: (e) => notify("تعذر التحويل", e.message),
  });
  const u2cAmount = Number(u2cText.replace(",", ".")) || 0;
  const u2cValid = u2cAmount >= (cfg?.minConvertUsdt ?? 0.01) && u2cAmount <= usdt;
  const submitU2c = async () => {
    if (u2c.isPending) return;
    if (!u2cValid) return notify("تحقق من المبلغ", u2cAmount > usdt ? "رصيد USDT غير كافٍ." : "أدخل مبلغاً صحيحاً.");
    const ok = await confirmAsync("تأكيد التحويل", `ستحوّل ${fmt(u2cAmount, 8)} USDT إلى ${fmt(u2cAmount * rate)} عملة مزرعة.\nلا توجد أي رسوم على هذه العملية.`);
    if (ok) u2c.mutate({ amount: String(u2cAmount), idempotencyKey: u2cKey.current });
  };

  /* ---------- عملات -> USDT (خصم 5%) ---------- */
  const [c2uText, setC2uText] = useState("");
  const c2uKey = useRef(newKey());
  const c2u = trpc.wallet.convertCoinsToUsdt.useMutation({
    onSuccess: async (r: any) => { await refresh(); c2uKey.current = newKey(); setC2uText(""); setModal(null); notify("تم التحويل", `أُضيف ${fmt(Number(r.usdt), 4)} USDT إلى رصيدك.`); },
    onError: (e) => notify("تعذر التحويل", e.message),
  });
  const c2uCoins = Number(c2uText.replace(",", ".")) || 0;
  const c2uGross = c2uCoins / rate;
  const c2uFee = c2uGross * (feePct / 100);
  const c2uNet = c2uGross - c2uFee;
  const submitC2u = async () => {
    if (cfg && !cfg.cashout.enabled) return notify("غير متاح حالياً", cfg.cashout.message);
    if (c2u.isPending) return;
    if (c2uCoins <= 0 || c2uCoins > coins) return notify("تحقق من المبلغ", c2uCoins > coins ? "رصيد العملات غير كافٍ." : "أدخل عدد العملات.");
    const ok = await confirmAsync("تأكيد التحويل", `تحويل ${fmt(c2uCoins)} عملة\nقبل الخصم: ${fmt(c2uGross, 4)} USDT\nالخصم ${feePct}%: ${fmt(c2uFee, 4)} USDT\nالصافي: ${fmt(c2uNet, 4)} USDT`);
    if (ok) c2u.mutate({ amount: String(c2uCoins), idempotencyKey: c2uKey.current });
  };

  /* ---------- السحب (يُحجز الرصيد فوراً؛ الإدارة تنفّذ الإرسال وتعتمد الطلب) ---------- */
  const wNets: any[] = cfg?.withdrawNetworks ?? [];
  const [wNetCode, setWNetCode] = useState<string | null>(null);
  const wNet = wNets.find((n) => n.code === wNetCode) ?? wNets[0];
  const [wAmount, setWAmount] = useState("");
  const [wAddr, setWAddr] = useState("");
  const wd = trpc.wallet.createWithdrawal.useMutation({
    onSuccess: async () => { await refresh(); setWAmount(""); setWAddr(""); setModal(null); notify("تم تسجيل طلب السحب", "خُصم المبلغ من رصيدك وحالته «قيد الانتظار». سيُرسَل إلى عنوانك بعد مراجعة الإدارة. إذا رُفض الطلب يُعاد المبلغ إلى رصيدك."); },
    onError: (e) => notify("تعذر السحب", e.message),
  });
  const wNum = Number(wAmount.replace(",", ".")) || 0;
  const wMin = cfg?.minWithdrawUsdt ?? 5;
  const submitWithdraw = async () => {
    if (!wNet || wd.isPending) return;
    if (cfg && !cfg.cashout.enabled) return notify("غير متاح حالياً", cfg.cashout.message);
    if (wNum < wMin) return notify("تحقق من المبلغ", `الحد الأدنى للسحب ${wMin} USDT.`);
    if (wNum > usdt) return notify("تحقق من المبلغ", "رصيد USDT غير كافٍ.");
    if (wAddr.trim().length < 20) return notify("تحقق من العنوان", "أدخل عنوان المحفظة كاملاً.");
    const ok = await confirmAsync("تأكيد طلب السحب", `المبلغ: ${fmt(wNum, 8)} USDT\nالشبكة: ${wNet.name}\nالعنوان: ${wAddr.trim()}\n\nتأكد من صحة العنوان والشبكة: التحويل الخاطئ لا يمكن استرجاعه.`);
    if (ok) wd.mutate({ currency: "USDT", amount: wNum, network: wNet.code, address: wAddr.trim() });
  };

  /* ---------- الإيداع (يُسجَّل قيد الانتظار؛ الرصيد يُضاف بعد تحقق الإدارة) ---------- */
  const nets: any[] = cfg?.depositNetworks ?? [];
  const [netCode, setNetCode] = useState<string | null>(null);
  const net = nets.find((n) => n.code === netCode) ?? nets[0];
  const [depAmount, setDepAmount] = useState("");
  const [txid, setTxid] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    setQr(null);
    if (net?.address) QRCode.toDataURL(net.address, { margin: 1, width: 360, errorCorrectionLevel: "Q" }).then(setQr).catch(() => setQr(null));
  }, [net?.address]);
  const dep = trpc.wallet.createDeposit.useMutation({
    onSuccess: async () => { await refresh(); setDepAmount(""); setTxid(""); notify("تم تسجيل الطلب", "حالته «قيد الانتظار». لن يُضاف الرصيد إلا بعد أن تتحقق الإدارة من وصول التحويل فعلياً."); },
    onError: (e) => notify("تعذر تسجيل الإيداع", e.message),
  });
  const depNum = Number(depAmount.replace(",", ".")) || 0;
  const submitDeposit = async () => {
    if (!net || dep.isPending) return;
    if (depNum < (cfg?.minDepositUsdt ?? 1)) return notify("تحقق من المبلغ", `الحد الأدنى للإيداع ${cfg?.minDepositUsdt ?? 1} USDT.`);
    const ok = await confirmAsync("تأكيد طلب الإيداع", `المبلغ: ${fmt(depNum, 8)} USDT\nالشبكة: ${net.name}\n${txid.trim() ? `TXID: ${txid.trim()}` : "بدون TXID"}\n\nيجب أن تكون قد أرسلت المبلغ فعلاً إلى عنوان الإيداع.`);
    if (ok) dep.mutate({ currency: "USDT", amount: depNum, network: net.code, txid: txid.trim() || undefined });
  };
  const copy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) { navigator.clipboard.writeText(text); notify("تم النسخ", "تم نسخ العنوان."); }
    else notify("العنوان", text);
  };

  const items: any[] = history.data ?? [];
  const myDeposits = useMemo(() => items.filter((i) => i.kind === "deposit"), [items]);

  return (
    <View style={[s.root, webRoot, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 6), paddingLeft: insets.left, paddingRight: insets.right }]}>
      <Image source={BG} resizeMode="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,244,214,0.14)" }]} />

      <View style={s.column}>
        {/* ===== الجزء الثابت: الشريط العلوي + العنوان + الأرصدة + الأزرار ===== */}
        <View style={s.hud}>
          <Pressable onPress={() => router.replace("/(tabs)")} accessibilityRole="button" accessibilityLabel="إغلاق المحفظة والعودة إلى المزرعة" hitSlop={8} style={({ pressed }) => [s.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
            <Image source={IMG.close} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pill icon={IMG.usdtS} value={fmt(usdt)} />
          <Pill icon={IMG.coinS} value={fmt(coins, 0)} />
        </View>

        <View style={s.titleWrap}>
          <View style={s.titlePlank}><Text style={[s.title, rtl]}>المحفظة</Text></View>
          <Image source={IMG.titleWallet} resizeMode="contain" style={s.titleIcon} />
        </View>

        <View style={s.panel}>
          <View style={s.balRow}>
            <BalanceCard icon={IMG.usdt} label="رصيد USDT" value={fmt(usdt, 4)} />
            <BalanceCard icon={IMG.coin} label="عملات المزرعة" value={fmt(coins, 2)} />
          </View>
          <View style={s.line}>
            <BigButton icon={IMG.deposit} label="إيداع" color={C.orange} dark={C.orangeDark} onPress={() => setModal("deposit")} />
            <BigButton icon={IMG.withdraw} label="السحب" color={C.green} dark={C.greenDark} onPress={() => setModal("withdraw")} />
          </View>
          <View style={s.line}>
            <ConvertCard title="تحويل USDT إلى عملات المزرعة" from={IMG.usdtS} to={IMG.coinS} onPress={() => setModal("usdt2coin")} />
            <ConvertCard title="تحويل عملات المزرعة إلى USDT" from={IMG.coinS} to={IMG.usdtS} badge onPress={() => setModal("coin2usdt")} />
          </View>
        </View>

        {/* ===== سجل العمليات (القسم الوحيد القابل للتمرير) ===== */}
        <View style={s.historyWrap}>
          <View style={s.historyHead}>
            <Image source={IMG.notepad} resizeMode="contain" style={{ width: 28, height: 28 }} />
            <Text style={[s.historyTitle, rtl]}>سجل العمليات</Text>
          </View>
          <View style={s.historyBody}>
            {history.isLoading ? <ActivityIndicator color={C.woodDark} style={{ marginTop: 20 }} /> : (
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator nestedScrollEnabled>
                {items.length === 0 ? <Text style={[s.empty, rtl]}>لا توجد عمليات بعد.</Text> : items.map((t) => <HistoryRow key={t.id} t={t} />)}
              </ScrollView>
            )}
          </View>
        </View>
      </View>

      {/* ===== نافذة السحب ===== */}
      <Sheet visible={modal === "withdraw"} title="السحب" onClose={() => setModal(null)}>
        <Text style={[s.hint, rtl]}>رصيدك: {fmt(usdt, 4)} USDT · الحد الأدنى للسحب {wMin} USDT</Text>
        <Text style={[s.fieldLabel, rtl]}>اختر الشبكة</Text>
        <View style={s.chips}>{wNets.map((n) => (
          <Pressable key={n.code} onPress={() => setWNetCode(n.code)} style={[s.chip, wNet?.code === n.code && s.chipOn]}><Text style={[s.chipText, wNet?.code === n.code && { color: "#fff" }]}>{n.name}</Text></Pressable>
        ))}</View>
        <Field label="المبلغ (USDT)" value={wAmount} onChangeText={setWAmount} keyboardType="decimal-pad" placeholder="0.00" />
        <Field label="عنوان محفظتك" value={wAddr} onChangeText={setWAddr} autoCapitalize="none" autoCorrect={false} placeholder="الصق عنوان المحفظة" />
        <Text style={[s.hint, rtl]}>يُخصم المبلغ من رصيدك فور إرسال الطلب ويبقى «قيد الانتظار» حتى تراجعه الإدارة وتُرسل المبلغ. إذا رُفض يُعاد إلى رصيدك. تأكد من أن العنوان يطابق الشبكة المختارة.</Text>
        <Pressable onPress={submitWithdraw} disabled={wd.isPending} style={({ pressed }) => [s.submit, { backgroundColor: C.green, borderColor: C.greenDark }, wd.isPending && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}>
          <Text style={s.submitText}>{wd.isPending ? "جارٍ الإرسال..." : "إرسال طلب السحب"}</Text>
        </Pressable>
      </Sheet>

      {/* ===== نافذة الإيداع ===== */}
      <Sheet visible={modal === "deposit"} title="الإيداع" onClose={() => setModal(null)}>
        {nets.length === 0 ? <Text style={[s.empty, rtl]}>{config.isLoading ? "جارٍ التحميل..." : "لا توجد شبكات إيداع مفعّلة."}</Text> : (
          <>
            <Text style={[s.fieldLabel, rtl]}>اختر الشبكة</Text>
            <View style={s.chips}>{nets.map((n) => (
              <Pressable key={n.code} onPress={() => setNetCode(n.code)} style={[s.chip, net?.code === n.code && s.chipOn]}><Text style={[s.chipText, net?.code === n.code && { color: "#fff" }]}>{n.name}</Text></Pressable>
            ))}</View>
            {net ? (
              <View style={s.addrBox}>
                {qr ? <Image source={{ uri: qr }} style={{ width: 150, height: 150, alignSelf: "center", borderRadius: 8 }} /> : null}
                <Text selectable style={s.addr}>{net.address}</Text>
                <Pressable onPress={() => copy(net.address)} style={s.copyBtn}><Text style={s.copyText}>نسخ العنوان</Text></Pressable>
                <Text style={[s.hint, rtl]}>أرسل USDT فقط عبر شبكة {net.name} ({net.chain}). التحويل عبر شبكة أخرى قد يضيع نهائياً.</Text>
              </View>
            ) : null}
            <Field label="المبلغ المرسَل (USDT)" value={depAmount} onChangeText={setDepAmount} keyboardType="decimal-pad" placeholder="0.00" />
            <Field label="رقم المعاملة TXID (يسرّع المراجعة)" value={txid} onChangeText={setTxid} autoCapitalize="none" autoCorrect={false} placeholder="الصق رقم المعاملة" />
            <Text style={[s.hint, rtl]}>بعد الإرسال تُسجَّل العملية «قيد الانتظار». يُضاف الرصيد (1 USDT = {rate} عملة) فقط بعد أن تتحقق الإدارة من وصول التحويل فعلياً.</Text>
            <Pressable onPress={submitDeposit} disabled={dep.isPending} style={({ pressed }) => [s.submit, { backgroundColor: C.orange, borderColor: C.orangeDark }, pressed && { opacity: 0.85 }]}>
              <Text style={s.submitText}>{dep.isPending ? "جارٍ الإرسال..." : "أرسلت التحويل"}</Text>
            </Pressable>
            {myDeposits.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={[s.fieldLabel, rtl]}>طلبات الإيداع</Text>
                {myDeposits.slice(0, 8).map((d) => (
                  <View key={d.id} style={s.depRow}>
                    <Text style={[s.depStatus, d.status === "completed" && { color: C.greenDark }, d.status === "rejected" && { color: C.red }]}>{STATUS_LABEL[d.status as keyof typeof STATUS_LABEL]}</Text>
                    <Text style={s.depTxt}>{fmt(Number(d.amount), 4)} USDT · {d.network ?? ""}{d.txid ? ` · ${String(d.txid).slice(0, 8)}…` : ""}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </Sheet>

      {/* ===== نافذة USDT -> عملات ===== */}
      <Sheet visible={modal === "usdt2coin"} title="تحويل USDT إلى عملات المزرعة" onClose={() => setModal(null)}>
        <Text style={[s.hint, rtl]}>رصيدك: {fmt(usdt, 4)} USDT</Text>
        <Field label="مبلغ USDT" value={u2cText} onChangeText={setU2cText} keyboardType="decimal-pad" placeholder="0.00" />
        <View style={s.summary}>
          <Row k="سعر الصرف" v={`1 USDT = ${fmt(rate)} عملة`} />
          <Row k="الخصم" v="لا يوجد (0%)" />
          <Row k="ستحصل على" v={`${fmt(u2cAmount * rate)} عملة`} strong />
        </View>
        <Pressable onPress={submitU2c} disabled={u2c.isPending} style={({ pressed }) => [s.submit, { backgroundColor: C.green, borderColor: C.greenDark }, (!u2cValid || u2c.isPending) && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}>
          <Text style={s.submitText}>{u2c.isPending ? "جارٍ التحويل..." : "تحويل الآن"}</Text>
        </Pressable>
      </Sheet>

      {/* ===== نافذة عملات -> USDT ===== */}
      <Sheet visible={modal === "coin2usdt"} title="تحويل عملات المزرعة إلى USDT" onClose={() => setModal(null)}>
        {cfg && !cfg.cashout.enabled ? <View style={s.notice}><Text style={[s.noticeText, rtl]}>{cfg.cashout.message}</Text></View> : null}
        <Text style={[s.hint, rtl]}>رصيدك: {fmt(coins)} عملة</Text>
        <Field label="عدد عملات المزرعة" value={c2uText} onChangeText={setC2uText} keyboardType="decimal-pad" placeholder="1000" />
        <View style={s.summary}>
          <Row k="سعر الصرف" v={`${fmt(rate)} عملة = 1 USDT`} />
          <Row k="المبلغ قبل الخصم" v={`${fmt(c2uGross, 4)} USDT`} />
          <Row k={`خصم ${feePct}%`} v={`- ${fmt(c2uFee, 4)} USDT`} />
          <Row k="الصافي بعد الخصم" v={`${fmt(c2uNet, 4)} USDT`} strong />
        </View>
        <Pressable onPress={submitC2u} disabled={c2u.isPending} style={({ pressed }) => [s.submit, { backgroundColor: C.green, borderColor: C.greenDark }, ((cfg && !cfg.cashout.enabled) || c2u.isPending) && { opacity: 0.55 }, pressed && { opacity: 0.85 }]}>
          <Text style={s.submitText}>{c2u.isPending ? "جارٍ التحويل..." : "تحويل الآن"}</Text>
        </Pressable>
      </Sheet>
    </View>
  );
}

function HistoryRow({ t }: { t: any }) {
  const kind = t.kind as Kind;
  const icon = kind === "deposit" ? IMG.txDeposit : kind === "withdrawal" ? IMG.txWithdraw : IMG.txSwap;
  const out = kind === "withdrawal";
  let amountText = "";
  if (kind === "usdt_to_coin") amountText = `+ ${fmt(Number(t.net))} عملة`;
  else if (kind === "coin_to_usdt") amountText = `+ ${fmt(Number(t.net), 4)} USDT`;
  else amountText = `${out ? "-" : "+"} ${fmt(Number(t.amount), 4)} USDT`;
  const fee = Number(t.fee);
  const statusColor = t.status === "rejected" ? C.red : t.status === "pending" ? C.orangeDark : C.greenDark;
  return (
    <View style={s.hRow}>
      <Image source={t.status === "completed" ? IMG.check : t.status === "pending" ? IMG.clock : IMG.close} resizeMode="contain" style={{ width: 26, height: 26 }} />
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={[s.hTitle, rtl]}>{KIND_LABEL[kind]} · <Text style={{ color: statusColor }}>{STATUS_LABEL[t.status as keyof typeof STATUS_LABEL]}</Text></Text>
        <Text style={s.hMeta}>{stamp(t.createdAt)}{fee > 0 ? `  ·  رسوم ${fmt(fee, 4)}` : ""}{t.network ? `  ·  ${t.network}` : ""}</Text>
      </View>
      <Text style={[s.hAmt, { color: out ? C.red : C.greenDark }]}>{amountText}</Text>
      <Image source={icon} resizeMode="contain" style={{ width: 26, height: 26 }} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#9BD36B", overflow: "hidden", alignItems: "center" },
  column: { flex: 1, width: "100%", maxWidth: 760, paddingHorizontal: 10, paddingTop: 4 },
  hud: { flexDirection: "row", alignItems: "center", gap: 8, height: 54 },
  closeBtn: { width: 48, height: 48 },
  pill: { height: 38, minWidth: 104, maxWidth: 160, flexShrink: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 6 },
  pillIcon: { width: 26, height: 26 },
  pillText: { flex: 1, color: C.ink, fontWeight: "900", fontSize: 15, textAlign: "center" },
  titleWrap: { alignItems: "center", justifyContent: "center", height: 62, marginTop: 2 },
  titlePlank: { backgroundColor: C.wood, borderColor: C.woodDark, borderWidth: 3, borderRadius: 16, paddingHorizontal: 54, paddingVertical: 6, borderBottomWidth: 6 },
  title: { color: "#fff", fontSize: 27, fontWeight: "900", textShadowColor: C.woodDark, textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
  titleIcon: { position: "absolute", left: "50%", marginLeft: -118, width: 62, height: 58, top: 2 },
  panel: { backgroundColor: C.woodLight, borderColor: C.wood, borderWidth: 3, borderRadius: 20, padding: 8, gap: 8, marginTop: 4 },
  balRow: { flexDirection: "row", gap: 8 },
  balCard: { flex: 1, backgroundColor: C.cream, borderColor: C.creamDark, borderWidth: 2, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 74 },
  balIcon: { width: 50, height: 50 },
  balLabel: { color: C.ink, fontWeight: "800", fontSize: 13 },
  balValue: { color: C.ink, fontWeight: "900", fontSize: 24, maxWidth: "100%" },
  line: { flexDirection: "row", gap: 8 },
  bigBtn: { flex: 1, minHeight: 64, borderRadius: 16, borderWidth: 2, borderBottomWidth: 5, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8 },
  bigBtnIcon: { width: 46, height: 46 },
  bigBtnText: { color: "#fff", fontWeight: "900", fontSize: 22, textShadowColor: "rgba(0,0,0,0.3)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  convCard: { flex: 1, backgroundColor: C.cream, borderColor: C.creamDark, borderWidth: 2, borderRadius: 16, padding: 8, alignItems: "center", gap: 4 },
  convTitle: { color: C.ink, fontWeight: "900", fontSize: 12, textAlign: "center", minHeight: 30 },
  convRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  convIcon: { width: 28, height: 28 },
  convArrow: { width: 28, height: 14 },
  badge: { position: "absolute", top: -12, left: 6, width: 62, height: 24, zIndex: 2 },
  greenBtn: { alignSelf: "stretch", backgroundColor: C.green, borderColor: C.greenDark, borderWidth: 2, borderBottomWidth: 4, borderRadius: 14, paddingVertical: 7, alignItems: "center" },
  greenBtnText: { color: "#fff", fontWeight: "900", fontSize: 17 },
  historyWrap: { flex: 1, marginTop: 8, minHeight: 120 },
  historyHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.wood, borderColor: C.woodDark, borderWidth: 2, borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingVertical: 6 },
  historyTitle: { color: "#fff", fontWeight: "900", fontSize: 19 },
  historyBody: { flex: 1, backgroundColor: C.cream, borderColor: C.woodDark, borderWidth: 2, borderTopWidth: 0, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingHorizontal: 8, paddingTop: 4 },
  empty: { textAlign: "center", color: "#8A6A35", marginTop: 20, fontWeight: "700" },
  hRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.creamDark },
  hTitle: { color: C.ink, fontWeight: "800", fontSize: 13, textAlign: "right" },
  hMeta: { color: "#8A6A35", fontSize: 11, marginTop: 2 },
  hAmt: { fontWeight: "900", fontSize: 13, minWidth: 92, textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(40,22,5,0.6)", justifyContent: "center", alignItems: "center", padding: 12 },
  sheet: { width: "100%", maxWidth: 520, maxHeight: "92%", backgroundColor: C.cream, borderColor: C.woodDark, borderWidth: 3, borderRadius: 20, overflow: "hidden" },
  sheetHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", backgroundColor: C.wood, paddingHorizontal: 14, paddingVertical: 10 },
  sheetTitle: { color: "#fff", fontWeight: "900", fontSize: 18, flex: 1, textAlign: "right" },
  sheetClose: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.red, alignItems: "center", justifyContent: "center" },
  sheetCloseText: { color: "#fff", fontWeight: "900", fontSize: 16 },
  notice: { backgroundColor: "#FFE7B0", borderColor: "#E3A33A", borderWidth: 2, borderRadius: 12, padding: 12 },
  noticeText: { color: "#6B3F08", fontWeight: "800", textAlign: "right", lineHeight: 22 },
  hint: { color: "#7A5A25", fontSize: 12, textAlign: "right", lineHeight: 19 },
  fieldLabel: { color: C.ink, fontWeight: "900", fontSize: 13, textAlign: "right", marginBottom: 4 },
  input: { backgroundColor: "#fff", borderColor: C.creamDark, borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 17, color: C.ink, textAlign: "right", fontWeight: "800" },
  summary: { backgroundColor: "#FFF9E6", borderColor: C.creamDark, borderWidth: 2, borderRadius: 12, padding: 10, gap: 6 },
  sumRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sumK: { color: "#7A5A25", fontWeight: "700" },
  sumV: { color: C.ink, fontWeight: "900" },
  submit: { borderRadius: 16, borderWidth: 2, borderBottomWidth: 5, paddingVertical: 13, alignItems: "center", marginTop: 4 },
  submitText: { color: "#fff", fontWeight: "900", fontSize: 20 },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 },
  chip: { backgroundColor: "#fff", borderColor: C.creamDark, borderWidth: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipOn: { backgroundColor: C.orange, borderColor: C.orangeDark },
  chipText: { color: C.ink, fontWeight: "900" },
  addrBox: { backgroundColor: "#FFF9E6", borderColor: C.creamDark, borderWidth: 2, borderRadius: 12, padding: 10, gap: 8 },
  addr: { color: C.ink, fontWeight: "700", fontSize: 12, textAlign: "center" },
  copyBtn: { alignSelf: "center", backgroundColor: C.wood, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 7 },
  copyText: { color: "#fff", fontWeight: "900" },
  depRow: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#FFF9E6", borderRadius: 10, padding: 8 },
  depStatus: { fontWeight: "900", color: C.orangeDark },
  depTxt: { color: C.ink, fontSize: 12, fontWeight: "700" },
});
