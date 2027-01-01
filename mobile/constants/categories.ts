export const STORE_DEPARTMENTS = ["Men", "Women", "Kids"] as const;
export type StoreDepartment = (typeof STORE_DEPARTMENTS)[number];

export const STORE_SCOPES = ["All", "Men", "Women", "Kids"] as const;
export type StoreScope = (typeof STORE_SCOPES)[number];

export type CategoryMeta = {
  id: string;
  label: string;
  image: string;
  accent: string;
  accentSoft: string;
  tagline: string;
};

export const DEPARTMENT_CATEGORIES: Record<StoreDepartment, readonly CategoryMeta[]> = {
  Men: [
    {
      id: "Tshirts",
      label: "Tshirts",
      image: "/categories/tshirts.jpg",
      accent: "#C4A574",
      accentSoft: "#F3E8D8",
      tagline: "Everyday fits, clean drops.",
    },
    {
      id: "Shirts",
      label: "Shirts",
      image: "/categories/shirts.jpg",
      accent: "#BB802A",
      accentSoft: "#F6E7D0",
      tagline: "Sharp layers for every day.",
    },
    {
      id: "Jeans",
      label: "Jeans",
      image: "/categories/jeans.jpg",
      accent: "#3D4F66",
      accentSoft: "#E4E9F0",
      tagline: "Denim that holds its shape.",
    },
    {
      id: "Hoodies",
      label: "Hoodies",
      image: "/categories/hoodies.jpg",
      accent: "#6B4F3A",
      accentSoft: "#EFE6DE",
      tagline: "Soft weight, easy street.",
    },
  ],
  Women: [
    {
      id: "Tops",
      label: "Tops",
      image: "/categories/tshirts.jpg",
      accent: "#C45B7A",
      accentSoft: "#F8E6EC",
      tagline: "Light layers, easy polish.",
    },
    {
      id: "Dresses",
      label: "Dresses",
      image: "/categories/shirts.jpg",
      accent: "#8B5A8C",
      accentSoft: "#F3E8F4",
      tagline: "From brunch to evening.",
    },
    {
      id: "Kurtis",
      label: "Kurtis",
      image: "/categories/hoodies.jpg",
      accent: "#B56B45",
      accentSoft: "#F6E9E0",
      tagline: "Everyday ethnic, soft drape.",
    },
    {
      id: "Jeans",
      label: "Jeans",
      image: "/categories/jeans.jpg",
      accent: "#4A5F7A",
      accentSoft: "#E8EEF5",
      tagline: "Fits that move with you.",
    },
  ],
  Kids: [
    {
      id: "Tshirts",
      label: "Tshirts",
      image: "/categories/tshirts.jpg",
      accent: "#3D9B8F",
      accentSoft: "#E3F5F2",
      tagline: "Play-ready color and comfort.",
    },
    {
      id: "Shorts",
      label: "Shorts",
      image: "/categories/shirts.jpg",
      accent: "#E0A106",
      accentSoft: "#FFF4D6",
      tagline: "Easy moves all day.",
    },
    {
      id: "Dresses",
      label: "Dresses",
      image: "/categories/hoodies.jpg",
      accent: "#E07A5F",
      accentSoft: "#FDECE7",
      tagline: "Soft prints, little joy.",
    },
    {
      id: "Sets",
      label: "Sets",
      image: "/categories/jeans.jpg",
      accent: "#5B6C8F",
      accentSoft: "#E8ECF5",
      tagline: "Matched outfits, zero fuss.",
    },
  ],
};

export function getCategoriesForDepartment(
  department: StoreDepartment
): readonly CategoryMeta[] {
  return DEPARTMENT_CATEGORIES[department];
}

export function departmentToSlug(department: StoreDepartment | StoreScope): string {
  return department.toLowerCase();
}

export function categoryToSlug(category: string): string {
  return category.toLowerCase().replace(/\s+/g, "-");
}

export function parseDepartmentSlug(slug: string): StoreDepartment | null {
  const match = STORE_DEPARTMENTS.find((d) => d.toLowerCase() === slug.toLowerCase());
  return match ?? null;
}

export function parseScopeSlug(slug: string): StoreScope | null {
  const match = STORE_SCOPES.find((d) => d.toLowerCase() === slug.toLowerCase());
  return match ?? null;
}

function isDepartment(value: string): value is StoreDepartment {
  return (STORE_DEPARTMENTS as readonly string[]).includes(value);
}

export function productMatchesDepartment(
  product: { department?: string | null; category?: string | null },
  department: StoreDepartment | StoreScope
): boolean {
  if (department === "All") return true;

  const dept = product.department?.trim();
  if (dept) return dept === department;

  const legacy = product.category?.trim();
  if (legacy && isDepartment(legacy)) return legacy === department;

  return department === "Men";
}

export function productMatchesProductCategory(
  product: { category?: string | null },
  productCategory: string | null
): boolean {
  if (!productCategory) return true;

  const raw = product.category?.trim();
  if (!raw || isDepartment(raw)) return false;

  const normalized = raw.toLowerCase().replace(/[\s_-]/g, "");
  const target = productCategory.toLowerCase().replace(/[\s_-]/g, "");
  return normalized === target;
}

export function productTypeLabel(product: { category?: string | null }): string | null {
  const value = product.category?.trim();
  if (!value) return null;
  if ((STORE_DEPARTMENTS as readonly string[]).includes(value)) return null;
  return value;
}
