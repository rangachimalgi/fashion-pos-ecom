import { Platform, useWindowDimensions } from "react-native";

export const WEB_PHONE_WIDTH = 480;

export function useLayoutWidth() {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" ? Math.min(width, WEB_PHONE_WIDTH) : width;
}
