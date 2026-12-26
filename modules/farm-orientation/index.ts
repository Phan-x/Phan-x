import { requireOptionalNativeModule } from "expo";

type FarmOrientation = {
  /** تدوير فعلي إلى Landscape + إخفاء أشرطة النظام (ملء الشاشة). */
  enterLandscape(): Promise<void>;
  /** إلغاء القفل وإظهار أشرطة النظام. */
  exitLandscape(): Promise<void>;
};

// null على الويب و Expo Go (الوحدة موجودة فقط داخل APK المبني من هذا المشروع)
export default requireOptionalNativeModule<FarmOrientation>("FarmOrientation");
