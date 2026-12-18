import { useMemo, useState } from "react";
import { Farm3DScene } from "@/components/farm-3d-scene";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/use-auth";

const barns = [
  { key: "chicken", name: "حظيرة الدجاج", icon: "🐔", tint: "#F7D77B", desc: "بيض طازج" },
  { key: "sheep", name: "حظيرة الأغنام", icon: "🐑", tint: "#DCE8D5", desc: "منتجات الأغنام" },
  { key: "goat", name: "حظيرة الماعز", icon: "🐐", tint: "#EAD7B8", desc: "حليب الماعز" },
  { key: "bee", name: "منطقة النحل", icon: "🐝", tint: "#F5D46A", desc: "عسل طبيعي" },
  { key: "cow", name: "حظيرة الأبقار", icon: "🐄", tint: "#D9E7F5", desc: "حليب الأبقار" },
  { key: "pig", name: "حظيرة الخنازير", icon: "🐖", tint: "#F4C4C8", desc: "منتجات المزرعة" },
];
export default function FarmScreen() {
  const { user } = useAuth();
  const [selectedBarn, setSelectedBarn] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const state = trpc.farm.state.useQuery(undefined, { enabled: !!user, refetchInterval: 30000 });
  const collect = trpc.farm.collect.useMutation({
    onSuccess: async (result: any) => { await Promise.all([utils.farm.state.invalidate(), utils.wallet.balances.invalidate(), utils.wallet.transactions.invalidate()]); Alert.alert("تم جمع المنتج", `تمت إضافة ${Number(result.amount).toFixed(3)} USDT إلى محفظتك.`); },
    onError: e => Alert.alert("تعذر الجمع", e.message),
  });
  const animals = state.data?.animals ?? [];
  const productions = state.data?.productions ?? [];
  const pending = productions.filter((p: any) => !p.collectedAt);
  const readyByAnimal = useMemo(() => new Set(pending.map((p: any) => p.animalId)), [pending]);
  const wallet = Number(state.data?.wallet ?? 0);
  return <ScreenContainer className="px-0" edges={["top", "left", "right"]}><ScrollView style={s.page} contentContainerStyle={s.content}>
    <View style={s.top}><View><Text style={s.kicker}>مرحباً بك في</Text><Text style={s.title}>مزرعتي 🌿</Text></View><View style={s.wallet}><Text style={s.walletLabel}>رصيد USDT</Text><Text style={s.walletValue}>{wallet.toFixed(3)}</Text></View></View>
    <Farm3DScene onSelectBarn={setSelectedBarn} />
    <View style={s.sectionHead}><Text style={s.sectionTitle}>مناطق المزرعة</Text><Text style={s.muted}>{animals.length} حيوان</Text></View>
    <View style={s.barnGrid}>{barns.map(b => { const count=animals.filter((a:any)=>a.animalType===b.key).length; const ready=animals.filter((a:any)=>readyByAnimal.has(a.id) && (a.animalType===b.key)).length; return <Pressable key={b.key} onPress={() => setSelectedBarn(selectedBarn === b.key ? null : b.key)} style={[s.barn,{backgroundColor:b.tint,borderColor:selectedBarn===b.key?"#347D40":"#E3D8B9"}]}><View style={s.barnRoof}><Text style={s.barnEmoji}>{b.icon}</Text></View><Text style={s.barnName}>{b.name}</Text><Text style={s.barnMeta}>{count} حيوان · {ready} جاهز</Text><Text style={s.barnDesc}>{b.desc}</Text><Text style={s.openBarn}>اضغط لفتح الحظيرة</Text></Pressable>; })}</View>
    {selectedBarn && (() => {
      const barn = barns.find((b) => b.key === selectedBarn)!;
      const barnAnimals = animals.filter((a: any) => a.animalType === selectedBarn || a.animalKey === selectedBarn);
      const ids = new Set(barnAnimals.map((a: any) => a.id));
      const barnProducts = productions.filter((p: any) => ids.has(p.animalId));
      return <View style={s.barnDetail}>
        <View style={s.detailHeader}><Text style={s.detailTitle}>{barn.icon} {barn.name}</Text><Pressable onPress={() => setSelectedBarn(null)} style={s.closeDetail}><Text style={s.closeText}>إغلاق ✕</Text></Pressable></View>
        <Text style={s.detailSub}>الحيوانات الموجودة: {barnAnimals.length} · المنتجات الجاهزة: {barnProducts.filter((p: any) => !p.collectedAt).length}</Text>
        {barnAnimals.length === 0 ? <Text style={s.empty}>لم تشترِ حيوانات في هذه الحظيرة بعد. يمكنك زيارتها بعد الشراء من المتجر.</Text> : barnAnimals.map((a: any) => {
          const product = barnProducts.find((p: any) => p.animalId === a.id && !p.collectedAt);
          const readyAt = new Date(a.nextProductionAt).getTime();
          const remaining = Math.max(0, readyAt - Date.now());
          const hours = Math.floor(remaining / 3600000), minutes = Math.floor((remaining % 3600000) / 60000);
          return <View key={a.id} style={s.animalRow}><Text style={s.animalEmoji}>{barn.icon}</Text><View style={{flex:1}}><Text style={s.animalName}>{a.displayName} · #{a.id}</Text><Text style={s.animalMeta}>{product ? `منتج جاهز: ${product.productName}` : remaining > 0 ? `الإنتاج القادم خلال ${hours}س ${minutes}د` : "يتم تحديث الإنتاج من السيرفر"}</Text></View>{product ? <Pressable disabled={collect.isPending} onPress={() => collect.mutate({productionId: product.id})} style={s.collectBtn}><Text style={s.collectText}>اجمع +{Number(product.amount).toFixed(3)}</Text></Pressable> : <Text style={s.waiting}>⏳</Text>}</View>;
        })}
        <Text style={s.detailFoot}>وقت الإنتاج والتحقق من الجمع يتمان على السيرفر؛ المؤقت المعروض هنا للتوضيح فقط.</Text>
      </View>;
    })()}
    <View style={s.sectionHead}><Text style={s.sectionTitle}>منتجات جاهزة للجمع</Text><Text style={s.muted}>{pending.length} منتج</Text></View>
    {state.isLoading ? <Text style={s.empty}>جارٍ تحميل المزرعة...</Text> : state.error ? <Text style={s.empty}>{state.error.message}</Text> : pending.length===0 ? <Text style={s.empty}>لا توجد منتجات جاهزة حالياً. عد عندما يكتمل إنتاج حيواناتك.</Text> : pending.map((p:any)=><View key={p.id} style={s.productRow}><View style={s.productIcon}><Text style={{fontSize:26}}>{p.productType==="egg"?"🥚":p.productType==="honey"?"🍯":p.productType==="milk"?"🥛":"📦"}</Text></View><View style={{flex:1}}><Text style={s.productName}>{p.productName}</Text><Text style={s.productMeta}>الحيوان #{p.animalId} · جاهز للجمع</Text></View><View style={{alignItems:"flex-end",gap:6}}><Text style={s.productAmount}>+{Number(p.amount).toFixed(3)}</Text><Pressable disabled={collect.isPending} onPress={()=>collect.mutate({productionId:p.id})} style={s.collectBtn}><Text style={s.collectText}>اجمع</Text></Pressable></View></View>)}
    <View style={s.tip}><MaterialIcons name="info-outline" size={18} color="#6B7C58"/><Text style={s.tipText}>يُحسب الإنتاج من وقت السيرفر. يبقى المنتج جاهزاً حتى تجمعه، ولا يمكن جمعه مرتين.</Text></View>
  </ScrollView></ScreenContainer>;
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:"#F5F1E3"},content:{padding:16,paddingBottom:30,gap:16},top:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},kicker:{fontSize:12,color:"#6B7C58",textAlign:"right"},title:{fontSize:27,fontWeight:"900",color:"#263A25",textAlign:"right"},wallet:{backgroundColor:"#2F713C",paddingHorizontal:15,paddingVertical:9,borderRadius:16,alignItems:"flex-end"},walletLabel:{color:"#D9F0D2",fontSize:11},walletValue:{color:"#fff",fontWeight:"900",fontSize:19},field:{position:"absolute",right:25,top:80,backgroundColor:"#C6A15C",padding:14,borderRadius:15,transform:[{rotate:"-5deg"}],alignItems:"center"},path:{position:"absolute",left:-15,right:-15,bottom:40,height:30,backgroundColor:"#D9B77A",transform:[{rotate:"-8deg"}],borderTopWidth:3,borderBottomWidth:3,borderColor:"#C69A5C"},sectionHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},sectionTitle:{fontSize:18,fontWeight:"900",color:"#263A25"},muted:{fontSize:12,color:"#6B7C58"},barnGrid:{flexDirection:"row",flexWrap:"wrap",gap:10},barn:{width:"48%",borderRadius:18,borderWidth:2,borderColor:"#E3D8B9",padding:12,minHeight:140,alignItems:"center",justifyContent:"center"},openBarn:{fontSize:10,color:"#347D40",fontWeight:"900",marginTop:6},barnDetail:{backgroundColor:"#FFFDF5",borderRadius:18,borderWidth:2,borderColor:"#DCC99E",padding:13,gap:10},detailHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},detailTitle:{fontSize:17,fontWeight:"900",color:"#263A25"},closeDetail:{backgroundColor:"#E9E2D0",paddingHorizontal:10,paddingVertical:6,borderRadius:9},closeText:{fontSize:11,color:"#5D624F",fontWeight:"800"},detailSub:{fontSize:11,color:"#718064",textAlign:"right"},animalRow:{flexDirection:"row",alignItems:"center",gap:9,backgroundColor:"#F4F0E4",borderRadius:13,padding:10},animalEmoji:{fontSize:27},animalName:{fontSize:12,fontWeight:"900",color:"#263A25",textAlign:"right"},animalMeta:{fontSize:10,color:"#718064",marginTop:4,textAlign:"right"},waiting:{fontSize:18},detailFoot:{fontSize:10,color:"#879078",textAlign:"right",lineHeight:16},barnRoof:{width:58,height:48,borderRadius:14,backgroundColor:"rgba(255,255,255,.55)",alignItems:"center",justifyContent:"center",marginBottom:6},barnEmoji:{fontSize:30},barnName:{fontSize:13,fontWeight:"900",color:"#34432C"},barnMeta:{fontSize:11,color:"#526248",marginTop:4},barnDesc:{fontSize:10,color:"#738064",marginTop:4},empty:{backgroundColor:"#fff",borderRadius:14,padding:18,color:"#6B7C58",textAlign:"center",lineHeight:22},productRow:{backgroundColor:"#fff",borderRadius:16,padding:12,flexDirection:"row",alignItems:"center",gap:10,borderWidth:1,borderColor:"#E9E2D0"},productIcon:{width:48,height:48,borderRadius:14,backgroundColor:"#F7F1DE",alignItems:"center",justifyContent:"center"},productName:{fontWeight:"900",color:"#263A25",textAlign:"right"},productMeta:{fontSize:11,color:"#6B7C58",marginTop:4,textAlign:"right"},productAmount:{fontWeight:"900",color:"#287B3B"},collectBtn:{backgroundColor:"#347D40",paddingHorizontal:14,paddingVertical:6,borderRadius:10},collectText:{color:"#fff",fontSize:12,fontWeight:"900"},tip:{flexDirection:"row",gap:8,alignItems:"flex-start",backgroundColor:"#E7EEDB",padding:12,borderRadius:14},tipText:{flex:1,color:"#59694C",fontSize:11,lineHeight:18,textAlign:"right"}});
