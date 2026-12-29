import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const LOCALE_KEY = "cwaax_locale";

export type LocaleCode = "ar" | "en";

async function readKey(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return window.localStorage.getItem(key);
  }
  return AsyncStorage.getItem(key);
}

async function writeKey(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event("cwaax-prefs-changed"));
    return;
  }
  await AsyncStorage.setItem(key, value);
}

export async function getLocale(): Promise<LocaleCode> {
  const value = await readKey(LOCALE_KEY);
  return (value as LocaleCode) || "ar";
}

export async function setLocale(code: LocaleCode): Promise<void> {
  await writeKey(LOCALE_KEY, code);
}
