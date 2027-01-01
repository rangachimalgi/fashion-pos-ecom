import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { STORE_SCOPES } from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useShopStore } from "@/store/useShopStore";

export function DepartmentTabs() {
  const router = useRouter();
  const homeScope = useShopStore((state) => state.homeScope);
  const setHomeScope = useShopStore((state) => state.setHomeScope);

  return (
    <View style={styles.row}>
      {STORE_SCOPES.map((item) => {
        const active = item === homeScope;
        return (
          <Pressable
            key={item}
            onPress={() => setHomeScope(item)}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>
              {item.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => router.push("/shop")}
        style={styles.gridBtn}
        accessibilityLabel="Open categories"
      >
        <Ionicons name="grid-outline" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 6,
    backgroundColor: colors.canvas,
  },
  tab: {
    flex: 1,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  tabActive: {
    backgroundColor: colors.white,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  labelActive: {
    color: colors.text,
  },
  gridBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
});
