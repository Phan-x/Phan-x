package expo.modules.farmorientation

import android.content.pm.ActivityInfo
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FarmOrientationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FarmOrientation")

    AsyncFunction("enterLandscape") {
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("exitLandscape") {
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        WindowCompat.getInsetsController(activity.window, activity.window.decorView)
          .show(WindowInsetsCompat.Type.systemBars())
      }
    }.runOnQueue(Queues.MAIN)
  }
}
