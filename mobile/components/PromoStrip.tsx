import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { colors, radius } from "@/constants/theme";

export function PromoStrip({
  title = "New season styles",
  subtitle = "Fresh drops across Men, Women and Kids",
  action = "Shop now",
  href = "/shop",
}: {
  title?: string;
  subtitle?: string;
  action?: string;
  href?: string;
}) {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push(href as never)}
      style={styles.wrap}
    >
      <View style={styles.mark}>
        <Text style={styles.markText}>EV</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.action}>
        <Text style={styles.actionText}>{action}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 12,
    marginTop: 4,
    marginBottom: 8,
    minHeight: 64,
    borderRadius: radius.md,
    backgroundColor: colors.offerSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mark: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.offer,
    alignItems: "center",
    justifyContent: "center",
  },
  markText: {
    color: colors.white,
    fontWeight: "900",
    fontSize: 12,
  },
  copy: { flex: 1 },
  title: { fontSize: 14, fontWeight: "800", color: colors.text },
  subtitle: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  action: {
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionText: { fontSize: 12, fontWeight: "800", color: colors.text },
});
