import { nextFarmRefetch } from "@/lib/farm-refetch";
import { useIsFocused } from "@react-navigation/native";
/**
 * «ملفي الشخصي» — صفحة الملف الشخصي الجديدة للمزرعة.
 * تحلّ محل صفحة الأمان القديمة وتُفتح من زر صورة الولد في شاشة المزرعة.
 * كل القيم حقيقية: الذهب (COIN) من حالة المزرعة، USDT من المحفظة، المستوى والإنجازات من حيوانات اللاعب ومنتجاته،
 * والاسم/الصورة محفوظان محلياً على الجهاز فقط (بدون ضغط على السيرفر). لا أرصدة وهمية ولا عمليات شحن/سحب هنا؛ زر (+) يفتح صفحة الإيداع الحالية فقط.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, Image, ImageBackground, Modal, Platform, Pressable, ScrollView, Share, StyleSheet,
  Text, TextInput, View, useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { DEFAULT_LOCAL_PROFILE, getLocalProfile, setLocalProfile, type LocalProfile } from "@/lib/local-profile";
import { useTranslation } from "@/lib/_core/i18n";
import {
  AVATAR_DATA_MAX_CHARS, computeAchievements, levelFromAnimals, sanitizeNickname,
  NICKNAME_MAX, NICKNAME_MIN, type Achievement, type AchievementId, type AvatarKey,
} from "@/lib/profile-progress";

/* ---------- الأصول المقصوصة من التصميم ---------- */
const A = {
  bg: require("../assets/farm/world_land.jpg"),
  sunflowers: require("../assets/farm/sunflowers.png"),
  avatarBoy: require("../assets/farm/profile/avatar_boy.jpg"),
  camera: require("../assets/farm/profile/camera.png"),
  close: require("../assets/farm/profile/close.png"),
  coin: require("../assets/farm/profile/coin.png"),
  usdt: require("../assets/farm/profile/usdt.png"),
  plus: require("../assets/farm/profile/plus.png"),
  star: require("../assets/farm/profile/star.png"),
  trophy: require("../assets/farm/profile/trophy.png"),
  gear: require("../assets/farm/profile/gear.png"),
  gift: require("../assets/farm/profile/gift.png"),
  save: require("../assets/farm/profile/save.png"),
  bell: require("../assets/farm/profile/bell.png"),
  globe: require("../assets/farm/profile/globe.png"),
  home: require("../assets/farm/profile/home.png"),
};
const BADGES: Record<AchievementId, any> = {
  champion: require("../assets/farm/profile/badge_trophy.png"),
  barns: require("../assets/farm/profile/badge_barn.png"),
  cows: require("../assets/farm/profile/badge_cow.png"),
  harvest: require("../assets/farm/profile/badge_wheat.png"),
};

/* ---------- الألوان الخشبية/الخضراء ---------- */
const C = {
  wood: "#B5702F", woodDark: "#6F4018", woodLight: "#DDA25A", frame: "#C98A3E", frameEdge: "#82501F",
  cream: "#F8E6BC", creamDark: "#E7C98A", edge: "#C98F4A", ink: "#5B3416", green: "#58B82B", greenDark: "#2E8F25",
  text: "#FFF4D6", red: "#E5352B",
};

const PRESETS: { key: Exclude<AvatarKey, "custom" | "boy">; emoji: string; bg: string }[] = [
  { key: "girl", emoji: "👩‍🌾", bg: "#FFD6E8" },
  { key: "farmer", emoji: "🧑‍🌾", bg: "#CDEBFF" },
  { key: "cow", emoji: "🐮", bg: "#D8F2C4" },
  { key: "chicken", emoji: "🐔", bg: "#FFF0B3" },
  { key: "sheep", emoji: "🐑", bg: "#E6E6F8" },
  { key: "pig", emoji: "🐷", bg: "#FFD9D0" },
];

