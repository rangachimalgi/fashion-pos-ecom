import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "@/constants/theme";

export type SortKey = "recommended" | "newest" | "price-asc" | "price-desc";

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: "recommended", label: "Recommended" },
  { id: "newest", label: "Newest first" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
];

export function SortFilterBar({
  sortOpen,
  filterOpen,
  sort,
  inStockOnly,
  onOpenSort,
  onOpenFilter,
  onClose,
  onSort,
  onToggleStock,
}: {
  sortOpen: boolean;
  filterOpen: boolean;
  sort: SortKey;
  inStockOnly: boolean;
  onOpenSort: () => void;
  onOpenFilter: () => void;
  onClose: () => void;
  onSort: (value: SortKey) => void;
  onToggleStock: () => void;
}) {
  return (
    <>
      <View style={styles.fab}>
        <Pressable style={styles.fabBtn} onPress={onOpenSort}>
          <Ionicons name="swap-vertical" size={16} color={colors.text} />
          <Text style={styles.fabText}>SORT</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable style={styles.fabBtn} onPress={onOpenFilter}>
          <Ionicons name="options-outline" size={16} color={colors.text} />
          <Text style={styles.fabText}>FILTER</Text>
          {inStockOnly ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>

      <Modal visible={sortOpen || filterOpen} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={styles.overlay} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>{sortOpen ? "Sort by" : "Filter"}</Text>
            {sortOpen
              ? SORT_OPTIONS.map((option) => (
                  <Pressable
                    key={option.id}
                    style={styles.option}
                    onPress={() => {
                      onSort(option.id);
                      onClose();
                    }}
                  >
                    <Text style={styles.optionText}>{option.label}</Text>
                    {sort === option.id ? (
                      <Ionicons name="checkmark" size={18} color={colors.accent} />
                    ) : null}
                  </Pressable>
                ))
              : (
                <Pressable style={styles.option} onPress={onToggleStock}>
                  <Text style={styles.optionText}>In stock only</Text>
                  <Ionicons
                    name={inStockOnly ? "checkbox" : "square-outline"}
                    size={20}
                    color={inStockOnly ? colors.accent : colors.textMuted}
                  />
                </Pressable>
              )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    alignSelf: "center",
    bottom: 16,
    flexDirection: "row",
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    shadowColor: "#1F2430",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabBtn: {
    minWidth: 108,
    height: 44,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  fabText: { fontSize: 12, fontWeight: "800", letterSpacing: 0.6, color: colors.text },
  divider: { width: 1, backgroundColor: colors.borderStrong, marginVertical: 10 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 28,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 8,
  },
  option: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionText: { fontSize: 15, color: colors.text, fontWeight: "600" },
});
