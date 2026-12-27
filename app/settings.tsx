import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SoundSettingsPanel } from "@/components/sound-settings";

/**
 * صفحة الإعدادات (تصميم المزرعة).
 * كل العناصر مقصوصة من صورة التصميم ومحفوظة في assets/settings، وتُركّب كمكونات منفصلة.
 * الإحداثيات بمقياس عرض التصميم (1024) وتُكبَّر أو تُصغَّر حسب الشاشة.
 */
const A = {
  bgTop: require("../assets/settings/bg_top.jpg"),
  bgBottom: require("../assets/settings/bg_bottom.png"),
  chain: require("../assets/settings/chain.png"),
  title: require("../assets/settings/title.png"),
  back: require("../assets/settings/back.png"),
  arrow: require("../assets/settings/arrow.png"),
};

type Box = [x: number, y: number, w: number, h: number];
type Option = {
  label: string;
  route: Href;
  plank: ImageSourcePropType;
  icon: ImageSourcePropType;
  text: ImageSourcePropType;
  box: Box;
  iconBox: Box;
  textBox: Box;
  arrowY: number;
};

const OPTIONS: Option[] = [
  {
    label: "تغيير كلمة المرور",
    route: "/change-password",
    plank: require("../assets/settings/plank1.png"),
    icon: require("../assets/settings/lock.png"),
    text: require("../assets/settings/label1.png"),
    box: [14, 606, 993, 228],
    iconBox: [138, 651, 125, 148],
    textBox: [324, 700, 417, 74],
    arrowY: 683,
  },
  {
    label: "الإشعارات",
    route: "/notifications",
    plank: require("../assets/settings/plank2.png"),
    icon: require("../assets/settings/bell.png"),
    text: require("../assets/settings/label2.png"),
    box: [12, 848, 995, 242],
    iconBox: [136, 906, 171, 154],
    textBox: [409, 955, 265, 80],
    arrowY: 937,
  },
];

const W = 1024;
const CONTENT_H = 1110;

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // عرض اللوحة: محدود على الأجهزة اللوحية/الويب وعلى الشاشات القصيرة
  const stageW = Math.min(width, 560, Math.max(320, (height * W) / 1200));
  const k = stageW / W;
  const top = Math.max(0, insets.top - 30 * k);
  // الخلفية تملأ عرض العمود المعروض
  const bgW = Math.min(width, 700);

  const at = ([x, y, w, h]: Box, origin: Box = [0, 0, 0, 0]) => ({
    position: "absolute" as const,
    left: (x - origin[0]) * k,
    top: (y - origin[1]) * k,
    width: w * k,
    height: h * k,
  });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/menu" as Href));

  return (
    <View style={s.root}>
      <View style={[s.scene, { width: bgW }]} pointerEvents="none">
        <Image source={A.bgTop} style={{ position: "absolute", top: 0, width: bgW, height: (bgW * 2040) / W }} />
        <Image source={A.bgBottom} style={{ position: "absolute", bottom: 0, width: bgW, height: (bgW * 456) / W }} />
      </View>

      <ScrollView
        style={s.scroll}
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ alignItems: "center", paddingTop: top, paddingBottom: insets.bottom + 16 }}
      >
        <View style={{ width: stageW, height: CONTENT_H * k }}>
          {/* امتداد السلاسل حتى حافة الشاشة خلف شريط الحالة */}
          {top > 0 &&
            [262, 737].map((x) => (
              <Image key={x} source={A.chain} resizeMode="stretch" style={{ position: "absolute", left: x * k, top: -top, width: 42 * k, height: top + 1 }} />
            ))}
          <Image source={A.title} style={at([175, 0, 689, 308])} accessibilityRole="header" accessibilityLabel="الإعدادات" accessible />

          <Pressable
            onPress={goBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            style={({ pressed }) => [at([26, 131, 147, 149]), pressed && s.pressed]}
          >
            <Image source={A.back} style={s.fill} />
          </Pressable>

          {OPTIONS.map((o) => (
            <Pressable
              key={o.label}
              onPress={() => router.push(o.route)}
              accessibilityRole="button"
              accessibilityLabel={o.label}
              style={({ pressed }) => [at(o.box), pressed && s.pressed]}
            >
              <Image source={o.plank} style={s.fill} />
              <Image source={o.icon} style={at(o.iconBox, o.box)} />
              <Image source={o.text} style={at(o.textBox, o.box)} />
              <Image source={A.arrow} style={at([804, o.arrowY, 109, 109], o.box)} />
            </Pressable>
          ))}
        </View>
        <SoundSettingsPanel width={stageW} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#6FA91F", overflow: "hidden" },
  scene: { position: "absolute", top: 0, bottom: 0, alignSelf: "center", overflow: "hidden" },
  scroll: { flex: 1 },
  fill: { width: "100%", height: "100%" },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
});
