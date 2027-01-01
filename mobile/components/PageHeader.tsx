import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/constants/theme";
import { useCartStore } from "@/store/useCartStore";
import { useShopStore } from "@/store/useShopStore";
import { useWishlistStore } from "@/store/useWishlistStore";

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 9 ? "9+" : count}</Text>
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  showBack = true,
  showSearch = true,
}: {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  showSearch?: boolean;
}) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);
  const wishlistCount = useWishlistStore((state) => state.items.length);
  const bagCount = useCartStore((state) =>
    state.cart.reduce((sum, item) => sum + item.quantity, 0)
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {showBack ? (
          <Pressable
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/");
            }}
            hitSlop={8}
            accessibilityLabel="Go back"
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.iconBtn} />
        )}
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          {showSearch ? (
            <Pressable
              onPress={() => setSearchOpen((open) => !open)}
              hitSlop={8}
              accessibilityLabel="Search"
              style={styles.iconBtn}
            >
              <Ionicons
                name={searchOpen ? "close" : "search-outline"}
                size={22}
                color={colors.text}
              />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push("/wishlist")}
            hitSlop={8}
            accessibilityLabel="Wishlist"
            style={styles.iconBtn}
          >
            <Ionicons name="heart-outline" size={22} color={colors.text} />
            <Badge count={wishlistCount} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/bag")}
            hitSlop={8}
            accessibilityLabel="Bag"
            style={styles.iconBtn}
          >
            <Ionicons name="bag-outline" size={22} color={colors.text} />
            <Badge count={bagCount} />
          </Pressable>
        </View>
      </View>
      {searchOpen ? (
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search styles, brands, colors..."
            placeholderTextColor={colors.textSubtle}
            style={styles.input}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  bar: {
    minHeight: 56,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  titles: { flex: 1, paddingHorizontal: 4 },
  title: { fontSize: 18, fontWeight: "800", color: colors.text },
  subtitle: { marginTop: 1, fontSize: 12, color: colors.textMuted },
  actions: { flexDirection: "row", alignItems: "center" },
  badge: {
    position: "absolute",
    top: 2,
    right: 1,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.white, fontSize: 9, fontWeight: "800" },
  search: {
    marginHorizontal: 12,
    marginBottom: 10,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: 0 },
});
