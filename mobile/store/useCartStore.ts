import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { appStorage } from "@/lib/storage";
import type { CompleteProduct, ProductVariant } from "@/types/product";

export interface CartItem {
  product: Omit<CompleteProduct, "variants">;
  variant: ProductVariant;
  quantity: number;
}

interface CartState {
  cart: CartItem[];
  addItemToCart: (product: CompleteProduct, variant: ProductVariant) => void;
  incrementItem: (variantId: string) => void;
  decrementItem: (variantId: string) => void;
  removeItemFromCart: (variantId: string) => void;
  clearCart: () => void;
  getGrandTotal: () => number;
  getItemCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      cart: [],

      addItemToCart: (product, variant) => {
        set((state) => {
          const existingItemIndex = state.cart.findIndex(
            (item) => item.variant.id === variant.id
          );

          if (existingItemIndex > -1) {
            const updatedCart = [...state.cart];
            updatedCart[existingItemIndex] = {
              ...updatedCart[existingItemIndex],
              quantity: updatedCart[existingItemIndex].quantity + 1,
            };
            return { cart: updatedCart };
          }

          const { variants, ...productWithoutVariants } = product;
          return {
            cart: [
              ...state.cart,
              { product: productWithoutVariants, variant, quantity: 1 },
            ],
          };
        });
      },

      incrementItem: (variantId) => {
        set((state) => ({
          cart: state.cart.map((item) =>
            item.variant.id === variantId
              ? { ...item, quantity: item.quantity + 1 }
              : item
          ),
        }));
      },

      decrementItem: (variantId) => {
        set((state) => ({
          cart: state.cart
            .map((item) =>
              item.variant.id === variantId
                ? { ...item, quantity: item.quantity - 1 }
                : item
            )
            .filter((item) => item.quantity > 0),
        }));
      },

      removeItemFromCart: (variantId) => {
        set((state) => ({
          cart: state.cart.filter((item) => item.variant.id !== variantId),
        }));
      },

      clearCart: () => set({ cart: [] }),

      getGrandTotal: () =>
        get().cart.reduce(
          (sum, item) => sum + Number(item.product.base_price) * item.quantity,
          0
        ),

      getItemCount: () => get().cart.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: "eshwari-bag",
      storage: createJSONStorage(() => appStorage),
    }
  )
);
