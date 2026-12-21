import React from "react";
import { Image, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { confirmAsync, notify } from "@/lib/_core/native-alert";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";

/**
 * قائمة الحساب الرئيسية (تصميم المزرعة الكرتونية ثلاثية الأبعاد).
 * - كل العناصر البصرية مقصوصة من صورة التصميم ومحفوظة في assets/account (PNG شفاف):
 *   الخلفية (3 شرائح) + اللوحة الخشبية + بطاقة الملف الشخصي + بطاقات الصفوف (3-slice) + الأيقونات.
 * - الوظائف كما كانت تماماً: الإشعارات /notifications، المساعدة والدعم /support، الإعدادات /settings،
 *   لوحة تحكم المسؤول /admin (للمسؤولين فقط كما كانت)، تسجيل الخروج بنفس نافذة التأكيد.
 * - بطاقة الحساب تفتح /profile، وشارة VIP تفتح /referral، ودرع التوثيق يفتح /verify-identity (كما في القائمة السابقة).
 * - حُذفت من القائمة فقط: العقود الآجلة، معركة السوق، تجارة الاتجاه. لم يُمسّ أي نظام أو صفحة أخرى.
 * - يُرسم التصميم بإحداثيات عرضها DW ويُكبَّر/يُصغَّر حسب الشاشة (عمودي وأفقي).
 */
const A = {
  bgTop: require("../assets/account/bg_top.png"),
  bgMid: require("../assets/account/bg_mid.png"),
  bgBottom: require("../assets/account/bg_bottom.png"),
  header: require("../assets/account/header.png"),
  back: require("../assets/account/btn_back.png"),
  profL: require("../assets/account/profile_card_left.png"),
  profM: require("../assets/account/profile_card_mid.png"),
  profR: require("../assets/account/profile_card_right.png"),
  rowL: require("../assets/account/row_card_left.png"),
  rowM: require("../assets/account/row_card_mid.png"),
  rowR: require("../assets/account/row_card_right.png"),
  avatar: require("../assets/account/avatar.png"),
  mail: require("../assets/account/icon_mail.png"),
  copy: require("../assets/account/icon_copy.png"),
  vip: require("../assets/account/icon_vip.png"),
  shieldCheck: require("../assets/account/icon_shield_check.png"),
  shieldStar: require("../assets/account/icon_shield_star.png"),
  bell: require("../assets/account/icon_bell.png"),
  headset: require("../assets/account/icon_headset.png"),
  gear: require("../assets/account/icon_gear.png"),
  logout: require("../assets/account/icon_logout.png"),
  chevron: require("../assets/account/icon_chevron.png"),
  badge: require("../assets/account/badge_red.png"),
};

/* ---------- أبعاد التصميم (بكسل التصميم قبل التكبير) ---------- */
const DW = 980; // عرض عمود المحتوى
const BG_W = 1312, BG_TOP_H = 392, BG_BOT_H = 274; // أبعاد شرائح الخلفية الأصلية
const HEADER = { w: 660, h: 178 };
// بطاقة الملف الشخصي (الجزء المرئي)
const PROF = { x: 15, y: 158, w: 950, h: 214, assetW: 978, assetH: 236, assetX: -14, assetY: -8.4, cap: 120 };
// بطاقات الصفوف (الجزء المرئي)
const ROW = { x: 22, y0: 392, w: 936, h: 141.5, pitch: 143, assetW: 961, assetH: 163, assetX: -12.4, assetY: -8.5, cap: 123.5 };

const INK = "#5A3A1A";
const INK_SOFT = "#7A5B33";
const DANGER = "#D40F0F";

type RowDef = { key: string; label: string; icon: any; route?: string; danger?: boolean; badge?: number; onPress?: () => void };

export default function MenuScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const { user, logout } = useAuth();

  // عدّاد الإشعارات غير المقروءة (نفس مصدر بيانات صفحة الإشعارات)
  const notifQ = trpc.notifications.list.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });
  const unread = ((notifQ.data ?? []) as any[]).filter((n) => !n.read).length;

  const isAdmin = ["admin", "owner", "superadmin", "administrator"].includes(String(user?.role ?? "").toLowerCase().trim());
  const email = user?.email || user?.username || user?.name || "المستخدم";
  const uid = user?.id ?? "—";

  const copyUid = () => {
    const text = String(uid);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      notify("تم النسخ", "تم نسخ رقم الحساب (UID).");
    } else {
      notify("UID", text);
    }
  };

  const handleLogout = async () => {
    const confirmed = await confirmAsync("تسجيل الخروج", "هل تريد تسجيل الخروج من CwaAX؟", "تسجيل الخروج");
    if (confirmed) {
      await logout();
      router.replace("/login");
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)" as never);
  };

  /* ---------- المقاييس (عمودي / أفقي) ---------- */
  const isLandscape = winW > winH;
  const stageW = Math.min(winW, BG_W);
  const bgSc = stageW / BG_W;
  const sc = Math.min(winW / DW, isLandscape ? winH / 800 : 1, 1);
  const S = (n: number) => n * sc;

  const rows: RowDef[] = [
    { key: "notifications", label: "الإشعارات", icon: A.bell, route: "/notifications", badge: unread },
    { key: "support", label: "المساعدة والدعم", icon: A.headset, route: "/support" },
    { key: "settings", label: "الإعدادات", icon: A.gear, route: "/settings" },
    ...(isAdmin ? [{ key: "admin", label: "لوحة تحكم المسؤول", icon: A.shieldStar, route: "/admin" } as RowDef] : []),
    { key: "logout", label: "تسجيل الخروج", icon: A.logout, danger: true, onPress: handleLogout },
  ];

  const lastBottom = ROW.y0 + (rows.length - 1) * ROW.pitch + ROW.h;
  const contentH = lastBottom + 50;

  const backSize = Math.max(42, Math.min(60, S(134) * 0.85));
  const webScroll: any =
    Platform.OS === "web" ? { touchAction: "pan-y", overscrollBehaviorY: "contain", overflowY: "auto", overflowX: "hidden" } : null;

  /** يرسم بطاقة من 3 شرائح (يسار + وسط ممتد + يمين) داخل منطقة الضغط */
  const slice3 = (L: any, M: any, R: any, o: { x: number; y: number; w: number; h: number; cap: number }) => (
    <>
      <Image pointerEvents="none" source={L} resizeMode="stretch" style={{ position: "absolute", left: S(o.x), top: S(o.y), width: S(o.cap), height: S(o.h) }} />
      <Image pointerEvents="none" source={M} resizeMode="stretch" style={{ position: "absolute", left: S(o.x + o.cap) - 0.5, top: S(o.y), width: S(o.w - o.cap * 2) + 1, height: S(o.h) }} />
      <Image pointerEvents="none" source={R} resizeMode="stretch" style={{ position: "absolute", left: S(o.x + o.w - o.cap), top: S(o.y), width: S(o.cap), height: S(o.h) }} />
    </>
  );

  const img = (src: any, x: number, y: number, w: number, h: number) => (
    <Image pointerEvents="none" source={src} resizeMode="contain" style={{ position: "absolute", left: S(x), top: S(y), width: S(w), height: S(h) }} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#6E9B12", alignItems: "center" }}>
      <View style={{ width: stageW, height: winH, overflow: "hidden" }}>
        {/* الخلفية: سماء + حقول + سياج + زهور (ثابتة خلف القائمة) */}
        <Image pointerEvents="none" source={A.bgMid} resizeMode="stretch" style={{ position: "absolute", left: 0, top: 0, width: stageW, height: winH }} />
        <Image pointerEvents="none" source={A.bgTop} resizeMode="stretch" style={{ position: "absolute", left: 0, top: 0, width: stageW, height: BG_TOP_H * bgSc }} />
        <Image pointerEvents="none" source={A.bgBottom} resizeMode="stretch" style={{ position: "absolute", left: 0, top: winH - BG_BOT_H * bgSc, width: stageW, height: BG_BOT_H * bgSc }} />

        <ScrollView
          style={[{ position: "absolute", left: 0, top: 0, width: stageW, height: winH }, webScroll]}
          contentContainerStyle={{ alignItems: "center", paddingTop: Math.max(insets.top, 0), paddingBottom: Math.max(insets.bottom, 12) + 16, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          bounces
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: S(DW), height: S(contentH) }}>
            {/* اللوحة الخشبية العلوية */}
            <Image
              pointerEvents="none"
              source={A.header}
              resizeMode="contain"
              accessibilityLabel="الحساب"
              style={{ position: "absolute", left: S((DW - HEADER.w) / 2), top: 0, width: S(HEADER.w), height: S(HEADER.h) }}
            />

            {/* بطاقة الحساب */}
            <Pressable
              onPress={() => router.push("/profile")}
              accessibilityRole="button"
              accessibilityLabel="الملف الشخصي"
              style={({ pressed }) => ({
                position: "absolute", left: S(PROF.x), top: S(PROF.y), width: S(PROF.w), height: S(PROF.h),
                transform: [{ scale: pressed ? 0.985 : 1 }],
              })}
            >
              {slice3(A.profL, A.profM, A.profR, { x: PROF.assetX, y: PROF.assetY, w: PROF.assetW, h: PROF.assetH, cap: PROF.cap })}
              {img(A.avatar, 33.5, -0.5, 195, 195)}
              {img(A.mail, 262, 55, 46, 44)}
              <View style={{ position: "absolute", left: S(322), top: S(50), width: S(323), height: S(48), justifyContent: "center" }}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  allowFontScaling={false}
                  style={{ color: INK, fontSize: S(36), fontWeight: "800", textAlign: "left", includeFontPadding: false }}
                >
                  {email}
                </Text>
              </View>
              <View pointerEvents="none" style={{ position: "absolute", left: S(260), top: S(111), width: S(385), height: Math.max(1, S(3)), borderRadius: 2, backgroundColor: "rgba(214,162,84,0.65)" }} />
              <Pressable
                onPress={copyUid}
                hitSlop={14}
                accessibilityRole="button"
                accessibilityLabel="نسخ رقم الحساب"
                style={{ position: "absolute", left: S(323), top: S(128), height: S(48), flexDirection: "row", alignItems: "center", gap: S(20) }}
              >
                <Text allowFontScaling={false} style={{ color: INK_SOFT, fontSize: S(34), fontWeight: "800", includeFontPadding: false }}>
                  UID: {String(uid)}
                </Text>
                <Image pointerEvents="none" source={A.copy} resizeMode="contain" style={{ width: S(40), height: S(40) }} />
              </Pressable>
              <Pressable
                onPress={() => router.push("/referral")}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="VIP"
                style={{ position: "absolute", left: S(663), top: S(30), width: S(137), height: S(139) }}
              >
                <Image pointerEvents="none" source={A.vip} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
              </Pressable>
              <Pressable
                onPress={() => router.push("/verify-identity")}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="تأكيد الهوية"
                style={{ position: "absolute", left: S(807), top: S(38), width: S(109), height: S(126) }}
              >
                <Image pointerEvents="none" source={A.shieldCheck} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
              </Pressable>
            </Pressable>

            {/* صفوف القائمة */}
            {rows.map((r, i) => (
              <Pressable
                key={r.key}
                onPress={r.onPress ?? (() => router.push(r.route as never))}
                accessibilityRole="button"
                accessibilityLabel={r.badge ? `${r.label} (${r.badge})` : r.label}
                style={({ pressed }) => ({
                  position: "absolute", left: S(ROW.x), top: S(ROW.y0 + i * ROW.pitch), width: S(ROW.w), height: S(ROW.h),
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                {slice3(A.rowL, A.rowM, A.rowR, { x: ROW.assetX, y: ROW.assetY, w: ROW.assetW, h: ROW.assetH, cap: ROW.cap })}
                {img(A.chevron, 84 - 26, 70.75 - 36, 52, 72)}
                {img(r.icon, 808 - 62, 70.75 - 62, 124, 124)}
                <View style={{ position: "absolute", left: S(163), top: 0, width: S(600), height: S(ROW.h), justifyContent: "center" }}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    allowFontScaling={false}
                    style={{ color: r.danger ? DANGER : INK, fontSize: S(54), fontWeight: "900", textAlign: "center", includeFontPadding: false }}
                  >
                    {r.label}
                  </Text>
                </View>
                {r.badge && r.badge > 0 ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: S(871 - 34), top: S(29 - 34), width: S(68), height: S(68), alignItems: "center", justifyContent: "center" }}>
                    <Image source={A.badge} resizeMode="contain" style={{ position: "absolute", width: "100%", height: "100%" }} />
                    <Text allowFontScaling={false} style={{ color: "#FFFFFF", fontSize: S(r.badge > 99 ? 26 : 38), fontWeight: "900", includeFontPadding: false }}>
                      {r.badge > 99 ? "99+" : String(r.badge)}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* زر الرجوع (ثابت) */}
        <Pressable
          onPress={goBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          style={({ pressed }) => ({
            position: "absolute", left: Math.max(insets.left, 0) + 12, top: Math.max(insets.top, 0) + 10,
            width: backSize, height: backSize, transform: [{ scale: pressed ? 0.93 : 1 }],
          })}
        >
          <Image pointerEvents="none" source={A.back} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
        </Pressable>
      </View>
    </View>
  );
}
