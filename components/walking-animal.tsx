/**
 * حيوان يمشي داخل حدود حظيرته. الصور ثابتة، لذلك تُحاكى حركة المشي بتقسيم الصورة:
 * الجسم يقفز قفزتين لكل خطوة ويميل قليلاً، وشريحتا الأرجل (الأمامية والخلفية) تتأرجحان بعكس بعضهما
 * من نقطة ارتكاز عند أعلى الساق. يلتفت الحيوان حسب اتجاه سيره ولا يخرج من السياج.
 */
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, Pressable, View } from "react-native";
import { animalSource } from "@/components/farm-art";

const LEG_START: Record<string, number> = { chicken: 0.84, sheep: 0.8, goat: 0.76, cow: 0.8, pig: 0.82 };
const RANGE: Record<string, number> = { chicken: 48, sheep: 62, goat: 55, cow: 70, pig: 60 };   // نصف قطر التجوال (إحداثيات العالم)
const SPEED: Record<string, number> = { chicken: 30, sheep: 20, goat: 24, cow: 16, pig: 20 };    // سرعة المشي (عالم/ثانية)
const SWING: Record<string, number> = { chicken: 24, sheep: 15, goat: 17, cow: 13, pig: 15 };    // زاوية تأرجح الرِجل بالدرجات

export function inPoly(x: number, y: number, p: number[][]) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

type Props = {
  type: string;
  w: number;          // عرض الصورة بالبكسل بعد التصغير
  h: number;          // ارتفاعها
  sc: number;         // مقياس العالم
  home: number[];     // موضع القدمين الأصلي (إحداثيات العالم)
  area: number[][];   // المضلّع المسموح بالمشي داخله (إحداثيات العالم)
  seed: number;
  onPress?: () => void;
  children?: React.ReactNode;
};

export function WalkingAnimal({ type, w, h, sc, home, area, seed, onPress, children }: Props) {
  const px = useRef(new Animated.Value(0)).current;
  const py = useRef(new Animated.Value(0)).current;
  const dir = useRef(new Animated.Value(1)).current;
  const phase = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    let timer: any;
    let loop: Animated.CompositeAnimation | null = null;
    let cur = { x: 0, y: 0 };               // الإزاحة الحالية عن الموضع الأصلي (عالم)
    let rnd = seed * 9301 + 49297;           // مولّد عشوائي بسيط ثابت لكل حيوان
    const rand = () => { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; };
    const R = RANGE[type] ?? 50;
    const halfW = (w / sc) * 0.3;

    const inside = (x: number, y: number) => {
      const fy = y + 14;                     // هامش من السياج السفلي
      return inPoly(x, fy, area) && inPoly(x - halfW, fy, area) && inPoly(x + halfW, fy, area) && inPoly(x, y - 6, area);
    };
    const pick = () => {
      for (let k = 0; k < 14; k++) {
        const tx = home[0] + (rand() * 2 - 1) * R, ty = home[1] + (rand() * 2 - 1) * R * 0.6;
        if (inside(tx, ty) && Math.hypot(tx - home[0] - cur.x, ty - home[1] - cur.y) > 18) return { x: tx - home[0], y: ty - home[1] };
      }
      return null;
    };
    const next = () => {
      if (!alive) return;
      const t = pick();
      if (!t) { timer = setTimeout(next, 1500); return; }
      const dist = Math.hypot(t.x - cur.x, t.y - cur.y);
      const ms = (dist / (SPEED[type] ?? 20)) * 1000;
      dir.setValue(t.x - cur.x > 0 ? -1 : 1);                  // الصور تنظر لليسار
      phase.setValue(0);
      loop = Animated.loop(Animated.timing(phase, { toValue: 1, duration: 520, easing: Easing.linear, useNativeDriver: true }));
      loop.start();
      Animated.parallel([
        Animated.timing(px, { toValue: t.x * sc, duration: ms, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(py, { toValue: t.y * sc, duration: ms, easing: Easing.linear, useNativeDriver: true }),
      ]).start(({ finished }) => {
        loop?.stop(); phase.setValue(0);
        if (!finished || !alive) return;
        cur = t;
        timer = setTimeout(next, 700 + rand() * 2600);         // وقفة قصيرة ثم خطوة جديدة
      });
    };
    px.setValue(0); py.setValue(0);
    timer = setTimeout(next, rand() * 2200);
    return () => { alive = false; clearTimeout(timer); loop?.stop(); px.stopAnimation(); py.stopAnimation(); };
  }, [sc, type, seed]);

  const src = animalSource(type);
  const ls = LEG_START[type] ?? 0.8;
  const legTop = h * (ls - 0.04);
  const legH = h - legTop;
  const pv = h * 0.04 - legH / 2;            // ارتكاز التأرجح عند أعلى الساق
  const sw = SWING[type] ?? 15;
  const rotA = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${-sw}deg`, `${sw}deg`, `${-sw}deg`] });
  const rotB = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${sw}deg`, `${-sw}deg`, `${sw}deg`] });
  const bob = phase.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -h * 0.035, 0, -h * 0.035, 0] });
  const tilt = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-2deg", "2deg", "-2deg"] });

  const leg = (half: 0 | 1, rot: any) => (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: half * (w / 2), top: legTop, width: w / 2, height: legH, overflow: "hidden", transform: [{ translateY: pv }, { rotate: rot }, { translateY: -pv }] }}>
      <Image source={src} resizeMode="stretch" style={{ position: "absolute", left: -half * (w / 2), top: -legTop, width: w, height: h }} />
    </Animated.View>
  );

  return (
    <Animated.View style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: [{ translateX: px }, { translateY: py }] }}>
      <Pressable onPress={onPress} style={{ flex: 1 }}>
        <Animated.View style={{ flex: 1, transform: [{ translateY: bob }, { scaleX: dir }, { rotate: tilt }] }}>
          {leg(0, rotA)}
          {leg(1, rotB)}
          <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: w, height: h * ls, overflow: "hidden" }}>
            <Image source={src} resizeMode="stretch" style={{ width: w, height: h }} />
          </View>
        </Animated.View>
      </Pressable>
      {children}
    </Animated.View>
  );
}