const TXT = {
  ar: {
    title: "ملفي الشخصي", gold: "أرصدة الذهب", usdt: "رصيد USDT", achievements: "إنجازاتي", level: "المستوى",
    gifts: "الهدايا\nوالمكافآت", settings: "الإعدادات", notifications: "الإشعارات", save: "حفظ تقدم اللعبة", saveSub: "ينسخ احتياطي",
    back: "العودة إلى المزرعة", language: "اللغة", defaultName: "مزارع مميز", editName: "تعديل الاسم", nameHint: "اسمك في المزرعة",
    cancel: "إلغاء", saveBtn: "حفظ", chooseAvatar: "اختر صورتك", upload: "رفع صورة من جهازك", close: "إغلاق",
    unlocked: "تم فتحه ✓", locked: "لم يُفتح بعد", nameBad: `الاسم يجب أن يكون بين ${NICKNAME_MIN} و${NICKNAME_MAX} حرفاً`,
    saved: "تم حفظ تقدمك على السيرفر وتجهيز نسخة احتياطية.", shared: "تمت مزامنة تقدمك. شارك النسخة الاحتياطية من القائمة.",
    nameOk: "تم تحديث الاسم", avatarOk: "تم تحديث الصورة", fail: "تعذر تنفيذ العملية", animalsWord: "حيوانات", langAr: "العربية", langEn: "English",
    loadErr: "تعذر تحميل بياناتك. تحقق من الاتصال.", retry: "إعادة المحاولة",
  },
  en: {
    title: "My Profile", gold: "Gold balance", usdt: "USDT balance", achievements: "Achievements", level: "Level",
    gifts: "Gifts &\nRewards", settings: "Settings", notifications: "Notifications", save: "Save game progress", saveSub: "Creates a backup",
    back: "Back to the farm", language: "Language", defaultName: "Top Farmer", editName: "Edit name", nameHint: "Your farm name",
    cancel: "Cancel", saveBtn: "Save", chooseAvatar: "Choose your picture", upload: "Upload a photo", close: "Close",
    unlocked: "Unlocked ✓", locked: "Not unlocked yet", nameBad: `Name must be ${NICKNAME_MIN}–${NICKNAME_MAX} characters`,
    saved: "Progress saved on the server and a backup is ready.", shared: "Progress synced. Share the backup from the sheet.",
    nameOk: "Name updated", avatarOk: "Picture updated", fail: "Action failed", animalsWord: "animals", langAr: "العربية", langEn: "English",
    loadErr: "Could not load your data. Check your connection.", retry: "Retry",
  },
} as const;

const ACH_EN: Record<AchievementId, { title: string; description: string }> = {
  champion: { title: "Farm Champion", description: "Own 6 animals to reach level 3" },
  barns: { title: "Barn Owner", description: "Own animals from 3 different barns" },
  cows: { title: "Cow Keeper", description: "Buy your first cow" },
  harvest: { title: "Great Harvest", description: "Collect 10 products from your farm" },
};

const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d });

/* ---------- رفع صورة (الويب فقط): قص مربع 256px وضغط JPEG ---------- */
function pickWebImage(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (Platform.OS !== "web" || typeof document === "undefined") return reject(new Error("unsupported"));
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error("cancel"));
      if (f.size > 8 * 1024 * 1024) return reject(new Error("big"));
      const url = URL.createObjectURL(f);
      const img = new (window as any).Image();
      img.onload = () => {
        const S = 256;
        const cv = document.createElement("canvas");
        cv.width = S; cv.height = S;
        const ctx = cv.getContext("2d");
        if (!ctx) return reject(new Error("canvas"));
        const r = Math.max(S / img.width, S / img.height);
        const w = img.width * r, h = img.height * r;
        ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        let q = 0.85;
        let out = cv.toDataURL("image/jpeg", q);
        while (out.length > AVATAR_DATA_MAX_CHARS && q > 0.3) { q -= 0.1; out = cv.toDataURL("image/jpeg", q); }
        URL.revokeObjectURL(url);
        out.length > AVATAR_DATA_MAX_CHARS ? reject(new Error("big")) : resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("read")); };
      img.src = url;
    };
    input.click();
  });
}

function downloadJson(name: string, json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- عناصر صغيرة ---------- */
function Press({ onPress, style, children, disabled, label }: { onPress?: () => void; style?: any; children: React.ReactNode; disabled?: boolean; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [style, { transform: [{ scale: pressed ? 0.96 : 1 }], opacity: disabled ? 0.6 : 1 }]}>
      {children}
    </Pressable>
  );
}

