import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  STORE_DEPARTMENTS,
  categoryToSlug,
  departmentToSlug,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useShopStore } from "@/store/useShopStore";

export function ShopMenu({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { categories } = useCatalog();
  const setDepartment = useShopStore((state) => state.setDepartment);

  const go = (href: string) => {
    onClose();
    router.push(href as never);
  };

  return (
    <Modal visible={open} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <View style={styles.panelHead}>
            <View>
              <Text style={styles.kicker}>House of</Text>
              <Text style={styles.brand}>Eshwari Vastra</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close menu">
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            {STORE_DEPARTMENTS.map((department) => {
              const list = categoriesForDepartment(department, categories);
              return (
                <View key={department} style={styles.group}>
                  <Pressable
                    onPress={() => {
                      setDepartment(department);
                      go("/shop");
                    }}
                  >
                    <Text style={styles.dept}>{department}</Text>
                  </Pressable>
                  {list.map((category) => (
                    <Pressable
                      key={`${department}-${category.id}`}
                      onPress={() => {
                        setDepartment(department);
                        go(
                          `/shop/${departmentToSlug(department)}/${categoryToSlug(category.id)}`
                        );
                      }}
                      style={styles.row}
                    >
                      <Text style={styles.rowText}>{category.label}</Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.textSubtle} />
                    </Pressable>
                  ))}
                </View>
              );
            })}
            <Pressable onPress={() => go("/wishlist")} style={styles.footerLink}>
              <Text style={styles.footerText}>Wishlist</Text>
            </Pressable>
            <Pressable onPress={() => go("/bag")} style={styles.footerLink}>
              <Text style={styles.footerText}>Bag</Text>
            </Pressable>
          </ScrollView>
        </View>
        <Pressable style={styles.dismiss} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: colors.overlay,
  },
  panel: {
    width: "82%",
    maxWidth: 340,
    backgroundColor: colors.white,
    paddingTop: 18,
  },
  panelHead: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.brand,
  },
  brand: { fontSize: 16, fontWeight: "800", color: colors.text },
  body: { paddingBottom: 32 },
  group: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dept: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.accent,
    marginBottom: 8,
  },
  row: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowText: { fontSize: 15, fontWeight: "600", color: colors.text },
  footerLink: { paddingHorizontal: 16, paddingVertical: 14 },
  footerText: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.text,
  },
  dismiss: { flex: 1 },
});
