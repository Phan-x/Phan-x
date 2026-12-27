/**
 * نظام صوت المزرعة.
 * لاستبدال أي صوت بتسجيل حقيقي: ضع ملفاً بالاسم نفسه في assets/sounds دون تعديل الكود.
 */
import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";

const ANIMALS = {
  cow: require("../assets/sounds/cow.mp3"),
  sheep: require("../assets/sounds/sheep.mp3"),
  goat: require("../assets/sounds/goat.mp3"),
  chicken: require("../assets/sounds/chicken.mp3"),
  pig: require("../assets/sounds/pig.mp3"),
  bee: require("../assets/sounds/bee.mp3"),
  rooster: require("../assets/sounds/rooster.mp3"),
};
const OTHER = {
  music: require("../assets/sounds/music.mp3"),
  nature: require("../assets/sounds/nature.mp3"),
  purchase: require("../assets/sounds/purchase.mp3"),
};
type Name = keyof typeof ANIMALS | keyof typeof OTHER;
const SOURCES = { ...ANIMALS, ...OTHER };

export type SoundSettings = { music: boolean; effects: boolean; volume: number };
const KEY = "farm_sound_settings_v1";
let settings: SoundSettings = { music: true, effects: true, volume: 0.6 };
const listeners = new Set<() => void>();
const players: Partial<Record<Name, AudioPlayer>> = {};

let inGame = false;
let onFarm = false;
let active = true;
// المتصفحات تمنع الصوت قبل أول لمسة من المستخدم
let unlocked = Platform.OS !== "web";
let animalBusyUntil = 0;
const lastPlayed: Record<string, number> = {};

function player(name: Name) {
  return (players[name] ??= createAudioPlayer(SOURCES[name]));
}

function loop(name: "music" | "nature", on: boolean, volume: number) {
  try {
    if (!on && !players[name]) return;
    const p = player(name);
    p.loop = true;
    p.volume = volume;
    if (on) p.play();
    else p.pause();
  } catch { /* الصوت اختياري */ }
}

function sync() {
  const ready = unlocked && active && inGame;
  loop("music", ready && settings.music, settings.volume * 0.4);
  loop("nature", ready && onFarm && settings.effects, settings.volume * 0.35);
  if (!active || !settings.effects) {
    (Object.keys(ANIMALS) as Name[]).forEach((n) => players[n]?.pause());
  }
}

function playOnce(name: Name, volume: number) {
  try {
    const p = player(name);
    p.volume = volume;
    void p.seekTo(0);
    p.play();
  } catch { /* الصوت اختياري */ }
}

/** صوت حيوان واحد فقط في كل مرة، ولا يتكرر الحيوان نفسه بسرعة. */
export function playAnimal(type: string, level = 0.8) {
  if (!(type in ANIMALS) || !settings.effects || !unlocked || !active) return;
  const now = Date.now();
  if (now - (lastPlayed[type] ?? 0) < 2500) return;
  if (now < animalBusyUntil) {
    (Object.keys(ANIMALS) as Name[]).forEach((n) => players[n]?.pause());
  }
  lastPlayed[type] = now;
  animalBusyUntil = now + 2000;
  playOnce(type as Name, settings.volume * level);
}

/** نغمة نجاح الشراء ثم صوت الحيوان المشترى. */
export function playPurchase(type: string) {
  if (!settings.effects) return;
  playOnce("purchase", settings.volume);
  setTimeout(() => { delete lastPlayed[type]; playAnimal(type); }, 900);
}

export const effectsEnabled = () => settings.effects;
export const effectsVolume = () => settings.volume;
export function setInGame(value: boolean) { inGame = value; sync(); }
export function setOnFarm(value: boolean) { onFarm = value; sync(); }

export function updateSound(patch: Partial<SoundSettings>) {
  settings = { ...settings, ...patch };
  settings.volume = Math.round(Math.min(1, Math.max(0, settings.volume)) * 10) / 10;
  listeners.forEach((l) => l());
  sync();
  AsyncStorage.setItem(KEY, JSON.stringify(settings)).catch(() => {});
}

export function useSoundSettings() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => settings,
    () => settings,
  );
}

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw) return;
    settings = { ...settings, ...JSON.parse(raw) };
    listeners.forEach((l) => l());
    sync();
  })
  .catch(() => {});

AppState.addEventListener("change", (state) => { active = state === "active"; sync(); });

if (Platform.OS === "web" && typeof document !== "undefined") {
  const unlock = () => {
    unlocked = true;
    sync();
    document.removeEventListener("pointerup", unlock, true);
    document.removeEventListener("keydown", unlock, true);
  };
  document.addEventListener("pointerup", unlock, true);
  document.addEventListener("keydown", unlock, true);
  document.addEventListener("visibilitychange", () => { active = !document.hidden; sync(); });
}
