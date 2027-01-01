import { create } from "zustand";
import type { StoreDepartment, StoreScope } from "@/constants/categories";

type ShopState = {
  department: StoreDepartment;
  homeScope: StoreScope;
  searchQuery: string;
  setDepartment: (department: StoreDepartment) => void;
  setHomeScope: (scope: StoreScope) => void;
  setSearchQuery: (value: string) => void;
};

export const useShopStore = create<ShopState>((set) => ({
  department: "Men",
  homeScope: "All",
  searchQuery: "",
  setDepartment: (department) => set({ department, homeScope: department }),
  setHomeScope: (homeScope) =>
    set((state) => ({
      homeScope,
      department: homeScope === "All" ? state.department : homeScope,
    })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}));
