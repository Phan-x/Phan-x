/** اسم وصورة اللاعب: محفوظان محلياً على الجهاز فقط (بدون أي طلب للسيرفر). مفتاح لكل حساب. */
import AsyncStorage from "@react-native-async-storage/async-storage";

export type LocalProfile = { nickname: string | null; avatarKey: string; avatarData: string | null };
export const DEFAULT_LOCAL_PROFILE: LocalProfile = { nickname: null, avatarKey: "boy", avatarData: null };
const key = (userId: number | string | undefined) => `cwaax_player_profile_${userId ?? "guest"}`;

export async function getLocalProfile(userId: number | string | undefined): Promise<LocalProfile> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return DEFAULT_LOCAL_PROFILE;
    const v = JSON.parse(raw);
    return {
      nickname: typeof v.nickname === "string" ? v.nickname : null,
      avatarKey: typeof v.avatarKey === "string" ? v.avatarKey : "boy",
      avatarData: typeof v.avatarData === "string" ? v.avatarData : null,
    };
  } catch {
    return DEFAULT_LOCAL_PROFILE;
  }
}

export async function setLocalProfile(userId: number | string | undefined, patch: Partial<LocalProfile>): Promise<LocalProfile> {
  const cur = await getLocalProfile(userId);
  const next: LocalProfile = { ...cur, ...patch };
  if (next.avatarKey !== "custom") next.avatarData = null;
  if (next.avatarKey === "custom" && !next.avatarData) next.avatarKey = "boy";
  await AsyncStorage.setItem(key(userId), JSON.stringify(next));
  return next;
}
