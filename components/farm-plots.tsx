import React from "react";
import { Image, Pressable, Text, View } from "react-native";

/** أراضي المزرعة على الخريطة الكبيرة + أزرار البذور والحصاد.
 *  كل أرض مستقلة: موقعها ونوع محصولها ووقت زراعتها ونضجها تأتي من قاعدة البيانات (farm_plots). */

export type CropKey = "wheat" | "corn" | "tomato" | "potato" | "lettuce";
export const CROP_KEYS: CropKey[] = ["wheat", "corn", "tomato", "potato", "lettuce"];
export const CROP_AR: Record<CropKey, string> = { wheat: "قمح", corn: "ذرة", tomato: "طماطم", potato: "بطاطا", lettuce: "خس" };
export const CROP_ICON: Record<CropKey, any> = {
  wheat: require("../assets/farm/storage/wheat.png"),
  corn: require("../assets/farm/storage/corn.png"),
  tomato: require("../assets/farm/storage/tomato.png"),
  potato: require("../assets/farm/storage/potato.png"),
  lettuce: require("../assets/farm/storage/lettuce.png"),
};
export const ICON_SEEDS = require("../assets/farm/plots/icon_seeds.png");
export const ICON_SICKLE = require("../assets/farm/plots/icon_sickle.png");

const SOIL = require("../assets/farm/plots/soil.png");
const ART: Record<CropKey, any[]> = {
  wheat: [require("../assets/farm/plots/wheat_0.png"), require("../assets/farm/plots/wheat_1.png"), require("../assets/farm/plots/wheat_2.png"), require("../assets/farm/plots/wheat_3.png"), require("../assets/farm/plots/wheat_4.png")],
  corn: [require("../assets/farm/plots/corn_0.png"), require("../assets/farm/plots/corn_1.png"), require("../assets/farm/plots/corn_2.png"), require("../assets/farm/plots/corn_3.png"), require("../assets/farm/plots/corn_4.png")],
  tomato: [require("../assets/farm/plots/tomato_0.png"), require("../assets/farm/plots/tomato_1.png"), require("../assets/farm/plots/tomato_2.png"), require("../assets/farm/plots/tomato_3.png"), require("../assets/farm/plots/tomato_4.png")],
  potato: [require("../assets/farm/plots/potato_0.png"), require("../assets/farm/plots/potato_1.png"), require("../assets/farm/plots/potato_2.png"), require("../assets/farm/plots/potato_3.png"), require("../assets/farm/plots/potato_4.png")],
  lettuce: [require("../assets/farm/plots/lettuce_0.png"), require("../assets/farm/plots/lettuce_1.png"), require("../assets/farm/plots/lettuce_2.png"), require("../assets/farm/plots/lettuce_3.png"), require("../assets/farm/plots/lettuce_4.png")],
};

/** أبعاد صورة الأرض (بكسل) ونقطة مركز المعين داخلها */
const IMG_W = 389, IMG_H = 264, CX = 189, CY = 154;
/** مقياس الأرض على الخريطة (بوحدات إحداثيات العالم) */
const K = 0.78;

export type PlotData = {
  id: number; plotIndex: number; x: number; y: number;
  cropType: CropKey | null; plantedAt: string | null; readyAt: string | null;
};

/** نفس منطق الخادم: مرحلة 0..4 حسب نسبة التقدم */
export function plotProgress(p: PlotData, now: number) {
  if (!p.cropType || !p.plantedAt || !p.readyAt) return { stage: -1, progress: 0, ready: false, empty: true };
  const a = new Date(p.plantedAt).getTime(), b = new Date(p.readyAt).getTime();
  const progress = b > a ? Math.min(1, Math.max(0, (now - a) / (b - a))) : 1;
  const stage = progress >= 1 ? 4 : progress < 0.1 ? 0 : progress < 0.35 ? 1 : progress < 0.65 ? 2 : 3;
  return { stage, progress, ready: progress >= 1, empty: false };
}

export const fmtLeft = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
};

export const PlotsLayer = React.memo(function PlotsLayer({ plots, sc, now, planting, onPlotPress }: { plots: PlotData[]; sc: number; now: number; planting: CropKey | null; onPlotPress: (p: PlotData) => void }) {
  return (
    <>
      {plots.map((p) => {
        const info = plotProgress(p, now);
        const src = info.empty ? SOIL : ART[p.cropType as CropKey][info.stage];
        const left = (p.x - CX * K) * sc, top = (p.y - CY * K) * sc;
        const label = info.empty
          ? (planting ? "اضغط للزراعة" : null)
          : info.ready ? "جاهز ✓" : fmtLeft(new Date(p.readyAt as string).getTime() - now);
        return (
          <Pressable key={p.id} onPress={() => onPlotPress(p)} accessibilityLabel={`أرض ${p.plotIndex + 1}`}
            style={{ position: "absolute", left, top, width: IMG_W * K * sc, height: IMG_H * K * sc, zIndex: Math.round(p.y) }}>
            <Image source={src} resizeMode="stretch" style={{ width: "100%", height: "100%" }} />
            {label ? (
              <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: (CY * K + 52) * sc, alignItems: "center" }}>
                <Text style={{ fontSize: Math.max(9, 17 * K * sc), fontWeight: "900", color: info.ready ? "#fff" : "#4A2C12", backgroundColor: info.ready ? "#2E9E3E" : "rgba(255,243,214,0.92)", paddingHorizontal: 7 * sc, paddingVertical: 1, borderRadius: 10, overflow: "hidden", borderWidth: 1, borderColor: info.ready ? "#1B6B28" : "#C8923A" }}>{label}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </>
  );
});
