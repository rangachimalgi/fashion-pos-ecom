import AsyncStorage from "@react-native-async-storage/async-storage";

const memory = new Map<string, string>();

export const appStorage = {
  getItem: async (name: string) => {
    if (typeof window === "undefined") return memory.get(name) ?? null;
    return AsyncStorage.getItem(name);
  },
  setItem: async (name: string, value: string) => {
    if (typeof window === "undefined") {
      memory.set(name, value);
      return;
    }
    await AsyncStorage.setItem(name, value);
  },
  removeItem: async (name: string) => {
    if (typeof window === "undefined") {
      memory.delete(name);
      return;
    }
    await AsyncStorage.removeItem(name);
  },
};
