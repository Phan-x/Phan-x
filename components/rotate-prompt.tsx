/**
 * نافذة "دوّر جوالك للوضع الأفقي".
 * كل عنصر صورة مستقلة من assets/farm/rotate، والنصوص نصوص حقيقية (RTL).
 * الإحداثيات بوحدات التصميم المرجعي (834×1885) وتُضرب بمقياس واحد k ليتناسب مع أي شاشة.
 */
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

const ART = {
  frame: require("../assets/farm/rotate/frame.png"),
  farmer: require("../assets/farm/rotate/farmer.png"),
  cow: require("../assets/farm/rotate/cow.png"),
  chicken: require("../assets/farm/rotate/chicken.png"),
  phone: require("../assets/farm/rotate/phone.png"),
  button: require("../assets/farm/rotate/button.png"),
  leafBig: require("../assets/farm/rotate/leaf_big.png"),
  leafSide: require("../assets/farm/rotate/leaf_side.png"),
  leafTuft: require("../assets/farm/rotate/leaf_tuft.png"),
  arrowLeft: require("../assets/farm/rotate/arrow_left.png"),
  arrowRight: require("../assets/farm/rotate/arrow_right.png"),
};

// صندوق النافذة داخل التصميم المرجعي
const X0 = 35, Y0 = 398, W = 766, H = 987;
const native = Platform.OS !== "web";

/** حلقة ذهاب/إياب 0→1→0 تعمل على خيط الواجهة الأصلي (لا تؤثر على الأداء). */
function useLoop(duration: number, on: boolean, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) { v.setValue(0); return; }
    const step = (toValue: number) => Animated.timing(v, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    const t = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(t); loop.stop(); };
  }, [v, duration, on, delay]);
  return v;
}

type Props = { onStart: () => void; onContinue: () => void; hint?: string | null };