function Avatar({ profile, radius }: { profile?: { avatarKey: string; avatarData: string | null }; radius: number }) {
  const key = profile?.avatarKey ?? "boy";
  if (key === "custom" && profile?.avatarData) {
    return <Image source={{ uri: profile.avatarData }} resizeMode="cover" style={{ width: "100%", height: "100%", borderRadius: radius }} />;
  }
  const p = PRESETS.find((x) => x.key === key);
  if (p) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: p.bg }}>
        <Text style={{ fontSize: 110 }} adjustsFontSizeToFit numberOfLines={1}>{p.emoji}</Text>
      </View>
    );
  }
  return <Image source={A.avatarBoy} resizeMode="cover" style={{ width: "100%", height: "100%" }} />;
}

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.sheetBg} onPress={onClose}>
        <Pressable style={st.sheet} onPress={() => {}}>{children}</Pressable>
      </Pressable>
    </Modal>
  );
}

function BalanceRow({ icon, label, value, onPlus, plusLabel, k }: { icon: any; label: string; value: string; onPlus: () => void; plusLabel: string; k: number }) {
  return (
    <View style={[st.balRow, { height: 62 * k, gap: 10 * k }]}>
      <Image source={icon} resizeMode="contain" style={{ width: 54 * k, height: 54 * k }} />
      <Text style={[st.balLabel, { fontSize: 19 * k }]} numberOfLines={1}>{label}</Text>
      <Text style={[st.balValue, { fontSize: 25 * k }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Press onPress={onPlus} label={plusLabel}><Image source={A.plus} resizeMode="contain" style={{ width: 44 * k, height: 44 * k }} /></Press>
    </View>
  );
}

function ActionBtn({ icon, label, sub, onPress, badge, busy, k }: { icon: any; label: string; sub?: string; onPress: () => void; badge?: number; busy?: boolean; k: number }) {
  return (
    <Press onPress={onPress} disabled={busy} label={label} style={[st.action, { minHeight: 74 * k, borderRadius: 20 * k, paddingHorizontal: 12 * k }]}>
      <View>
        {busy ? <ActivityIndicator color={C.ink} style={{ width: 50 * k, height: 50 * k }} /> : <Image source={icon} resizeMode="contain" style={{ width: 50 * k, height: 50 * k }} />}
        {badge ? <View style={st.dot}><Text style={st.dotText}>{badge > 9 ? "9+" : badge}</Text></View> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.actionLabel, { fontSize: 18 * k }]}>{label}</Text>
        {sub ? <Text style={[st.actionSub, { fontSize: 12 * k }]}>{sub}</Text> : null}
      </View>
    </Press>
  );
}

/* ---------- الصفحة ---------- */
export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { locale, setLocale } = useTranslation();
  const T = TXT[locale === "en" ? "en" : "ar"];
  const utils = trpc.useUtils();
  const { width } = useWindowDimensions();

  const screenFocused = useIsFocused();
  const farmQ = trpc.farm.state.useQuery(undefined, { subscribed: screenFocused, enabled: !!user, refetchInterval: (q) => nextFarmRefetch(q.state.data) });
  const balQ = trpc.wallet.balances.useQuery(undefined, { subscribed: screenFocused, enabled: !!user, refetchInterval: 120_000 });
  const notifQ = trpc.notifications.list.useQuery(undefined, { subscribed: screenFocused, enabled: !!user, refetchInterval: 120_000 });
  const [profile, setProfile] = useState<LocalProfile>(DEFAULT_LOCAL_PROFILE);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; getLocalProfile(user?.id).then((p) => { if (on) setProfile(p); }); return () => { on = false; }; }, [user?.id]);

  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [achOpen, setAchOpen] = useState<Achievement | null>(null);
  const [draft, setDraft] = useState("");
  const [draftErr, setDraftErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 3500); return () => clearTimeout(id); }, [toast]);

  const animals = (farmQ.data?.animals ?? []) as any[];
  const productions = (farmQ.data?.productions ?? []) as any[];
  const lv = levelFromAnimals(animals.length);
  const achievements = useMemo(() => computeAchievements(animals, productions), [animals, productions]);
  const gold = Number(farmQ.data?.wallet ?? 0);
  const usdt = Number((balQ.data ?? []).find((b: any) => b.currency === "USDT")?.amount ?? 0);
  const unread = ((notifQ.data ?? []) as any[]).filter((n) => !n.read).length;
  const nickname = profile.nickname || user?.name || T.defaultName;

  const wide = width >= 700;
  const frameW = Math.min(width - 16, 1000);
  const k = wide ? Math.max(0.62, Math.min(1, frameW / 980)) : Math.max(0.8, Math.min(1, (frameW - 24) / 380));
  const toFarm = useCallback(() => router.replace("/(tabs)" as never), [router]);
  const closePage = useCallback(() => { if (router.canGoBack()) router.back(); else toFarm(); }, [router, toFarm]);
  const fail = (e: any) => setToast({ text: `${T.fail}: ${e?.message ?? ""}`.trim(), bad: true });

  const openNameEditor = () => { setDraft(nickname); setDraftErr(null); setNameOpen(true); };
  const saveName = async () => {
    const clean = sanitizeNickname(draft);
    if (!clean) return setDraftErr(T.nameBad);
    try {
      setBusy(true);
      setProfile(await setLocalProfile(user?.id, { nickname: clean }));
      setNameOpen(false); setToast({ text: T.nameOk });
    } catch (e) { setDraftErr((e as any)?.message ?? T.fail); }
    finally { setBusy(false); }
  };

  const choosePreset = async (key: AvatarKey) => {
    try {
      setProfile(await setLocalProfile(user?.id, { avatarKey: key }));
      setAvatarOpen(false); setToast({ text: T.avatarOk });
    } catch (e) { fail(e); }
  };
  const uploadAvatar = async () => {
    setUploading(true);
    try {
      const data = await pickWebImage();
      setProfile(await setLocalProfile(user?.id, { avatarKey: "custom", avatarData: data }));
      setAvatarOpen(false); setToast({ text: T.avatarOk });
    } catch (e: any) {
      if (e?.message !== "cancel") fail(e?.message === "big" ? { message: "حجم الصورة كبير" } : e);
    } finally { setUploading(false); }
  };

  /** حفظ التقدم: التقدم محفوظ تلقائياً على السيرفر؛ هنا نزامنه ونُنشئ ملف نسخ احتياطي حقيقي من بيانات الحساب. */
  const saveProgress = async () => {
    setSaving(true);
    try {
      const [fs, bs] = await Promise.all([farmQ.refetch(), balQ.refetch()]);
      const fd: any = fs.data ?? farmQ.data, bd: any[] = (bs.data ?? balQ.data ?? []) as any[];
      if (!fd) throw new Error(T.loadErr);
      const prods: any[] = fd.productions ?? [];
      const snap = {
        app: "CwaAX Farm", version: 1, generatedAt: new Date().toISOString(),
        player: { id: user?.id, nickname: profile.nickname ?? user?.name ?? null },
        balances: bd.map((b) => ({ currency: b.currency, amount: String(b.amount) })),
        animals: (fd.animals ?? []).map((a: any) => ({ id: a.id, type: a.animalType, name: a.displayName, product: a.productName, purchasePrice: String(a.purchasePrice), dailyRate: String(a.dailyRate), purchasedAt: a.purchasedAt, nextProductionAt: a.nextProductionAt })),
        productions: { total: prods.length, collected: prods.filter((x) => x.collectedAt).length, pending: prods.filter((x) => !x.collectedAt).length },
      };
      const json = JSON.stringify(snap, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      if (Platform.OS === "web") { downloadJson(`farm-backup-${stamp}.json`, json); setToast({ text: T.saved }); }
      else { await Share.share({ title: `farm-backup-${stamp}.json`, message: json }); setToast({ text: T.shared }); }
    } catch (e) { fail(e); }
    finally { setSaving(false); }
  };

  const achText = (a: Achievement) => (locale === "en" ? { ...a, ...ACH_EN[a.id] } : a);
  const loadFailed = (farmQ.isError || balQ.isError) && !farmQ.data;

  /* ----- الأقسام ----- */
  const avatarBlock = (
    <View style={{ width: "100%" }}>
      <View style={[st.avatarFrame, { aspectRatio: wide ? 1.25 : 1.35 }]}>
        <Avatar profile={profile} radius={16} />
      </View>
      <Press onPress={() => setAvatarOpen(true)} label={T.chooseAvatar} style={[st.cameraBtn, { width: 58 * k, height: 58 * k, right: -8, bottom: 52 * k }]}>
        <Image source={A.camera} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      </Press>
      <Press onPress={openNameEditor} label={T.editName} style={[st.plank, { height: 52 * k, marginTop: 10 * k }]}>
        <MaterialIcons name="edit" size={26 * k} color={C.text} />
        <Text style={[st.plankText, { fontSize: 24 * k }]} numberOfLines={1}>{nickname}</Text>
        <View style={{ width: 26 * k }} />
      </Press>
    </View>
  );

  const levelBlock = (
    <View style={{ width: "100%", marginTop: 12 * k }}>
      <View style={[st.plank, { height: 50 * k, marginLeft: 44 * k }]}>
        <Text style={[st.plankText, { fontSize: 23 * k }]}>{T.level}</Text>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, top: -12 * k, width: 78 * k, height: 78 * k, alignItems: "center", justifyContent: "center" }}>
        <Image source={A.star} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
        <Text style={[st.levelNum, { fontSize: (lv.level > 99 ? 22 : 34) * k }]} accessibilityLabel={`${T.level} ${lv.level}`}>{lv.level}</Text>
      </View>
      <View style={[st.barTrack, { height: 34 * k, marginTop: 8 * k }]}>
        <View style={[st.barFill, { width: `${Math.max(lv.into === 0 ? 0 : 12, lv.ratio * 100)}%` }]} />
        <Text style={[st.barText, { fontSize: 20 * k }]}>{lv.into} / {lv.need}  {T.animalsWord}</Text>
      </View>
    </View>
  );

  const backBtn = (
    <Press onPress={toFarm} label={T.back} style={[st.backBtn, { height: 76 * k, borderRadius: 38 * k, marginTop: 14 * k }]}>
      <Image source={A.home} resizeMode="contain" style={{ width: 58 * k, height: 58 * k }} />
      <Text style={[st.backText, { fontSize: 26 * k }]}>{T.back}</Text>
    </Press>
  );

  const balances = (
    <View style={st.cream}>
      <BalanceRow k={k} icon={A.coin} label={T.gold} value={fmt(gold)} plusLabel={T.gold} onPlus={() => router.push("/(tabs)/storage" as never)} />
      <View style={st.sep} />
      <BalanceRow k={k} icon={A.usdt} label={T.usdt} value={fmt(usdt, 4)} plusLabel="USDT +" onPlus={() => router.push({ pathname: "/(tabs)/assets", params: { deposit: "1" } } as never)} />
    </View>
  );

  const achBlock = (
    <View style={[st.cream, { marginTop: 22 * k, paddingTop: 30 * k }]}>
      <View style={[st.plank, st.achTitle, { height: 48 * k, width: "62%" }]}>
        <Text style={[st.plankText, { fontSize: 24 * k }]}>{T.achievements}</Text>
        <Image source={A.trophy} resizeMode="contain" style={{ width: 36 * k, height: 36 * k }} />
      </View>
      <View style={st.badges}>
        {achievements.map((a) => (
          <Press key={a.id} onPress={() => setAchOpen(a)} label={achText(a).title} style={{ flex: 1, alignItems: "center" }}>
            <Image source={BADGES[a.id]} resizeMode="contain" style={{ width: "100%", aspectRatio: 1.05, opacity: a.unlocked ? 1 : 0.38 }} />
            {!a.unlocked ? <MaterialIcons name="lock" size={22 * k} color={C.woodDark} style={st.lock} /> : null}
          </Press>
        ))}
      </View>
    </View>
  );

  const actions = (
    <View style={{ marginTop: 14 * k, gap: 12 * k }}>
      <View style={[st.pair, { gap: 12 * k }]}>
        <ActionBtn k={k} icon={A.gear} label={T.settings} onPress={() => router.push("/settings" as never)} />
        <ActionBtn k={k} icon={A.gift} label={T.gifts} onPress={() => router.push("/referral" as never)} />
      </View>
      <View style={[st.pair, { gap: 12 * k }]}>
        <ActionBtn k={k} icon={A.bell} label={T.notifications} badge={unread} onPress={() => router.push("/notifications" as never)} />
        <ActionBtn k={k} icon={A.save} label={T.save} sub={T.saveSub} busy={saving} onPress={saveProgress} />
      </View>
    </View>
  );

  const langPill = (
    <Press onPress={() => setLangOpen(true)} label={T.language} style={[st.langPill, { height: 62 * k, borderRadius: 31 * k, marginTop: 14 * k }]}>
      <Image source={A.globe} resizeMode="contain" style={{ width: 46 * k, height: 46 * k }} />
      <Text style={[st.langLabel, { fontSize: 22 * k }]}>{T.language}</Text>
      <View style={st.langValue}>
        <MaterialIcons name="arrow-drop-down" size={30 * k} color={C.greenDark} />
        <Text style={[st.langValueText, { fontSize: 20 * k }]}>{locale === "en" ? T.langEn : T.langAr}</Text>
      </View>
    </Press>
  );

  return (
    <ScreenContainer className="px-0" edges={["top", "left", "right", "bottom"]}>
      <ImageBackground source={A.bg} resizeMode="cover" blurRadius={3} style={{ flex: 1 }}>
        <View style={st.veil} pointerEvents="none" />
        <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
          <View style={[st.frame, { width: frameW, padding: (wide ? 22 : 14) * k, paddingTop: (wide ? 60 : 56) * k }]}>
            {/* العنوان + الإغلاق */}
            <View pointerEvents="box-none" style={[st.titlePlank, { top: -16 * k, height: 62 * k }]}>
              <Text style={[st.titleText, { fontSize: (wide ? 40 : 30) * k }]}>{T.title}</Text>
            </View>
            <Press onPress={closePage} label={T.close} style={[st.closeBtn, { width: 72 * k, height: 72 * k, top: -26 * k, right: -14 * k }]}>
              <Image source={A.close} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
            </Press>

            {loadFailed ? (
              <View style={st.errBox}>
                <Text style={st.errText}>{T.loadErr}</Text>
                <Press onPress={() => { farmQ.refetch(); balQ.refetch(); }} style={st.retry}><Text style={st.retryText}>{T.retry}</Text></Press>
              </View>
            ) : null}

            {wide ? (
              <View style={[st.cols, { gap: 22 * k }]}>
                <View style={{ flex: 0.42 }}>{avatarBlock}{levelBlock}{backBtn}</View>
                <View style={{ flex: 0.58 }}>{balances}{achBlock}{actions}{langPill}</View>
              </View>
            ) : (
              <View>{avatarBlock}{levelBlock}<View style={{ height: 14 }} />{balances}{achBlock}{actions}{langPill}{backBtn}</View>
            )}
          </View>
          <Image source={A.sunflowers} resizeMode="contain" pointerEvents="none" style={[st.flowers, { width: 150 * k, height: 150 * k }]} />
        </ScrollView>

        {toast ? <View style={[st.toast, toast.bad && { backgroundColor: "#FDE8E4", borderColor: C.red }]} pointerEvents="none"><Text style={[st.toastText, toast.bad && { color: "#8E1F18" }]}>{toast.text}</Text></View> : null}
      </ImageBackground>

      {/* تعديل الاسم */}
      <Sheet visible={nameOpen} onClose={() => setNameOpen(false)}>
        <Text style={st.sheetTitle}>{T.editName}</Text>
        <TextInput value={draft} onChangeText={(v) => { setDraft(v); setDraftErr(null); }} maxLength={NICKNAME_MAX} placeholder={T.nameHint}
          placeholderTextColor="#A58A5E" style={st.input} autoFocus onSubmitEditing={saveName} returnKeyType="done" />
        {draftErr ? <Text style={st.inputErr}>{draftErr}</Text> : null}
        <View style={st.sheetBtns}>
          <Press onPress={() => setNameOpen(false)} style={[st.sBtn, { backgroundColor: C.creamDark }]}><Text style={[st.sBtnText, { color: C.ink }]}>{T.cancel}</Text></Press>
          <Press onPress={saveName} disabled={busy} style={[st.sBtn, { backgroundColor: C.green, borderColor: C.greenDark }]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.sBtnText}>{T.saveBtn}</Text>}
          </Press>
        </View>
      </Sheet>

      {/* تغيير الصورة */}
      <Sheet visible={avatarOpen} onClose={() => setAvatarOpen(false)}>
        <Text style={st.sheetTitle}>{T.chooseAvatar}</Text>
        <View style={st.grid}>
          <Press onPress={() => choosePreset("boy")} label="boy" style={st.gridItem}><Image source={A.avatarBoy} resizeMode="cover" style={st.gridImg} /></Press>
          {PRESETS.map((p) => (
            <Press key={p.key} onPress={() => choosePreset(p.key)} label={p.key} style={[st.gridItem, { backgroundColor: p.bg, alignItems: "center", justifyContent: "center" }]}>
              <Text style={{ fontSize: 40 }}>{p.emoji}</Text>
            </Press>
          ))}
        </View>
        {Platform.OS === "web" ? (
          <Press onPress={uploadAvatar} disabled={uploading} style={[st.sBtn, { backgroundColor: "#3B8EDB", borderColor: "#1F63A8", alignSelf: "stretch" }]}>
            {uploading ? <ActivityIndicator color="#fff" /> : <Text style={st.sBtnText}>{T.upload}</Text>}
          </Press>
        ) : null}
        <Press onPress={() => setAvatarOpen(false)} style={[st.sBtn, { backgroundColor: C.creamDark, alignSelf: "stretch" }]}><Text style={[st.sBtnText, { color: C.ink }]}>{T.close}</Text></Press>
      </Sheet>

      {/* اللغة */}
      <Sheet visible={langOpen} onClose={() => setLangOpen(false)}>
        <Text style={st.sheetTitle}>{T.language}</Text>
        {([["ar", "العربية"], ["en", "English"]] as const).map(([code, label]) => (
          <Press key={code} onPress={() => { setLocale(code); setLangOpen(false); }} style={[st.langRow, locale === code && { borderColor: C.green, backgroundColor: "#EAF6D9" }]}>
            <Text style={st.langRowText}>{label}</Text>
            {locale === code ? <MaterialIcons name="check-circle" size={24} color={C.greenDark} /> : null}
          </Press>
        ))}
      </Sheet>

      {/* تفاصيل الإنجاز */}
      <Sheet visible={!!achOpen} onClose={() => setAchOpen(null)}>
        {achOpen ? (() => {
          const a = achText(achOpen);
          return (
            <View style={{ alignItems: "center", gap: 10 }}>
              <Image source={BADGES[achOpen.id]} resizeMode="contain" style={{ width: 130, height: 130, opacity: achOpen.unlocked ? 1 : 0.45 }} />
              <Text style={st.sheetTitle}>{a.title}</Text>
              <Text style={st.achDesc}>{a.description}</Text>
              <View style={[st.barTrack, { height: 28, alignSelf: "stretch" }]}>
                <View style={[st.barFill, { width: `${(a.current / a.target) * 100}%` }]} />
                <Text style={[st.barText, { fontSize: 16 }]}>{a.current} / {a.target}</Text>
              </View>
              <Text style={[st.achState, { color: achOpen.unlocked ? C.greenDark : "#8A6A3A" }]}>{achOpen.unlocked ? T.unlocked : T.locked}</Text>
            </View>
          );
        })() : null}
      </Sheet>
    </ScreenContainer>
  );
}

