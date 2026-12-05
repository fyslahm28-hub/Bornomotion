-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.bornomotion.studio.** { *; }
-keepclassmembers class com.bornomotion.studio.** {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# Preserve Capacitor plugin & permission annotations under AGP 8+ R8 full mode
-keep class com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin { *; }

-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault,*Annotation*,Signature,InnerClasses,EnclosingMethod