export function RotatePrompt({ onStart, onContinue, hint }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [motion, setMotion] = useState(true);
  const enter = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((r) => setMotion(!r)).catch(() => {});
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 55, useNativeDriver: native }).start();
  }, [enter]);

  // الهاتف: يبقى أفقياً، ثم يريك الحركة: عمودي → أفقي
  useEffect(() => {
    if (!motion) return;
    const t = (toValue: number, duration: number, delay = 0) => Animated.timing(turn, { toValue, duration, delay, easing: Easing.inOut(Easing.cubic), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([t(1, 450, 2400), t(0, 800, 500)]));
    loop.start();
    return () => loop.stop();
  }, [motion, turn]);

  const farmer = useLoop(1400, motion);
  const cow = useLoop(1700, motion, 300);
  const hen = useLoop(900, motion, 150);
  const pulse = useLoop(850, motion);
  const leaves = useLoop(2200, motion);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const k = Math.min((size.w * 0.95) / W, (size.h * 0.97) / H, 0.75);
  const box = (x: number, y: number, w: number, h: number) => ({ position: "absolute" as const, left: (x - X0) * k, top: (y - Y0) * k, width: w * k, height: h * k });
  const fill = { width: "100%" as const, height: "100%" as const };
  const img = (src: number) => <Image source={src} fadeDuration={0} resizeMode="stretch" style={fill} />;
  const bob = (v: Animated.Value, dy: number, deg: number) => [
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -dy * k] }) },
    { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${deg}deg`] }) },
  ];
  const sway = (deg: number) => ({ transform: [{ rotate: leaves.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${deg}deg`] }) }] });

  /** سطر عربي متمركز؛ outline يرسم حدوداً حول الحروف. */
  const line = (y: number, fs: number, color: string, text: string, extra?: TextStyle, outline?: string) => {
    const st: TextStyle = { position: "absolute", left: 0, right: 0, textAlign: "center", writingDirection: "rtl", includeFontPadding: false, fontWeight: "900", fontSize: fs * k, lineHeight: fs * k * 1.7, color, ...extra };
    const d = 3.2 * k;
    const ring = outline ? [[-d, 0], [d, 0], [0, -d], [0, d], [-d, -d], [d, -d], [-d, d], [d, d], [0, d * 2.2]] : [];
    return (
      <View pointerEvents="none" style={{ position: "absolute", left: 0, width: W * k, top: (y - Y0) * k - (fs * k * 1.7) / 2, height: fs * k * 1.7 }}>
        {ring.map(([dx, dy], i) => (
          <Text key={i} allowFontScaling={false} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no" style={[st, { color: outline, transform: [{ translateX: dx }, { translateY: dy }] }]}>{text}</Text>
        ))}
        <Text allowFontScaling={false} numberOfLines={1} style={st}>{text}</Text>
      </View>
    );
  };

  return (
    <View style={s.root} onLayout={onLayout} accessibilityViewIsModal>
      {/* تعتيم: المزرعة تبقى ظاهرة خلف النافذة، والأطراف أغمق قليلاً */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="dim" cx="50%" cy="46%" rx="75%" ry="65%">
              <Stop offset="0" stopColor="#1c2400" stopOpacity="0.40" />
              <Stop offset="1" stopColor="#070a00" stopOpacity="0.76" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#dim)" />
        </Svg>
      </View>

      {size.w > 0 ? (
        <Animated.View style={{ width: W * k, height: H * k, direction: "ltr", opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
          <Animated.View style={[box(35, 650, 110, 130), sway(-4)]}>{img(ART.leafBig)}</Animated.View>
          <View style={[box(691, 660, 110, 130), { transform: [{ scaleX: -1 }] }]}><Animated.View style={[fill, sway(-4)]}>{img(ART.leafBig)}</Animated.View></View>
          <View style={box(35, 740, 766, 645)}>{img(ART.frame)}</View>
          <View style={box(34, 778, 64, 124)}>{img(ART.leafSide)}</View>
          <View style={[box(742, 782, 64, 124), { transform: [{ scaleX: -1 }] }]}>{img(ART.leafSide)}</View>

          {/* الشخصيات فوق اللوح (اليدان والأقدام تستند على حافته) */}
          <Animated.View style={[box(109, 520, 199.7, 238.7), { transform: bob(cow, 6, -1.5) }]}>{img(ART.cow)}</Animated.View>
          <Animated.View style={[box(582.7, 552.7, 162, 209.7), { transform: bob(hen, 7, 2.5) }]}>{img(ART.chicken)}</Animated.View>
          <Animated.View style={[box(279.7, 401.7, 310.7, 365), { transform: bob(farmer, 5, 0.8) }]}>{img(ART.farmer)}</Animated.View>

          {line(820, 50, "#FFF3CF", "دوّر جوالك للوضع الأفقي", undefined, "#6A2F05")}
          {line(936, 33, "#4A2306", "المزرعة مصممة للعب بالعرض")}

          <Animated.View style={[box(312, 987, 229, 125), { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-90deg"] }) }, { scale: turn.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }] }]}>{img(ART.phone)}</Animated.View>
          <Animated.View style={[box(243, 1002, 52, 102), { transform: [{ translateX: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -7 * k] }) }] }]}>{img(ART.arrowLeft)}</Animated.View>
          <Animated.View style={[box(558, 998, 52, 102), { transform: [{ translateX: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 7 * k] }) }] }]}>{img(ART.arrowRight)}</Animated.View>

          <Animated.View style={[box(130, 1143, 578, 120), { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }] }]}>
            <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel="ابدأ اللعب بالعرض (ملء الشاشة)" style={({ pressed }) => [fill, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
              {img(ART.button)}
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.center, { paddingBottom: 8 * k }]}>
                <Text allowFontScaling={false} numberOfLines={1} style={[s.btnText, { fontSize: 33 * k, lineHeight: 56 * k }]}>ابدأ اللعب بالعرض (ملء الشاشة)</Text>
              </View>
            </Pressable>
          </Animated.View>
          <View pointerEvents="none" style={box(32, 1146, 108, 112)}>{img(ART.leafTuft)}</View>
          <View pointerEvents="none" style={[box(694, 1140, 108, 112), { transform: [{ scaleX: -1 }] }]}>{img(ART.leafTuft)}</View>

          <Pressable onPress={onContinue} accessibilityRole="button" style={({ pressed }) => [box(230, 1292, 376, 56), s.center, { opacity: pressed ? 0.6 : 1 }]}>
            <Text allowFontScaling={false} numberOfLines={1} style={[s.link, { fontSize: 28 * k, lineHeight: 48 * k }]}>المتابعة بالوضع العمودي</Text>
          </Pressable>

          {hint ? <View style={[box(60, 1380, 716, 60), s.center]}><Text allowFontScaling={false} style={[s.hint, { fontSize: Math.max(11, 24 * k) }]}>{hint}</Text></View> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", zIndex: 999999, elevation: 30, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  btnText: { color: "#FFFCEB", fontWeight: "900", writingDirection: "rtl", textAlign: "center", includeFontPadding: false, textShadowColor: "#1D5E00", textShadowRadius: 2, textShadowOffset: { width: 0, height: 2 } },
  link: { color: "#FFD873", fontWeight: "700", writingDirection: "rtl", textDecorationLine: "underline" },
  hint: { color: "#FFF3CF", fontWeight: "800", writingDirection: "rtl", textAlign: "center", backgroundColor: "rgba(40,20,0,0.85)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
});
