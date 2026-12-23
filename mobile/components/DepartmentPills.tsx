import { Pressable, StyleSheet, Text, View } from "react-native";
import { STORE_DEPARTMENTS } from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useShopStore } from "@/store/useShopStore";

export function DepartmentPills() {
  const department = useShopStore((state) => state.department);
  const setDepartment = useShopStore((state) => state.setDepartment);

  return (
    <View style={styles.row}>
      {STORE_DEPARTMENTS.map((item, index) => {
        const active = item === department;
        return (
          <View key={item} style={styles.item}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <Pressable onPress={() => setDepartment(item)} style={styles.tab}>
              <Text style={[styles.label, active && styles.labelActive]}>{item}</Text>
              {active ? <View style={styles.underline} /> : <View style={styles.underlineIdle} />}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
    backgroundColor: colors.white,
  },
  item: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    backgroundColor: colors.borderStrong,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingTop: 14,
    paddingBottom: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  labelActive: {
    color: colors.text,
  },
  underline: {
    marginTop: 8,
    width: 28,
    height: 2,
    backgroundColor: colors.brand,
  },
  underlineIdle: {
    marginTop: 8,
    width: 28,
    height: 2,
    backgroundColor: "transparent",
  },
});
