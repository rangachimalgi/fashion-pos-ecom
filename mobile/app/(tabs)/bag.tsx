import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageHeader } from "@/components/PageHeader";
import { colors, radius } from "@/constants/theme";
import { submitOnlineOrder } from "@/lib/checkout";
import { formatPrice } from "@/lib/money";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import {
  emptyShipping,
  normalizedShipping,
  validateShipping,
  type ShippingDetails,
} from "@/lib/shipping";
import { useAddressStore } from "@/store/useAddressStore";
import { useCartStore } from "@/store/useCartStore";

export default function BagScreen() {
  const cart = useCartStore((state) => state.cart);
  const incrementItem = useCartStore((state) => state.incrementItem);
  const decrementItem = useCartStore((state) => state.decrementItem);
  const removeItemFromCart = useCartStore((state) => state.removeItemFromCart);
  const clearCart = useCartStore((state) => state.clearCart);
  const total = useCartStore((state) => state.getGrandTotal());
  const savedAddress = useAddressStore((state) => state.details);
  const setSavedAddress = useAddressStore((state) => state.setDetails);

  const [shipping, setShipping] = useState<ShippingDetails>(
    savedAddress ?? emptyShipping()
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ orderId: string; total: number } | null>(null);

  const update = (key: keyof ShippingDetails, value: string) => {
    setShipping((current) => ({ ...current, [key]: value }));
  };

  const checkout = async () => {
    const shippingError = validateShipping(shipping);
    if (shippingError) {
      setError(shippingError);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await submitOnlineOrder({
        payment_method: "UPI",
        items: cart.map((item) => ({
          variant_id: item.variant.id,
          quantity: item.quantity,
        })),
        shipping: normalizedShipping(shipping),
      });
      setSavedAddress(normalizedShipping(shipping));
      clearCart();
      setReceipt({ orderId: result.order_id, total: result.total_amount });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <PageHeader title="Bag" showBack={false} showSearch={false} />
        <View style={styles.receipt}>
          <Text style={styles.title}>Order placed</Text>
          <Text style={styles.sub}>#{receipt.orderId.slice(0, 8)}</Text>
          <Text style={styles.total}>{formatPrice(receipt.total)}</Text>
          <Pressable style={styles.primary} onPress={() => setReceipt(null)}>
            <Text style={styles.primaryText}>Continue shopping</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PageHeader
        title="Bag"
        subtitle={
          cart.length === 0 ? "Your bag is empty." : `${cart.length} styles · ${formatPrice(total)}`
        }
        showBack={false}
        showSearch={false}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {cart.map((item) => {
          const image = getProductPrimaryImage(item.product);
          return (
            <View key={item.variant.id} style={styles.line}>
              <Image
                source={resolveImageSource(image)}
                style={styles.thumb}
                contentFit="cover"
              />
              <View style={styles.lineCopy}>
                <Text style={styles.brand}>{item.product.brand}</Text>
                <Text style={styles.name}>{item.product.name}</Text>
                <Text style={styles.meta}>
                  {item.variant.color} · {item.variant.size}
                </Text>
                <Text style={styles.price}>{formatPrice(item.product.base_price)}</Text>
                <View style={styles.qtyRow}>
                  <Pressable
                    style={styles.qtyBtn}
                    onPress={() => decrementItem(item.variant.id)}
                  >
                    <Text style={styles.qtyBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.qty}>{item.quantity}</Text>
                  <Pressable
                    style={styles.qtyBtn}
                    onPress={() => incrementItem(item.variant.id)}
                  >
                    <Text style={styles.qtyBtnText}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => removeItemFromCart(item.variant.id)}>
                    <Text style={styles.remove}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}

        {cart.length > 0 ? (
          <View style={styles.form}>
            <Text style={styles.formTitle}>Delivery</Text>
            {(
              [
                ["customer_name", "Full name"],
                ["customer_phone", "Mobile number"],
                ["address_line1", "Address"],
                ["address_line2", "Apartment, landmark"],
                ["city", "City"],
                ["state", "State"],
                ["pincode", "Pincode"],
              ] as const
            ).map(([key, placeholder]) => (
              <TextInput
                key={key}
                value={shipping[key]}
                onChangeText={(value) => update(key, value)}
                placeholder={placeholder}
                placeholderTextColor={colors.textSubtle}
                style={styles.input}
                keyboardType={
                  key === "customer_phone" || key === "pincode" ? "number-pad" : "default"
                }
              />
            ))}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Pressable
              style={[styles.primary, submitting && styles.disabled]}
              onPress={checkout}
              disabled={submitting}
            >
              <Text style={styles.primaryText}>
                {submitting ? "Placing order…" : `Place order · ${formatPrice(total)}`}
              </Text>
            </Pressable>
            <Text style={styles.hint}>
              We will confirm your order after checkout. Keep your phone nearby for delivery updates.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  header: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 8 },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
  },
  sub: { marginTop: 4, color: colors.textMuted },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  line: {
    flexDirection: "row",
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  thumb: {
    width: 84,
    height: 112,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  lineCopy: { flex: 1, gap: 2 },
  brand: { fontWeight: "800", color: colors.text },
  name: { color: colors.textMuted, fontSize: 13 },
  meta: { color: colors.textSubtle, fontSize: 12 },
  price: { marginTop: 4, fontWeight: "800", color: colors.text },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnText: { fontSize: 16, fontWeight: "700", color: colors.text },
  qty: { minWidth: 16, textAlign: "center", fontWeight: "800" },
  remove: { marginLeft: "auto", color: colors.rose, fontWeight: "700", fontSize: 12 },
  form: { gap: 10, marginTop: 8 },
  formTitle: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    color: colors.text,
    backgroundColor: colors.white,
  },
  error: { color: colors.rose, fontWeight: "600" },
  primary: {
    marginTop: 6,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.6 },
  primaryText: {
    color: colors.white,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  hint: { color: colors.textSubtle, fontSize: 12, lineHeight: 18 },
  receipt: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  total: { fontSize: 28, fontWeight: "900", color: colors.text, marginBottom: 12 },
});
