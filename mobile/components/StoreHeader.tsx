import { PageHeader } from "@/components/PageHeader";

export function StoreHeader({
  showBack = false,
  title,
}: {
  showBack?: boolean;
  title?: string;
}) {
  return (
    <PageHeader
      title={title ?? "Eshwari Vastra"}
      showBack={showBack}
      showSearch
    />
  );
}
