/**
 * كاميرا العالم: العالم View كبير بحجمه الحقيقي، والشاشة نافذة تتحرك فوقه.
 * سحب في كل الاتجاهات + تكبير بإصبعين، والحركة تُنفَّذ على خيط الواجهة (بلا إعادة رسم React).
 */
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDecay, withTiming } from "react-native-reanimated";

const MAX_ZOOM = 2.2;
function clamp(v: number, min: number, max: number) {
  "worklet";
  return Math.min(max, Math.max(min, v));
}

export type CameraHandle = {
  /** مركز الشاشة الحالي بإحداثيات العالم المعروض (قبل التكبير). */
  center(): { x: number; y: number };
  /** العودة إلى المزرعة الرئيسية. */
  home(): void;
};
type Props = {
  viewW: number; viewH: number; worldW: number; worldH: number;
  /** نقطة البداية كنسبة من العالم (0..1). */
  homeX: number; homeY: number;
  children: React.ReactNode;
};

export const WorldCamera = forwardRef<CameraHandle, Props>(function WorldCamera({ viewW, viewH, worldW, worldH, homeX, homeY, children }, ref) {
  const tx = useSharedValue(viewW / 2 - homeX * worldW);
  const ty = useSharedValue(viewH / 2 - homeY * worldH);
  const zoom = useSharedValue(1);
  // أصغر تكبير: العالم يملأ الشاشة دائماً (لا فراغ خارج الحدود)
  const minZoom = Math.max(viewW / worldW, viewH / worldH);
  const prev = useRef<{ vw: number; vh: number; ww: number; wh: number } | null>(null);

  // عند تغيّر حجم الشاشة (تدوير الجوال) نحافظ على نفس المكان من العالم
  useEffect(() => {
    // على الويب تُخفى المزرعة عند فتح صفحة أخرى فيصبح قياسها 0، والقسمة 0/0 تُفسد موضع الكاميرا (NaN) فتتجمّد الخريطة.
    // نتجاهل القياس الصفري ونحتفظ بآخر موضع صحيح.
    if (!(viewW > 0 && viewH > 0 && worldW > 0 && worldH > 0)) return;
    const p = prev.current;
    const z0 = zoom.get();
    const fx = p ? (p.vw / 2 - tx.get()) / (p.ww * z0) : homeX;
    const fy = p ? (p.vh / 2 - ty.get()) / (p.wh * z0) : homeY;
    const z = clamp(z0, minZoom, MAX_ZOOM);
    cancelAnimation(tx); cancelAnimation(ty);
    zoom.set(z);
    tx.set(clamp(viewW / 2 - fx * worldW * z, viewW - worldW * z, 0));
    ty.set(clamp(viewH / 2 - fy * worldH * z, viewH - worldH * z, 0));
    prev.current = { vw: viewW, vh: viewH, ww: worldW, wh: worldH };
  }, [viewW, viewH, worldW, worldH, minZoom, homeX, homeY, tx, ty, zoom]);

  useImperativeHandle(ref, () => ({
    center: () => ({ x: (viewW / 2 - tx.get()) / zoom.get(), y: (viewH / 2 - ty.get()) / zoom.get() }),
    home: () => {
      const z = Math.max(1, minZoom);
      zoom.set(withTiming(z));
      tx.set(withTiming(clamp(viewW / 2 - homeX * worldW * z, viewW - worldW * z, 0)));
      ty.set(withTiming(clamp(viewH / 2 - homeY * worldH * z, viewH - worldH * z, 0)));
    },
  }), [viewW, viewH, worldW, worldH, minZoom, homeX, homeY, tx, ty, zoom]);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .minDistance(8) // اللمسة القصيرة تبقى ضغطة على الحيوان أو الحظيرة
      .averageTouches(true)
      .onStart(() => { cancelAnimation(tx); cancelAnimation(ty); cancelAnimation(zoom); })
      .onChange((e) => {
        const z = zoom.get();
        tx.set(clamp(tx.get() + e.changeX, viewW - worldW * z, 0));
        ty.set(clamp(ty.get() + e.changeY, viewH - worldH * z, 0));
      })
      .onEnd((e) => {
        const z = zoom.get();
        tx.set(withDecay({ velocity: e.velocityX, clamp: [viewW - worldW * z, 0] }));
        ty.set(withDecay({ velocity: e.velocityY, clamp: [viewH - worldH * z, 0] }));
      });
    const pinch = Gesture.Pinch()
      .onStart(() => { cancelAnimation(tx); cancelAnimation(ty); cancelAnimation(zoom); })
      .onChange((e) => {
        const z0 = zoom.get();
        const z = clamp(z0 * e.scaleChange, minZoom, MAX_ZOOM);
        const f = z / z0;
        zoom.set(z);
        // يبقى ما بين الإصبعين ثابتاً أثناء التكبير
        tx.set(clamp(e.focalX - (e.focalX - tx.get()) * f, viewW - worldW * z, 0));
        ty.set(clamp(e.focalY - (e.focalY - ty.get()) * f, viewH - worldH * z, 0));
      });
    return Gesture.Simultaneous(pan, pinch);
  }, [viewW, viewH, worldW, worldH, minZoom, tx, ty, zoom]);

  // الويب: عجلة الفأرة للتكبير، ومنع "الضغطة" التي تلي السحب بالفأرة
  const host = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = host.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    let sx = 0, sy = 0, moved = false;
    const down = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; moved = false; };
    const move = (e: PointerEvent) => { if (e.buttons && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) moved = true; };
    const click = (e: Event) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const fx = e.clientX - r.left, fy = e.clientY - r.top;
      const z0 = zoom.get(), z = clamp(z0 * Math.exp(-e.deltaY * 0.0015), minZoom, MAX_ZOOM);
      zoom.set(z);
      tx.set(clamp(fx - (fx - tx.get()) * (z / z0), viewW - worldW * z, 0));
      ty.set(clamp(fy - (fy - ty.get()) * (z / z0), viewH - worldH * z, 0));
    };
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move, true);
    el.addEventListener("click", click, true);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointermove", move, true);
      el.removeEventListener("click", click, true);
      el.removeEventListener("wheel", wheel);
    };
  }, [viewW, viewH, worldW, worldH, minZoom, tx, ty, zoom]);

  const worldStyle = useAnimatedStyle(() => {
    const z = zoom.get();
    // التكبير في React Native يتم حول المركز، فنعوّض الإزاحة
    return { transform: [{ translateX: tx.get() - (worldW * (1 - z)) / 2 }, { translateY: ty.get() - (worldH * (1 - z)) / 2 }, { scale: z }] };
  }, [worldW, worldH]);

  return (
    <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
      <View ref={host} collapsable={false} style={s.viewport}>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: worldW, height: worldH }, worldStyle]}>
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
});

const s = StyleSheet.create({
  viewport: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden", direction: "ltr" },
});
