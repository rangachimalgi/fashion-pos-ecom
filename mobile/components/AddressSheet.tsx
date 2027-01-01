import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "@/constants/theme";
import {
  emptyShipping,
  normalizedShipping,
  validateShipping,
  type ShippingDetails,
} from "@/lib/shipping";
import { useAddressStore } from "@/store/useAddressStore";

export function AddressSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const saved = useAddressStore((state) => state.details);
  const setDetails = useAddressStore((state) => state.setDetails);
  const [form, setForm] = useState<ShippingDetails>(saved ?? emptyShipping());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(saved ?? emptyShipping());
      setError(null);
    }
  }, [open, saved]);

  const update = (key: keyof ShippingDetails, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = () => {
    const next = normalizedShipping(form);
    const message = validateShipping(next);
    if (message) {
      setError(message);
      return;
    }
    setDetails(next);
    onClose();
  };

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.dismiss} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>Delivery location</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          {(
            [
              ["customer_name", "Full name"],
              ["customer_phone", "Mobile number"],
              ["address_line1", "House / street"],
              ["address_line2", "Apartment, landmark"],
              ["city", "City"],
              ["state", "State"],
              ["pincode", "Pincode"],
            ] as const
          ).map(([key, placeholder]) => (
            <TextInput
              key={key}
              value={form[key]}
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
          <Pressable style={styles.save} onPress={save}>
            <Text style={styles.saveText}>Save address</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: colors.overlay,
  },
  dismiss: { flex: 1 },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    gap: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: { fontSize: 16, fontWeight: "800", color: colors.text },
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
  save: {
    marginTop: 4,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: colors.white, fontWeight: "800" },
});
