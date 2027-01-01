import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import { CatalogProvider } from "@/context/CatalogContext";
import { colors } from "@/constants/theme";
import { WEB_PHONE_WIDTH } from "@/lib/layout";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <CatalogProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: colors.canvas, alignItems: "center" }}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: Platform.OS === "web" ? WEB_PHONE_WIDTH : undefined,
            backgroundColor: colors.canvas,
          }}
        >
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="product/[id]" />
            <Stack.Screen name="shop/[department]/[category]" />
          </Stack>
        </View>
      </View>
    </CatalogProvider>
  );
}
