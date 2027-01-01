import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AddressSheet } from "@/components/AddressSheet";
import { ShopMenu } from "@/components/ShopMenu";
import { colors } from "@/constants/theme";
import { formatDeliveryLine, useAddressStore } from "@/store/useAddressStore";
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

export function HomeHeader() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);
  const details = useAddressStore((state) => state.details);
  const wishlistCount = useWishlistStore((state) => state.items.length);

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => setAddressOpen(true)}
          style={styles.location}
          accessibilityLabel="Change delivery location"
        >
          <Text style={styles.locationText} numberOfLines={1}>
            {formatDeliveryLine(details)}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.text} />
        </Pressable>
        <View style={styles.icons}>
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
            onPress={() => setMenuOpen(true)}
            hitSlop={8}
            accessibilityLabel="Account menu"
            style={styles.iconBtn}
          >
            <Ionicons name="person-outline" size={22} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.search}>
        <View style={styles.logoMark}>
          <Text style={styles.logoText}>EV</Text>
        </View>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder='Search "Tops"'
          placeholderTextColor={colors.textSubtle}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {searchQuery ? (
          <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textSubtle} />
          </Pressable>
        ) : (
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        )}
      </View>

      <ShopMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <AddressSheet open={addressOpen} onClose={() => setAddressOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.canvas,
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  location: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  locationText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  icons: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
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
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: "800",
  },
  search: {
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#1F2430",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  logoMark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#6B1D2A",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    color: "#F6E7D0",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    paddingVertical: 0,
  },
});
