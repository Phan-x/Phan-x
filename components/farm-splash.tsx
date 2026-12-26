import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Platform, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";

// شاشة البداية: كل عنصر صورة مستقلة من assets/farm/splash
const ART = {
  background: require("../assets/farm/splash/background.jpg"),
  icon: require("../assets/farm/splash/icon.png"),
  logo: require("../assets/farm/splash/logo.png"),
  glow: require("../assets/farm/splash/loader_glow.png"),
  loader: require("../assets/farm/splash/loader.png"),
  sprout: require("../assets/farm/splash/sprout.png"),
};

const BG_W = 1180;
const BG_H = 2333;
const MIN_VISIBLE_MS = 2500; // أقل مدة تظهر فيها الشاشة
const MAX_WAIT_MS = 6000; // لا تنتظر الصور أكثر من ذلك على الشبكات البطيئة
const nativeDriver = Platform.OS !== "web";

export function FarmSplash() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [minElapsed, setMinElapsed] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);
  const [done, setDone] = useState(false);
  const loaded = useRef(new Set<string>());
  const spin = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: nativeDriver }));
    loop.start();
    const min = setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS);
    const max = setTimeout(() => setImagesReady(true), MAX_WAIT_MS);
    return () => {
      loop.stop();
      clearTimeout(min);
      clearTimeout(max);
    };
  }, [spin]);

  useEffect(() => {
    if (!minElapsed || !imagesReady) return;
    Animated.timing(opacity, { toValue: 0, duration: 350, useNativeDriver: nativeDriver }).start(() => setDone(true));
  }, [minElapsed, imagesReady, opacity]);

  const onImage = useCallback((key: string) => () => {
    loaded.current.add(key);
    if (loaded.current.size === Object.keys(ART).length) setImagesReady(true);
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  if (done) return null;

  const { w, h } = size;
  // الخلفية تغطي الشاشة وتثبت من الأسفل، والعناصر تتقلص لتناسب العرض والارتفاع
  const cover = Math.max(w / BG_W, h / BG_H);
  const s = Math.min(w / 900, h / 1380);
  const img = (key: keyof typeof ART, width: number, height: number) => (
    <Image source={ART[key]} fadeDuration={0} resizeMode="contain" onLoad={onImage(key)} onError={onImage(key)} style={{ width: width * s, height: height * s }} />
  );
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <Animated.View onLayout={onLayout} style={[styles.root, { opacity }]} accessibilityViewIsModal>
      {w > 0 ? (
        <>
          <Image source={ART.background} fadeDuration={0} resizeMode="stretch" onLoad={onImage("background")} onError={onImage("background")} style={{ position: "absolute", left: (w - BG_W * cover) / 2, top: h - BG_H * cover, width: BG_W * cover, height: BG_H * cover }} />
          <View style={styles.content}>
            {img("icon", 446, 439)}
            <View style={{ marginTop: 8 * s }}>{img("logo", 727, 383)}</View>
            <View style={{ marginTop: 6 * s, width: 250 * s, height: 250 * s, alignItems: "center", justifyContent: "center" }}>
              <View style={styles.center}>{img("glow", 320, 320)}</View>
              <Animated.View style={{ transform: [{ rotate }] }}>{img("loader", 212, 212)}</Animated.View>
            </View>
            <View accessibilityRole="progressbar" accessibilityLabel="جاري التحميل" style={[styles.pill, { marginTop: 10 * s, height: 112 * s, borderRadius: 34 * s, paddingHorizontal: 42 * s, gap: 22 * s }]}>
              {img("sprout", 63, 56)}
              <Text allowFontScaling={false} style={[styles.text, { fontSize: 37 * s }]}>جاري التحميل... يرجى الانتظار</Text>
            </View>
          </View>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 10000, elevation: 10000, backgroundColor: "#0b93f3", overflow: "hidden" },
  content: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  // direction ثابت: الورقة يسار النص كما في التصميم، حتى لو كان الجهاز RTL
  pill: { direction: "ltr", flexDirection: "row", alignItems: "center", backgroundColor: "rgba(30,52,6,0.94)" },
  text: { color: "#FFF8E6", fontWeight: "700", writingDirection: "rtl" },
});
