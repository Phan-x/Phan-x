/**
 * منطق التقدّم الخاص بصفحة «ملفي الشخصي».
 * دوال نقية (بدون شبكة ولا واجهة) كي يمكن اختبارها، وكلها تُحسب من بيانات المزرعة الحقيقية القادمة من السيرفر.
 * صيغة المستوى مطابقة تماماً لما تعرضه شاشة المزرعة: مستوى = 1 + (عدد الحيوانات ÷ 3)، والشريط = الباقي من 3.
 */

export const ANIMALS_PER_LEVEL = 3;

export type ProfileAnimal = { animalType?: string | null };
export type ProfileProduction = { collectedAt?: string | Date | null };

export function levelFromAnimals(animalCount: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(animalCount) ? animalCount : 0));
  const level = 1 + Math.floor(n / ANIMALS_PER_LEVEL);
  const into = n % ANIMALS_PER_LEVEL;
  return { level, into, need: ANIMALS_PER_LEVEL, ratio: into / ANIMALS_PER_LEVEL };
}

export type AchievementId = "champion" | "barns" | "cows" | "harvest";

export type Achievement = {
  id: AchievementId;
  title: string;
  description: string;
  current: number;
  target: number;
  unlocked: boolean;
};

export function computeAchievements(animals: ProfileAnimal[], productions: ProfileProduction[]): Achievement[] {
  const owned = animals.length;
  const distinctTypes = new Set(animals.map((a) => a.animalType).filter(Boolean)).size;
  const cows = animals.filter((a) => a.animalType === "cow").length;
  const collected = productions.filter((p) => !!p.collectedAt).length;
  const make = (id: AchievementId, title: string, description: string, current: number, target: number): Achievement => ({
    id, title, description, current: Math.min(current, target), target, unlocked: current >= target,
  });
  return [
    make("champion", "بطل المزرعة", "امتلك 6 حيوانات للوصول إلى المستوى 3", owned, 6),
    make("barns", "صاحب الحظائر", "امتلك حيوانات من 3 حظائر مختلفة", distinctTypes, 3),
    make("cows", "راعي الأبقار", "اشترِ أول بقرة في مزرعتك", cows, 1),
    make("harvest", "حصاد وفير", "اجمع 10 منتجات من مزرعتك", collected, 10),
  ];
}

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 24;

/** تنظيف الاسم: إزالة المسافات الزائدة والأحرف التحكمية. يعيد null إن كان غير صالح. */
export function sanitizeNickname(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const v = raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim();
  if (v.length < NICKNAME_MIN || v.length > NICKNAME_MAX) return null;
  return v;
}

export const AVATAR_KEYS = ["boy", "girl", "farmer", "cow", "chicken", "sheep", "pig", "custom"] as const;
export type AvatarKey = (typeof AVATAR_KEYS)[number];
export const AVATAR_DATA_MAX_CHARS = 120_000;
export const AVATAR_DATA_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
