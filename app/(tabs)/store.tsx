import React, { useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";
import { AnimalArt } from "@/components/farm-art";
type Notice = { title: string; text: string; ok: boolean };

export default function FarmStore() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const catalog = trpc.farm.catalog.useQuery(undefined, { enabled: !!user });
  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user });
  // نافذة التأكيد والنتيجة داخل التطبيق: Alert.alert لا يعمل على الويب فكان زر "شراء" لا يفعل شيئاً
  const [confirmItem, setConfirmItem] = useState<any | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const buy = trpc.farm.buyAnimal.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]);
      setConfirmItem(null);
      setNotice({ ok: true, title: "تم الشراء", text: "تمت إضافة الحيوان إلى مزرعتك وبدأ مؤقت الإنتاج." });
    },
    onError: (e) => {
      setConfirmItem(null);
      setNotice({ ok: false, title: "تعذر الشراء", text: e.message });
    },
  });

  const wallet = Number(state.data?.wallet ?? 0);

  return (
    <ScreenContainer className="px-0">
      <View style={s.page}>
        <Text style={s.title}>متجر الحيوانات</Text>
        <Text style={s.sub}>اختر حيواناً وأضفه إلى مزرعتك</Text>
        <View style={s.balance}>
          <Text style={s.balanceLabel}>رصيدك الحالي</Text>
          <Text style={s.balanceValue}>{wallet.toFixed(3)} عملة</Text>
        </View>
        {(catalog.error || state.error) ? (
          <View style={s.err}><Text style={s.errText}>تعذر تحميل المتجر: {String((catalog.error || state.error)?.message)}</Text></View>
        ) : null}
        <FlatList
          data={catalog.data ?? []}
          keyExtractor={(x: any) => String(x.id)}
          contentContainerStyle={{ paddingBottom: 30, gap: 10 }}
          renderItem={({ item }: any) => (
            <View style={s.card}>
              <View style={s.animal}><AnimalArt type={item.animalType} size={52} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{item.displayName}</Text>
                <Text style={s.meta}>الإنتاج: {(Number(item.dailyRate) * 100).toFixed(2)}% كل 24 ساعة</Text>
                <Text style={s.earn}>ربح الدورة: {(Number(item.price) * Number(item.dailyRate)).toFixed(3)} عملة</Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 8 }}>
                <Text style={s.price}>{Number(item.price).toFixed(2)} عملة</Text>
                <Pressable disabled={buy.isPending} style={({ pressed }) => [s.buy, pressed && { opacity: 0.8 }]} onPress={() => setConfirmItem(item)}>
                  <Text style={s.buyText}>شراء</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      </View>

      {/* تأكيد الشراء */}
      <Modal visible={!!confirmItem} transparent animationType="fade" onRequestClose={() => !buy.isPending && setConfirmItem(null)}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <Text style={s.dTitle}>تأكيد الشراء</Text>
            {confirmItem ? (
              <>
                <View style={{ alignItems: "center" }}><AnimalArt type={confirmItem.animalType} size={64} /></View>
                <Text style={s.dText}>شراء {confirmItem.displayName} بسعر {Number(confirmItem.price).toFixed(2)} عملة؟</Text>
                <Text style={s.dSub}>رصيدك بعد الشراء: {(wallet - Number(confirmItem.price)).toFixed(3)} عملة</Text>
              </>
            ) : null}
            <View style={s.dRow}>
              <Pressable disabled={buy.isPending} style={[s.dBtn, s.dCancel]} onPress={() => setConfirmItem(null)}><Text style={s.dCancelText}>إلغاء</Text></Pressable>
              <Pressable disabled={buy.isPending} style={[s.dBtn, s.dOk, buy.isPending && { opacity: 0.6 }]} onPress={() => confirmItem && buy.mutate({ catalogId: confirmItem.id })}>
                {buy.isPending ? <ActivityIndicator color="#fff" /> : <Text style={s.dOkText}>تأكيد</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* نتيجة العملية */}
      <Modal visible={!!notice} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={s.overlay}>
          <View style={s.dialog}>
            <Text style={[s.dTitle, { color: notice?.ok ? "#287B3B" : "#B3261E" }]}>{notice?.title}</Text>
            <Text style={s.dText}>{notice?.text}</Text>
            <Pressable style={[s.dBtn, s.dOk]} onPress={() => setNotice(null)}><Text style={s.dOkText}>حسناً</Text></Pressable>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
const s=StyleSheet.create({overlay:{flex:1,backgroundColor:"rgba(0,0,0,0.5)",justifyContent:"center",alignItems:"center",padding:24},dialog:{width:"100%",maxWidth:380,backgroundColor:"#FFF9EA",borderRadius:20,padding:18,gap:12,borderWidth:2,borderColor:"#E8D9AE"},dTitle:{fontSize:18,fontWeight:"900",color:"#263A25",textAlign:"center"},dText:{fontSize:14,fontWeight:"700",color:"#3F2C10",textAlign:"center",lineHeight:22},dSub:{fontSize:12,color:"#718064",textAlign:"center"},dRow:{flexDirection:"row",gap:10,marginTop:4},dBtn:{flex:1,borderRadius:12,paddingVertical:11,alignItems:"center",justifyContent:"center"},dOk:{backgroundColor:"#347D40"},dOkText:{color:"#fff",fontWeight:"900",fontSize:14},dCancel:{backgroundColor:"#EFE7D0"},dCancelText:{color:"#5A3A12",fontWeight:"900",fontSize:14},err:{backgroundColor:"#FDE8E4",borderColor:"#E5352B",borderWidth:1.5,borderRadius:12,padding:10,marginBottom:10},errText:{color:"#8E1F18",fontSize:12,fontWeight:"800",textAlign:"right"},page:{flex:1,backgroundColor:"#F5F1E3",padding:16},title:{fontSize:25,fontWeight:"900",color:"#263A25",textAlign:"right"},sub:{color:"#6B7C58",textAlign:"right",marginTop:4,marginBottom:14},balance:{backgroundColor:"#2F713C",borderRadius:16,padding:14,marginBottom:16,alignItems:"flex-end"},balanceLabel:{color:"#D9F0D2",fontSize:12},balanceValue:{color:"white",fontSize:22,fontWeight:"900",marginTop:4},card:{backgroundColor:"white",borderRadius:18,padding:12,flexDirection:"row",alignItems:"center",gap:10,borderWidth:1,borderColor:"#E8E1D0"},animal:{width:56,alignItems:"center"},name:{fontSize:14,fontWeight:"900",color:"#263A25",textAlign:"right"},meta:{fontSize:10,color:"#718064",textAlign:"right",marginTop:4},earn:{fontSize:11,color:"#287B3B",fontWeight:"800",textAlign:"right",marginTop:3},price:{fontSize:12,fontWeight:"900",color:"#263A25"},buy:{backgroundColor:"#347D40",borderRadius:10,paddingHorizontal:16,paddingVertical:8},buyText:{color:"white",fontWeight:"900",fontSize:12}});
