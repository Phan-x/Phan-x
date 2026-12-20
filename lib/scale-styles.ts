/**
 * يضرب مقاسات الأنماط (عرض/ارتفاع/مواضع/خطوط/حشوات...) في معامل التكبير مباشرة، بدل transform،
 * لأن transform على عنصر ضخم لا يُرسم على بعض أجهزة أندرويد. minFont يمنع تصغير الخط أكثر من اللازم.
 */
const LEN = new Set(["width", "height", "left", "top", "right", "bottom", "fontSize", "padding", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "paddingHorizontal", "paddingVertical", "margin", "marginTop", "marginBottom", "marginVertical", "marginHorizontal", "marginLeft", "marginRight", "borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius", "gap", "minWidth", "minHeight", "maxWidth", "lineHeight"]);

export function scaleStyles(raw: Record<string, Record<string, any>>, sc: number, minFont = 0): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of Object.keys(raw)) {
    const o: Record<string, any> = {};
    for (const p of Object.keys(raw[k])) {
      const v = raw[k][p];
      if (typeof v !== "number") { o[p] = v; continue; }
      if (p === "fontSize") o[p] = Math.max(minFont, v * sc);
      else if (p === "borderWidth") o[p] = Math.max(1, v * sc);
      else o[p] = LEN.has(p) ? v * sc : v;
    }
    out[k] = o;
  }
  return out;
}
