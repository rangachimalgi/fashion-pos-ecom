import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ShopMenu } from "@/components/ShopMenu";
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

export function StoreHeader({
  showBack = false,
  title,
}: {
  showBack?: boolean;
  title?: string;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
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
        <View style={styles.side}>
          {showBack ? (
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
              accessibilityLabel="Go back"
              style={styles.iconBtn}
            >
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setMenuOpen(true)}
              hitSlop={8}
              accessibilityLabel="Open menu"
              style={styles.iconBtn}
            >
              <Ionicons name="menu" size={24} color={colors.text} />
            </Pressable>
          )}
        </View>

        <Pressable onPress={() => router.push("/")} style={styles.logoWrap}>
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : (
            <Image
              source={require("../assets/brand/logo-header.jpg")}
              style={styles.logo}
              contentFit="contain"
            />
          )}
        </Pressable>

        <View style={[styles.side, styles.sideRight]}>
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
            onSubmitEditing={() => router.push("/")}
          />
        </View>
      ) : null}

      <View style={styles.promo}>
        <Text style={styles.promoText}>Homegrown Indian brand</Text>
      </View>

      <ShopMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  bar: {
    height: 56,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  side: {
    minWidth: 96,
    flexDirection: "row",
    alignItems: "center",
  },
  sideRight: {
    justifyContent: "flex-end",
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  logoWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 78,
    height: 48,
  },
  title: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.text,
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 1,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.rose,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: "800",
  },
  search: {
    marginHorizontal: 12,
    marginBottom: 10,
    height: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    paddingVertical: 0,
  },
  promo: {
    backgroundColor: colors.promo,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  promoText: {
    textAlign: "center",
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
});
