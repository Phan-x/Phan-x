import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
export default function TabLayout(){const insets=useSafeAreaInsets();const bottomPadding=Platform.OS==="web"?8:Math.max(insets.bottom,8);return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:"#347D40",tabBarInactiveTintColor:"#829078",tabBarButton:HapticTab,tabBarLabelStyle:{fontSize:10,fontWeight:"800",marginBottom:2},tabBarStyle:{height:62+bottomPadding,paddingTop:7,paddingBottom:bottomPadding,backgroundColor:"#FFFDF5",borderTopColor:"#E7E0CE",borderTopWidth:1}}}>
<Tabs.Screen name="index" options={{title:"المزرعة",tabBarStyle:{display:"none"},tabBarIcon:({color})=><IconSymbol size={22} name="house.fill" color={color}/>}}/>
<Tabs.Screen name="store" options={{title:"المتجر",tabBarStyle:{display:"none"},tabBarIcon:({color})=><IconSymbol size={22} name="cart.fill" color={color}/>}}/>
<Tabs.Screen name="storage" options={{title:"المخزن",tabBarStyle:{display:"none"},tabBarIcon:({color})=><IconSymbol size={22} name="shippingbox.fill" color={color}/>}}/>
<Tabs.Screen name="assets" options={{title:"المحفظة",tabBarStyle:{display:"none"},tabBarIcon:({color})=><IconSymbol size={22} name="wallet.fill" color={color}/>}}/>
<Tabs.Screen name="profile" options={{title:"حسابي",tabBarStyle:{display:"none"},tabBarIcon:({color})=><IconSymbol size={22} name="person.fill" color={color}/>}}/>
<Tabs.Screen name="messages" options={{href:null}}/>
<Tabs.Screen name="trade" options={{href:null}}/>
<Tabs.Screen name="predict" options={{href:null}}/>
</Tabs>}
