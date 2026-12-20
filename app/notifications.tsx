import React, { useMemo } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { trpc } from "@/lib/trpc";

/**
 * صفحة الإشعارات (تصميم المزرعة الكرتونية).
 * - كل العناصر البصرية مقصوصة من صورة التصميم ومحفوظة في assets/notifications (PNG شفاف).
 * - البيانات حقيقية 100% من trpc.notifications.list، وفتح الإشعار يعلّمه كمقروء عبر trpc.notifications.markRead
 *   (نفس الوظائف السابقة تماماً، بدون أي تغيير في الخادم أو قاعدة البيانات).
 * - اللوحة الخشبية + الجرس ثابتان في الأعلى، والبطاقات تتمدد بحسب طول النص (3-slice) فلا يُقتطع أي نص.
 * - التصميم يُرسم بإحداثيات 1199 عرضاً ويُكبَّر/يُصغَّر حسب عرض الشاشة.
 */
const W = 1199;
const A = {
  bgTop: require("../assets/notifications/bg_top.png"),
  bgMid: require("../assets/notifications/bg_mid.png"),
  bgBottom: require("../assets/notifications/bg_bottom.png"),
  header: require("../assets/notifications/header.png"),
  badgeRed: require("../assets/notifications/badge_red.png"),
  close: require("../assets/referral/btn_close.png"),
  cardTop: {
    unread: require("../assets/notifications/card_unread_top.png"),
    read: require("../assets/notifications/card_read_top.png"),
  },
  cardMid: {
    unread: require("../assets/notifications/card_unread_mid.png"),
    read: require("../assets/notifications/card_read_mid.png"),
  },
  cardBot: {
    unread: require("../assets/notifications/card_unread_bot.png"),
    read: require("../assets/notifications/card_read_bot.png"),
  },
  task: require("../assets/notifications/icon_task.png"),
  mega: require("../assets/notifications/icon_megaphone.png"),
  clock: require("../assets/notifications/clock.png"),
  check: require("../assets/notifications/badge_check.png"),
  alert: require("../assets/notifications/badge_alert.png"),
};

// أبعاد الأصول الأصلية (بكسل التصميم)
const HEADER = { x: 105, w: 960, h: 372 };
const BG_TOP_H = 425;
const BG_BOTTOM_H = 294;
const CARD = { vis: 1167, pad: 26, padTop: 14, padBot: 40, capTop: 122, capBot: 174, minH: 266 };
// مناطق البطاقة: الأيقونة | النص | الوقت — تفصلها خطوط مرسومة داخل صورة البطاقة
const ZONE = { left: 360, mid: 861 };

const INK = "#5A3A1A";
const INK_SOFT = "#7A5B33";
const INK_READ = "#9A8567";

/* ---------- أدوات التنسيق ---------- */
function arUnit(n: number, one: string, two: string, few: string, many: string) {
  if (n === 1) return `منذ ${one}`;
  if (n === 2) return `منذ ${two}`;
  if (n >= 3 && n <= 10) return `منذ ${n} ${few}`;
  return `منذ ${n} ${many}`;
}
function timeAgo(dateStr: string | Date) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const min = Math.max(0, Math.floor(diffMs / 60000));
  if (min < 1) return "الآن";
  if (min < 60) return arUnit(min, "دقيقة", "دقيقتين", "دقائق", "دقيقة");
  const hr = Math.floor(min / 60);
  if (hr < 24) return arUnit(hr, "ساعة", "ساعتين", "ساعات", "ساعة");
  const day = Math.floor(hr / 24);
  if (day === 1) return "أمس";
  return arUnit(day, "يوم", "يومين", "أيام", "يوماً");
}
function fmtDate(dateStr: string | Date) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}
// لا يوجد حقل «نوع» في جدول الإشعارات: إشعارات إكمال المهام تُعرف من نصها، وكل ما عداها رسالة إدارية.
const isTask = (n: { title?: string; message?: string }) => /مهمة|المهام|task/i.test(`${n.title ?? ""} ${n.message ?? ""}`);

/* ---------- البطاقة ---------- */
type CardProps = {
  cs: number;
  unread: boolean;
  title: string;
  message: string;
  kind: "task" | "admin";
  ago?: string;
  date?: string;
  onPress?: () => void;
  plain?: boolean; // حالة فارغة (بدون أيقونة مهمة/وقت)
};

