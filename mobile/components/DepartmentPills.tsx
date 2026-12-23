import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { STORE_DEPARTMENTS } from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useShopStore } from "@/store/useShopStore";

export function DepartmentPills() {
  const department = useShopStore((state) => state.department);
  const setDepartment = useShopStore((state) => state.setDepartment);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {STORE_DEPARTMENTS.map((item) => {
        const active = item === department;
        return (
          <Pressable
            key={item}
            onPress={() => setDepartment(item)}
            style={[styles.pill, active && styles.pillActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{item}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 16,
    gap: 8,
    paddingVertical: 12,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  pillActive: {
    backgroundColor: colors.brand,
  },
  label: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  labelActive: {
    color: colors.white,
  },
});
