import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Image, Platform, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";

export type ToastKind = "success" | "error" | "info";
export type GameToast = { id: number; kind: ToastKind; text: string; icon?: ImageSourcePropType; emoji?: string; count: number };

const LIFETIME = 2500;
const MAX_VISIBLE = 3;
const NATIVE = Platform.OS !== "web";
const EMOJI: Record<ToastKind, string> = { success: "✅", error: "⚠️", info: "💡" };

/** طابور الإشعارات: ثلاثة كحد أقصى، والرسالة المكررة تزيد العدّاد بدل أن تتكرر */
export function useGameToasts() {
  const [toasts, setToasts] = useState<GameToast[]>([]);
  const nextId = useRef(1);
  const show = useCallback((text: string, kind: ToastKind = "success", look?: { icon?: ImageSourcePropType; emoji?: string }) => {
    const id = nextId.current++;
    setToasts((list) => {
      const same = list.find((t) => t.text === text && t.kind === kind);
      if (same) return list.map((t) => (t === same ? { ...t, count: t.count + 1 } : t));
      return [...list, { id, kind, text, count: 1, ...look }].slice(-MAX_VISIBLE);
    });
  }, []);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  return { toasts, show, dismiss };
}

function ToastItem({ toast, onDone }: { toast: GameToast; onDone: (id: number) => void }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: NATIVE }).start();
    let remove: ReturnType<typeof setTimeout> | undefined;
    const hide = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 260, useNativeDriver: NATIVE }).start();
      remove = setTimeout(() => onDone(toast.id), 270);
    }, LIFETIME);
    return () => { clearTimeout(hide); if (remove) clearTimeout(remove); };
  }, [anim, toast.id, toast.count, onDone]);

  const error = toast.kind === "error";
  return (
    <Animated.View
      style={[s.toast, error && s.toastError, { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }]}
    >
      <View style={[s.badge, error && s.badgeError]}>
        {toast.icon ? <Image source={toast.icon} style={s.icon} resizeMode="contain" /> : <Text style={s.emoji}>{toast.emoji ?? EMOJI[toast.kind]}</Text>}
      </View>
      <Text style={[s.text, error && s.textError]} numberOfLines={3}>{toast.text}</Text>
      {toast.count > 1 ? <Text style={s.count}>×{toast.count}</Text> : null}
    </Animated.View>
  );
}

/** لا يلتقط أي لمسة: اللعب يستمر تحته */
export function GameToasts({ toasts, onDone, top }: { toasts: GameToast[]; onDone: (id: number) => void; top: number }) {
  return (
    <View pointerEvents="none" style={[s.stack, { top }]}>
      {toasts.map((t) => <ToastItem key={t.id} toast={t} onDone={onDone} />)}
    </View>
  );
}

const s = StyleSheet.create({
  stack: { position: "absolute", left: 0, right: 0, alignItems: "center", gap: 6, zIndex: 99999, elevation: 30 },
  toast: {
    flexDirection: "row-reverse", alignItems: "center", gap: 8, maxWidth: 320,
    backgroundColor: "#FFF3D6", borderColor: "#D9A03F", borderWidth: 2, borderRadius: 22,
    paddingVertical: 4, paddingRight: 5, paddingLeft: 14,
    boxShadow: "0px 3px 8px rgba(60,35,5,0.28)",
  },
  toastError: { backgroundColor: "#FFF0E6", borderColor: "#D9603F" },
  badge: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#DDF2C4", borderColor: "#5FA532", borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  badgeError: { backgroundColor: "#FFE0D5", borderColor: "#D9603F" },
  icon: { width: 26, height: 26 },
  emoji: { fontSize: 17 },
  text: { flexShrink: 1, color: "#3F6B1F", fontSize: 14, fontWeight: "900", textAlign: "right", writingDirection: "rtl" },
  textError: { color: "#8E2F18" },
  count: { color: "#A9721B", fontSize: 13, fontWeight: "900" },
});
