import { useState } from "react";
import { Platform, useWindowDimensions, type LayoutChangeEvent } from "react-native";

export const WEB_PHONE_WIDTH = 480;

export function useLayoutWidth() {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" ? Math.min(width, WEB_PHONE_WIDTH) : width;
}

export function useMeasuredWidth() {
  const fallback = useLayoutWidth();
  const [width, setWidth] = useState(fallback);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0 && next !== width) setWidth(next);
  };

  return { width, onLayout };
}

export function productGridMetrics(width: number) {
  const pad = 8;
  const gap = 8;
  const cardWidth = (width - pad * 2 - gap) / 2;
  return { pad, gap, cardWidth };
}

export function categoryTileMetrics(width: number) {
  const pad = 12;
  const gap = 8;
  const tileWidth = (width - pad * 2 - gap * 2) / 3;
  return { pad, gap, tileWidth };
}