function NotificationCard({ cs, unread, title, message, kind, ago, date, onPress, plain }: CardProps) {
  const v = unread ? "unread" : "read";
  const leftW = ZONE.left * cs;
  const midW = (ZONE.mid - ZONE.left) * cs;
  const rightW = (CARD.vis - ZONE.mid) * cs;
  const minH = Math.max(CARD.minH * cs, 104);
  const iconSrc = kind === "task" ? A.task : A.mega;
  const iconW = leftW * 0.8;
  const iconH = iconW * (kind === "task" ? 205 / 285 : 198 / 292);
  const badgeSrc = kind === "task" ? A.check : A.alert;
  const titleSize = Math.max(15, 46 * cs);
  const descSize = Math.max(12.5, 31 * cs);
  const metaSize = Math.max(11, 28 * cs);
  const dateSize = Math.max(12, 30 * cs);
  const dim = unread ? 1 : 0.62;

  const body = (
    <View style={{ width: CARD.vis * cs, marginBottom: 14 }}>
      {/* خلفية البطاقة: ثلاث شرائح (علوية / وسطى مرنة / سفلية) لتتمدد مع النص */}
      <View
        pointerEvents="none"
        style={{ position: "absolute", left: -CARD.pad * cs, right: -CARD.pad * cs, top: -CARD.padTop * cs, bottom: -CARD.padBot * cs }}
      >
        <Image source={A.cardTop[v]} style={{ width: "100%", height: CARD.capTop * cs }} resizeMode="stretch" />
        <Image source={A.cardMid[v]} style={{ flex: 1, width: "100%" }} resizeMode="stretch" />
        <Image source={A.cardBot[v]} style={{ width: "100%", height: CARD.capBot * cs }} resizeMode="stretch" />
      </View>

      <View style={{ minHeight: minH, flexDirection: "row", alignItems: "center", paddingVertical: 26 * cs + 3 }}>
        {/* الأيقونة */}
        <View style={{ width: leftW, alignItems: "center", justifyContent: "center", opacity: dim }}>
          {plain ? (
            <MaterialIcons name="notifications-none" size={Math.max(34, 130 * cs)} color={INK} />
          ) : (
            <Image source={iconSrc} style={{ width: iconW, height: iconH }} resizeMode="contain" />
          )}
        </View>

        {/* العنوان + الوصف */}
        <View style={{ width: midW, paddingLeft: 14 * cs, paddingRight: 16 * cs, paddingVertical: 4 }}>
          <Text
            style={{ color: unread ? INK : INK_READ, fontSize: titleSize, lineHeight: titleSize * 1.4, fontWeight: unread ? "900" : "700", textAlign: "right" }}
          >
            {title}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "flex-start", marginTop: 6 * cs + 2 }}>
            <Text
              style={{ flex: 1, color: unread ? INK_SOFT : INK_READ, fontSize: descSize, lineHeight: descSize * 1.55, fontWeight: "600", textAlign: "right" }}
            >
              {message}
            </Text>
            {!plain && (
              <Image
                source={badgeSrc}
                style={{ width: Math.max(18, 56 * cs), height: Math.max(18, 56 * cs), marginLeft: 6, marginTop: 2, opacity: dim }}
                resizeMode="contain"
              />
            )}
          </View>
        </View>

        {/* الوقت + التاريخ */}
        <View style={{ width: rightW, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 * cs }}>
          {!plain && (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", opacity: dim }}>
                <Image source={A.clock} style={{ width: Math.max(15, 50 * cs), height: Math.max(15, 50 * cs), marginRight: 4 }} resizeMode="contain" />
                <Text style={{ color: unread ? INK : INK_READ, fontSize: metaSize, fontWeight: "800", textAlign: "center", flexShrink: 1 }}>{ago}</Text>
              </View>
              {!!date && (
                <View
                  style={{
                    marginTop: 8,
                    paddingHorizontal: 10 * cs + 4,
                    paddingVertical: 5,
                    borderRadius: 20,
                    backgroundColor: unread ? "rgba(214,162,84,0.28)" : "rgba(150,130,100,0.18)",
                    borderWidth: 1,
                    borderColor: unread ? "rgba(214,162,84,0.45)" : "rgba(150,130,100,0.25)",
                  }}
                >
                  <Text style={{ color: unread ? INK : INK_READ, fontSize: dateSize, fontWeight: "800" }}>{date}</Text>
                </View>
              )}
            </>
          )}
        </View>
      </View>

      {/* علامة «غير مقروء» */}
      {unread && !plain && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: 10 * cs,
            top: -8 * cs - 4,
            width: Math.max(22, 62 * cs),
            height: Math.max(22, 62 * cs),
            shadowColor: "#FF3B30",
            shadowOpacity: 0.7,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 0 },
          }}
        >
          <Image source={A.badgeRed} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        </View>
      )}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? "إشعار جديد: " : "إشعار: "}${title}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      {body}
    </Pressable>
  );
}

