import AsyncStorage from "@react-native-async-storage/async-storage";
import { focusManager, MutationCache, QueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { AppState, DeviceEventEmitter, Platform } from "react-native";
import { trpc } from "@/lib/trpc";

/* البيانات العامة فقط تُحفظ على الجهاز. لا أرصدة ولا معاملات ولا عناوين إيداع. */
const CATALOG_KEY = "cwaax.public.catalog.v1";

export function createAppQueryClient() {
  const client: QueryClient = new QueryClient({
    // بعد أي عملية ناجحة تُعتبر البيانات قديمة؛ يُعاد جلب المعروض منها فقط
    mutationCache: new MutationCache({
      onSuccess: () => client.invalidateQueries({
        predicate: (q) => !JSON.stringify(q.queryKey[0]).match(/"(catalog|config)"/),
      }),
    }),
    defaultOptions: {
      queries: { staleTime: 30_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 },
      // لا طابور للعمليات دون اتصال: العملية تفشل فوراً ولا تُرسل لاحقاً من تلقاء نفسها
      mutations: { retry: 0, networkMode: "always" },
    },
  });

  const catalogKey = getQueryKey(trpc.farm.catalog, undefined, "query");
  client.setQueryDefaults(catalogKey, { staleTime: 10 * 60_000 });

  if (Platform.OS !== "web") {
    AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));
  }

  if (typeof window !== "undefined") {
    void AsyncStorage.getItem(CATALOG_KEY).then((raw) => {
      if (!raw || client.getQueryData(catalogKey)) return;
      const saved = JSON.parse(raw);
      client.setQueryData(catalogKey, saved.data, { updatedAt: saved.at });
    }).catch(() => {});
    client.getQueryCache().subscribe((e) => {
      if (e.type !== "updated" || e.action.type !== "success") return;
      if (JSON.stringify(e.query.queryKey) !== JSON.stringify(catalogKey)) return;
      void AsyncStorage.setItem(CATALOG_KEY, JSON.stringify({ data: e.query.state.data, at: e.query.state.dataUpdatedAt })).catch(() => {});
    });
  }

  // تغيّر الجلسة: امسح كل ما في الذاكرة حتى لا يرى مستخدم بيانات غيره
  const onAuth = () => client.clear();
  if (Platform.OS !== "web") DeviceEventEmitter.addListener("cwaax-auth-changed", onAuth);
  else if (typeof window !== "undefined") window.addEventListener("cwaax-auth-changed", onAuth);

  return client;
}
