import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { appStorage } from "@/lib/storage";
import type { ShippingDetails } from "@/lib/shipping";

type AddressState = {
  details: ShippingDetails | null;
  setDetails: (details: ShippingDetails) => void;
  clear: () => void;
};

export const useAddressStore = create<AddressState>()(
  persist(
    (set) => ({
      details: null,
      setDetails: (details) => set({ details }),
      clear: () => set({ details: null }),
    }),
    {
      name: "eshwari-address",
      storage: createJSONStorage(() => appStorage),
    }
  )
);

export function formatDeliveryLine(details: ShippingDetails | null): string {
  if (!details) return "Add delivery location";
  const name = details.customer_name.trim();
  const place = [details.address_line1, details.city, details.pincode]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
  if (name && place) return `Deliver to ${name} - ${place}`;
  if (place) return `Deliver to ${place}`;
  if (name) return `Deliver to ${name}`;
  return "Add delivery location";
}
