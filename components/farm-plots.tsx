import React from "react";
import { Image, Pressable, Text, View } from "react-native";

import { BEDS } from "@/constants/farm-world";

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

/** نبتة واحدة لكل محصول ومرحلة (تُرصّ داخل الحوض المرسوم على الخريطة) */
const PLANTS: Record<CropKey, { src: any; w: number; h: number }[]> = {
  wheat: [
    { src: require("../assets/farm/crops/wheat_0.png"), w: 11, h: 5 },
    { src: require("../assets/farm/crops/wheat_1.png"), w: 14, h: 10 },
    { src: require("../assets/farm/crops/wheat_2.png"), w: 21, h: 19 },
    { src: require("../assets/farm/crops/wheat_3.png"), w: 36, h: 54 },
    { src: require("../assets/farm/crops/wheat_4.png"), w: 39, h: 71 },
  ],
  corn: [
    { src: require("../assets/farm/crops/corn_0.png"), w: 11, h: 6 },
    { src: require("../assets/farm/crops/corn_1.png"), w: 12, h: 11 },
    { src: require("../assets/farm/crops/corn_2.png"), w: 29, h: 37 },
    { src: require("../assets/farm/crops/corn_3.png"), w: 54, h: 80 },
    { src: require("../assets/farm/crops/corn_4.png"), w: 63, h: 98 },
  ],
  tomato: [
    { src: require("../assets/farm/crops/tomato_0.png"), w: 11, h: 7 },
    { src: require("../assets/farm/crops/tomato_1.png"), w: 14, h: 13 },
    { src: require("../assets/farm/crops/tomato_2.png"), w: 32, h: 28 },
    { src: require("../assets/farm/crops/tomato_3.png"), w: 44, h: 50 },
    { src: require("../assets/farm/crops/tomato_4.png"), w: 51, h: 58 },
  ],
  potato: [
    { src: require("../assets/farm/crops/potato_0.png"), w: 11, h: 6 },
    { src: require("../assets/farm/crops/potato_1.png"), w: 14, h: 11 },
    { src: require("../assets/farm/crops/potato_2.png"), w: 32, h: 23 },
    { src: require("../assets/farm/crops/potato_3.png"), w: 45, h: 36 },
    { src: require("../assets/farm/crops/potato_4.png"), w: 42, h: 41 },
  ],
  lettuce: [
    { src: require("../assets/farm/crops/lettuce_0.png"), w: 10, h: 6 },
    { src: require("../assets/farm/crops/lettuce_1.png"), w: 14, h: 7 },
    { src: require("../assets/farm/crops/lettuce_2.png"), w: 22, h: 12 },
    { src: require("../assets/farm/crops/lettuce_3.png"), w: 32, h: 18 },
    { src: require("../assets/farm/crops/lettuce_4.png"), w: 40, h: 22 },
  ],
};
/** تكبير النبتة على الخريطة */
const PLANT_K = 1.7;
const COLS = 3, ROWS = 6;
const lerp = (a: readonly number[], b: readonly number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** نقطة داخل الحوض: u عرضاً (0..1) و v من الخلف إلى الأمام (0..1) */
const bedPoint = (q: ReadonlyArray<readonly number[]>, u: number, v: number) => lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v);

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
        const bed = BEDS[p.plotIndex];
        if (!bed) return null;
        const info = plotProgress(p, now);
        const plant = info.empty ? null : PLANTS[p.cropType as CropKey][info.stage];
        const label = info.empty
          ? (planting ? "ازرع +" : null)
          : info.ready ? "جاهز ✓" : fmtLeft(new Date(p.readyAt as string).getTime() - now);
        const [cx, cy] = bedPoint(bed, 0.5, 0.5);
        const press = () => onPlotPress(p);
        // منطقة اللمس: مربعات على طول الحوض المائل حتى لا تتداخل الأحواض المتجاورة
        const hit = Math.hypot(bed[1][0] - bed[0][0], bed[1][1] - bed[0][1]) * 0.8;
        return (
          <React.Fragment key={p.id}>
            {plant ? Array.from({ length: COLS * ROWS }, (_, n) => {
              const [x, y] = bedPoint(bed, ((n % COLS) + 0.5) / COLS, (Math.floor(n / COLS) + 0.7) / ROWS);
              const w = plant.w * PLANT_K, h = plant.h * PLANT_K;
              return <Image key={n} source={plant.src} resizeMode="stretch" style={{ position: "absolute", left: (x - w / 2) * sc, top: (y - h) * sc, width: w * sc, height: h * sc, zIndex: Math.round(y) }} />;
            }) : null}
            {[0.1, 0.3, 0.5, 0.7, 0.9].map((v) => {
              const [x, y] = bedPoint(bed, 0.5, v);
              return <Pressable key={v} onPress={press} accessibilityLabel={`أرض ${p.plotIndex + 1}`} style={{ position: "absolute", left: (x - hit / 2) * sc, top: (y - hit / 4) * sc, width: hit * sc, height: (hit / 2) * sc, zIndex: 8000 }} />;
            })}
            {label ? (
              <View pointerEvents="none" style={{ position: "absolute", left: cx * sc - 40, top: cy * sc - 8, width: 80, alignItems: "center", zIndex: 8500 }}>
                <Text style={{ fontSize: 10, fontWeight: "900", color: info.ready ? "#fff" : "#4A2C12", backgroundColor: info.ready ? "#2E9E3E" : "rgba(255,243,214,0.92)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 9, overflow: "hidden", borderWidth: 1, borderColor: info.ready ? "#1B6B28" : "#C8923A" }}>{label}</Text>
              </View>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
});

const INK = "#6B4423";
const STAGE_AR = ["بذور مزروعة", "براعم صغيرة", "نبات أخضر", "ثمار/سنابل تتكوّن", "ناضج — جاهز للحصاد"];

/** زر أداة ثابت في الواجهة (خارج الخريطة). مكوّن على مستوى الملف: هويته ثابتة فلا يُعاد إنشاؤه مع مؤقت الثانية. */
export const ToolBtn = React.memo(function ToolBtn({ x, y, w, h, u, icon, label, active, badge, onPress }: { x: number; y: number; w: number; h: number; u: number; icon: any; label: string; active?: boolean; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 22 * u, backgroundColor: active ? "#FFE08A" : "#FFF3D6", borderWidth: 3 * u, borderColor: active ? "#E08A00" : "#C8923A", alignItems: "center", justifyContent: "center" }}>
      <Image source={icon} resizeMode="contain" style={{ width: 72 * u, height: 72 * u }} />
      <Text style={{ fontSize: 22 * u, fontWeight: "900", color: INK, marginTop: 2 * u }}>{label}</Text>
      {badge ? (
        <View style={{ position: "absolute", top: -8 * u, right: -8 * u, minWidth: 34 * u, height: 34 * u, borderRadius: 17 * u, backgroundColor: "#E5352B", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: "#fff" }}>
          <Text style={{ fontSize: 20 * u, fontWeight: "900", color: "#fff" }}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
});

/** قائمة اختيار البذور (الخمسة فقط) */
export const SeedPicker = React.memo(function SeedPicker({ x, y, u, planting, onPick }: { x: number; y: number; u: number; planting: CropKey | null; onPick: (k: CropKey) => void }) {
  return (
    <View style={{ position: "absolute", left: x, top: y, flexDirection: "row", gap: 8 * u, padding: 10 * u, borderRadius: 22 * u, backgroundColor: "#FFF3D6", borderWidth: 3 * u, borderColor: "#C8923A" }}>
      {CROP_KEYS.map((k) => (
        <Pressable key={k} onPress={() => onPick(k)} style={{ width: 96 * u, alignItems: "center", paddingVertical: 8 * u, borderRadius: 16 * u, backgroundColor: planting === k ? "#FFE08A" : "#FFFBEF", borderWidth: 2 * u, borderColor: planting === k ? "#E08A00" : "#E2C48A" }}>
          <Image source={CROP_ICON[k]} resizeMode="contain" style={{ width: 64 * u, height: 64 * u }} />
          <Text style={{ fontSize: 20 * u, fontWeight: "900", color: INK }}>{CROP_AR[k]}</Text>
        </Pressable>
      ))}
    </View>
  );
});

/** لوحة الأرض المضغوطة: أرض فارغة → اختيار بذور وزراعة، أرض مزروعة → معلومات المحصول ومرحلة النمو */
export function PlotPanel({ plot, now, u, onPlant, onHarvest, onClose }: { plot: PlotData; now: number; u: number; onPlant: (plotId: number, k: CropKey) => void; onHarvest: (p: PlotData) => void; onClose: () => void }) {
  const info = plotProgress(plot, now);
  const k = Math.max(0.8, u * 1.6);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: 78 * u + 20, alignItems: "center" }}>
      <View style={{ minWidth: 300, maxWidth: 520, backgroundColor: "#FFF3D6", borderColor: "#C8923A", borderWidth: 3, borderRadius: 18, padding: 10 * k, gap: 6 * k }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontWeight: "900", color: INK, fontSize: 15 * k }}>أرض {plot.plotIndex + 1}</Text>
          <Pressable onPress={onClose} hitSlop={10}><Text style={{ fontWeight: "900", color: "#C62828", fontSize: 16 * k }}>✕</Text></Pressable>
        </View>
        {info.empty ? (
          <>
            <Text style={{ color: INK, fontWeight: "700", fontSize: 13 * k, textAlign: "center" }}>أرض فارغة — اختر البذور للزراعة</Text>
            <View style={{ flexDirection: "row", gap: 6 * k, justifyContent: "center" }}>
              {CROP_KEYS.map((c) => (
                <Pressable key={c} onPress={() => onPlant(plot.id, c)} style={{ alignItems: "center", paddingVertical: 4 * k, paddingHorizontal: 6 * k, borderRadius: 12, backgroundColor: "#FFFBEF", borderWidth: 2, borderColor: "#E2C48A" }}>
                  <Image source={CROP_ICON[c]} resizeMode="contain" style={{ width: 40 * k, height: 40 * k }} />
                  <Text style={{ fontSize: 12 * k, fontWeight: "900", color: INK }}>{CROP_AR[c]}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 * k, justifyContent: "center" }}>
              <Image source={CROP_ICON[plot.cropType as CropKey]} resizeMode="contain" style={{ width: 40 * k, height: 40 * k }} />
              <View>
                <Text style={{ fontWeight: "900", color: INK, fontSize: 16 * k }}>{CROP_AR[plot.cropType as CropKey]}</Text>
                <Text style={{ color: INK, fontWeight: "700", fontSize: 12 * k }}>المرحلة {info.stage + 1}/5 — {STAGE_AR[info.stage]}</Text>
              </View>
            </View>
            <View style={{ height: 10 * k, borderRadius: 6, backgroundColor: "#E2D3B0", overflow: "hidden" }}>
              <View style={{ width: `${Math.round(info.progress * 100)}%`, height: "100%", backgroundColor: info.ready ? "#2E9E3E" : "#7BC043" }} />
            </View>
            {info.ready ? (
              <Pressable onPress={() => onHarvest(plot)} style={{ alignSelf: "center", backgroundColor: "#E58A2F", borderColor: "#B4641A", borderWidth: 2, borderRadius: 12, paddingHorizontal: 18 * k, paddingVertical: 6 * k }}>
                <Text style={{ color: "#fff", fontWeight: "900", fontSize: 14 * k }}>حصاد</Text>
              </Pressable>
            ) : (
              <Text style={{ textAlign: "center", color: INK, fontWeight: "800", fontSize: 12 * k }}>يجهز بعد {fmtLeft(new Date(plot.readyAt as string).getTime() - now)}</Text>
            )}
          </>
        )}
      </View>
    </View>
  );
}
