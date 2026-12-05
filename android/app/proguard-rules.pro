-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.bornomotion.studio.** { *; }
-keepclassmembers class com.bornomotion.studio.** {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