const shadow = { shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 } as const;

const st = StyleSheet.create({
  veil: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(30,60,20,0.25)" },
  scroll: { alignItems: "center", paddingTop: 44, paddingBottom: 40, paddingHorizontal: 8 },
  frame: { backgroundColor: C.frame, borderWidth: 7, borderColor: C.frameEdge, borderRadius: 30, direction: "ltr", ...shadow },
  titlePlank: { position: "absolute", alignSelf: "center", minWidth: "46%", paddingHorizontal: 30, backgroundColor: C.wood, borderWidth: 4, borderColor: C.woodDark, borderRadius: 16, alignItems: "center", justifyContent: "center", zIndex: 5, ...shadow },
  titleText: { color: C.text, fontWeight: "900", textShadowColor: "#4A2A0C", textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
  closeBtn: { position: "absolute", zIndex: 6 },
  cols: { flexDirection: "row", direction: "ltr", alignItems: "flex-start" },
  avatarFrame: { width: "100%", borderRadius: 20, borderWidth: 5, borderColor: C.edge, overflow: "hidden", backgroundColor: "#CDEBFF" },
  cameraBtn: { position: "absolute", zIndex: 4 },
  plank: { flexDirection: "row", direction: "ltr", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, backgroundColor: C.wood, borderWidth: 3, borderColor: C.woodDark, borderRadius: 14 },
  plankText: { flex: 1, textAlign: "center", color: C.text, fontWeight: "900", textShadowColor: "#4A2A0C", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  levelNum: { position: "absolute", color: C.ink, fontWeight: "900" },
  barTrack: { backgroundColor: C.woodDark, borderWidth: 3, borderColor: "#4E2C0E", borderRadius: 20, overflow: "hidden", justifyContent: "center" },
  barFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: C.green, borderRadius: 18 },
  barText: { textAlign: "center", color: "#fff", fontWeight: "900", textShadowColor: "#1E4A0F", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  backBtn: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 14, paddingHorizontal: 18, backgroundColor: C.wood, borderWidth: 4, borderColor: C.woodDark, justifyContent: "center", ...shadow },
  backText: { color: C.text, fontWeight: "900", textShadowColor: "#4A2A0C", textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } },
  cream: { backgroundColor: C.cream, borderWidth: 3, borderColor: C.creamDark, borderRadius: 22, padding: 10 },
  balRow: { flexDirection: "row", direction: "ltr", alignItems: "center" },
  balLabel: { flex: 1, color: C.ink, fontWeight: "800", textAlign: "right" },
  balValue: { minWidth: 70, maxWidth: 140, color: C.ink, fontWeight: "900", textAlign: "right" },
  sep: { height: 2, backgroundColor: C.creamDark, marginVertical: 2 },
  achTitle: { position: "absolute", top: -22, alignSelf: "center", zIndex: 2, ...shadow },
  badges: { flexDirection: "row", direction: "ltr", gap: 6, paddingTop: 12, paddingBottom: 6 },
  lock: { position: "absolute", bottom: 6 },
  pair: { flexDirection: "row", direction: "ltr" },
  action: { flex: 1, flexDirection: "row", direction: "ltr", alignItems: "center", gap: 8, backgroundColor: C.cream, borderWidth: 3, borderColor: C.edge },
  actionLabel: { color: C.ink, fontWeight: "900", textAlign: "right" },
  actionSub: { color: "#8A6A3A", fontWeight: "700", textAlign: "right", marginTop: 2 },
  dot: { position: "absolute", top: -4, right: -6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.red, borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  dotText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  langPill: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 10, paddingHorizontal: 16, backgroundColor: C.cream, borderWidth: 3, borderColor: C.edge },
  langLabel: { flex: 1, color: C.ink, fontWeight: "900", textAlign: "right" },
  langValue: { flexDirection: "row", direction: "ltr", alignItems: "center", backgroundColor: "#FFF6DC", borderRadius: 22, paddingHorizontal: 10, paddingVertical: 4 },
  langValueText: { color: C.ink, fontWeight: "800", marginLeft: 4 },
  flowers: { position: "absolute", left: 0, bottom: 0, opacity: 0.95 },
  toast: { position: "absolute", left: 16, right: 16, bottom: 24, alignSelf: "center", maxWidth: 520, backgroundColor: "#E9F7DA", borderColor: C.green, borderWidth: 2, borderRadius: 14, padding: 12, zIndex: 99 },
  toastText: { color: "#1E5A12", fontWeight: "800", textAlign: "center" },
  errBox: { backgroundColor: "#FDE8E4", borderColor: C.red, borderWidth: 2, borderRadius: 14, padding: 10, marginBottom: 12, alignItems: "center", gap: 8 },
  errText: { color: "#8E1F18", fontWeight: "800", textAlign: "center" },
  retry: { backgroundColor: C.green, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6 },
  retryText: { color: "#fff", fontWeight: "900" },
  sheetBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 18 },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: C.cream, borderWidth: 5, borderColor: C.frameEdge, borderRadius: 24, padding: 18, gap: 12 },
  sheetTitle: { color: C.ink, fontSize: 21, fontWeight: "900", textAlign: "center" },
  input: { backgroundColor: "#fff", borderWidth: 3, borderColor: C.edge, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, color: C.ink, textAlign: "center", fontWeight: "800" },
  inputErr: { color: "#B3261E", fontWeight: "800", textAlign: "center" },
  sheetBtns: { flexDirection: "row", gap: 10 },
  sBtn: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 46, borderRadius: 14, borderWidth: 3, borderColor: C.edge, paddingHorizontal: 12 },
  sBtnText: { color: "#fff", fontWeight: "900", fontSize: 17 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  gridItem: { width: 88, height: 88, borderRadius: 16, borderWidth: 3, borderColor: C.edge, overflow: "hidden" },
  gridImg: { width: "100%", height: "100%" },
  langRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", borderWidth: 3, borderColor: C.creamDark, borderRadius: 14, padding: 14 },
  langRowText: { color: C.ink, fontWeight: "900", fontSize: 18 },
  achDesc: { color: "#6B4A22", fontWeight: "700", textAlign: "center" },
  achState: { fontWeight: "900", fontSize: 16 },
});