/* ---------- الصفحة ---------- */
export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dims = useWindowDimensions();
  const list = trpc.notifications.list.useQuery();
  const utils = trpc.useUtils();
  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => utils.notifications.list.invalidate(),
  });

  const items = list.data || [];
  const unreadCount = items.filter((n: any) => !n.read).length;

  const markAll = () => {
    items.filter((n: any) => !n.read).forEach((n: any) => markRead.mutate({ notificationId: n.id }));
  };
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)" as never);
  };

  /* ---------- مقاييس العرض (عمودي / أفقي) ---------- */
  const winW = dims.width || 360;
  const winH = dims.height || 640;
  const isLandscape = winW > winH;
  const stageW = Math.min(winW, W); // عرض المسرح (الخلفية)
  const scW = stageW / W; // مقياس العرض الكامل (هو المقياس القديم تماماً في الوضع العمودي)
  // في الوضع الأفقي يُحدَّد المقياس بالارتفاع كي لا تأكل اللوحة والبطاقات الشاشة: لوحة ≈ 38% من الارتفاع
  const sc = isLandscape ? Math.min(scW, winH / 980) : scW;
  const colW = W * sc; // عرض عمود المحتوى (اللوحة + البطاقات) ويتوسّط الشاشة
  const colLeft = (stageW - colW) / 2;
  const side = isLandscape ? 10 : 12;
  const cs = (colW - side * 2) / CARD.vis; // مقياس البطاقة
  const headerBottom = HEADER.h * sc;
  const compact = isLandscape;

  // الخلفية تبقى بنسبتها الأصلية على كامل العرض (لا تشويه للحظيرة والطاحونة)
  const bgTopH = BG_TOP_H * scW;
  const bgBotH = BG_BOTTOM_H * scW;

  // أعلى القائمة المرئي (تحت اللوحة): البطاقات تُقصّ هنا تماماً كما كان
  const listTop = Math.round(headerBottom - 6 * sc);
  // على الويب/أندرويد تمتد منطقة التمرير على كامل الشاشة (فيُمكن السحب من أي مكان، حتى فوق اللوحة)
  // ويُغطّي «قناع» بصري نسخة الخلفية فوق listTop. على iOS نبقي التخطيط القديم ليظهر مؤشر السحب للتحديث.
  const fullBleed = Platform.OS !== "ios";
  const scrollTop = fullBleed ? 0 : listTop;

  const badgeText = useMemo(() => (unreadCount > 99 ? "99+" : String(unreadCount)), [unreadCount]);
  const badgeBox = 82 * sc;

  const backSize = compact ? 34 : 42;
  const insetL = Math.max(insets.left || 0, 0);

  const webScrollStyle: any =
    Platform.OS === "web"
      ? { touchAction: "pan-y", overscrollBehaviorY: "contain", WebkitOverflowScrolling: "touch", overflowY: "auto", overflowX: "hidden" }
      : null;

  /** الخلفية: مزرعة كرتونية (سماء + عشب + سياج) — تُرسم مرتين: خلف القائمة، وكقناع فوق منطقة اللوحة */
  const backdrop = (
    <>
      <Image pointerEvents="none" source={A.bgMid} style={{ position: "absolute", left: 0, top: 0, width: stageW, height: winH }} resizeMode="stretch" />
      <Image pointerEvents="none" source={A.bgTop} style={{ position: "absolute", left: 0, top: 0, width: stageW, height: bgTopH }} resizeMode="stretch" />
      <Image pointerEvents="none" source={A.bgBottom} style={{ position: "absolute", left: 0, top: winH - bgBotH, width: stageW, height: bgBotH }} resizeMode="stretch" />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#6E9B12", alignItems: "center" }}>
      <View style={{ width: stageW, height: winH, overflow: "hidden" }}>
        {backdrop}

        {/* القائمة: تتحرك تحت اللوحة الثابتة، وتملك ارتفاعاً صريحاً ليعمل التمرير باللمس دائماً */}
        <ScrollView
          style={[{ position: "absolute", left: 0, top: scrollTop, width: stageW, height: winH - scrollTop }, webScrollStyle]}
          contentContainerStyle={{
            alignItems: "center",
            paddingLeft: colLeft + side,
            paddingRight: colLeft + side,
            paddingTop: fullBleed ? listTop + 10 : 10,
            paddingBottom: Math.max(insets.bottom, 12) + 28,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          scrollEnabled
          bounces
          alwaysBounceVertical
          nestedScrollEnabled
          overScrollMode="always"
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching}
              onRefresh={() => list.refetch()}
              tintColor="#FFFFFF"
              colors={["#E59400"]}
              progressBackgroundColor="#FFF3CF"
              progressViewOffset={fullBleed ? listTop : 0}
            />
          }
        >
          {unreadCount > 0 && (
            <View style={{ width: colW - side * 2, flexDirection: "row", justifyContent: "flex-end", marginBottom: compact ? 8 : 12 }}>
              <Pressable
                onPress={markAll}
                accessibilityRole="button"
                accessibilityLabel="تحديد كل الإشعارات كمقروءة"
                hitSlop={8}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: compact ? 11 : 14,
                  height: compact ? 30 : 38,
                  borderRadius: compact ? 15 : 19,
                  backgroundColor: "#FFF1C4",
                  borderWidth: compact ? 2 : 2.5,
                  borderColor: "#E59400",
                  opacity: pressed ? 0.8 : 1,
                  shadowColor: "#000",
                  shadowOpacity: 0.25,
                  shadowRadius: 4,
                  shadowOffset: { width: 0, height: 2 },
                })}
              >
                <MaterialIcons name="done-all" size={compact ? 16 : 19} color="#B26A00" />
                <Text style={{ color: INK, fontSize: compact ? 12 : 13, fontWeight: "900" }}>تحديد الكل كمقروء</Text>
              </Pressable>
            </View>
          )}

          {list.isLoading ? (
            <View style={{ alignItems: "center", paddingTop: 40 }}>
              <ActivityIndicator color="#FFFFFF" size="large" />
            </View>
          ) : items.length === 0 ? (
            <NotificationCard cs={cs} unread plain kind="admin" title="لا توجد إشعارات" message="سنخبرك هنا بكل جديد يخص حسابك وعملياتك." />
          ) : (
            items.map((item: any) => {
              const unread = !item.read;
              return (
                <NotificationCard
                  key={item.id}
                  cs={cs}
                  unread={unread}
                  kind={isTask(item) ? "task" : "admin"}
                  title={item.title}
                  message={item.message}
                  ago={timeAgo(item.createdAt)}
                  date={fmtDate(item.createdAt)}
                  onPress={() => unread && markRead.mutate({ notificationId: item.id })}
                />
              );
            })
          )}
        </ScrollView>

        {/* قناع الخلفية فوق منطقة اللوحة (يُخفي البطاقات المارّة تحتها كما كان القص سابقاً) — لا يلتقط اللمس */}
        {fullBleed && (
          <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: stageW, height: listTop, overflow: "hidden" }}>
            {backdrop}
          </View>
        )}

        {/* اللوحة الخشبية + الجرس (ثابتة في الأعلى) — لا تلتقط اللمس فلا تمنع السحب */}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: stageW, height: headerBottom }}>
          <Image
            pointerEvents="none"
            source={A.header}
            style={{ position: "absolute", left: colLeft + HEADER.x * sc, top: 0, width: HEADER.w * sc, height: HEADER.h * sc }}
            resizeMode="stretch"
          />
          {unreadCount > 0 && (
            <View
              pointerEvents="none"
              style={{ position: "absolute", left: colLeft + 373 * sc - badgeBox / 2, top: 151 * sc - badgeBox / 2, width: badgeBox, height: badgeBox, alignItems: "center", justifyContent: "center" }}
            >
              <Image source={A.badgeRed} style={{ position: "absolute", width: "100%", height: "100%" }} resizeMode="contain" />
              <Text
                style={{ color: "#FFFFFF", fontSize: Math.max(10, 42 * sc) * (badgeText.length > 2 ? 0.8 : 1), fontWeight: "900", textShadowColor: "rgba(120,0,0,0.6)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } }}
              >
                {badgeText}
              </Text>
            </View>
          )}
        </View>

        {/* زر الرجوع (يبقى الوحيد القابل للضغط فوق منطقة التمرير) */}
        <Pressable
          onPress={goBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          style={({ pressed }) => ({
            position: "absolute",
            left: 10 + (winW <= W ? insetL : 0),
            top: (compact ? 6 : Math.max(insets.top, 8) + 4) + (compact ? Math.min(insets.top, 8) : 0),
            width: backSize,
            height: backSize,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Image source={A.close} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        </Pressable>
      </View>
    </View>
  );
}
