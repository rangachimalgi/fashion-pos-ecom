import { create } from "zustand";
import type { StoreDepartment } from "@/constants/categories";

type ShopState = {
  department: StoreDepartment;
  searchQuery: string;
  setDepartment: (department: StoreDepartment) => void;
  setSearchQuery: (value: string) => void;
};

export const useShopStore = create<ShopState>((set) => ({
  department: "Men",
  searchQuery: "",
  setDepartment: (department) => set({ department }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}));
