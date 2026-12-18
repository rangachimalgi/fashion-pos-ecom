import { STORE_TAG_BRAND } from "@/lib/storeTag";
import type { HangTag } from "@/lib/storeTag";
import { TagBarcode } from "@/components/admin/TagBarcode";

/** One sticker: 45 x 24.6 mm. Content is packed from the top so the bars are not clipped and size/price sit just under them. */
export function ProductHangTag({ tag }: { tag: HangTag }) {
  const name = tag.name.trim();
  const title =
    name && name.toUpperCase() !== tag.code.toUpperCase() ? `${tag.code} ${name}` : tag.code;

  return (
    <div className="product-hang-tag box-border flex h-[24.6mm] w-[45mm] flex-col overflow-hidden bg-white px-[1.2mm] pt-[1.2mm] pb-[0.6mm] text-black font-[Arial,Helvetica,sans-serif]">
      <p className="truncate text-center text-[6px] font-black uppercase leading-none tracking-wide">
        {STORE_TAG_BRAND}
      </p>
      <div className="mt-[0.4mm] flex h-[10mm] shrink-0 items-center justify-center">
        {tag.barcode ? <TagBarcode value={tag.barcode} /> : null}
      </div>
      <p className="mt-[0.4mm] truncate text-[7px] font-black uppercase leading-none">{title}</p>
      {tag.detail ? (
        <p className="mt-[0.3mm] truncate text-[6.5px] font-black uppercase leading-none">{tag.detail}</p>
      ) : null}
      <div className="mt-[0.6mm] flex items-end justify-between gap-1">
        <p className="text-[10px] font-black leading-none">{tag.size}</p>
        <p className="text-right text-[8px] font-black leading-none">
          MRP: <span className="text-[11px]">{tag.rateLabel}</span>
        </p>
      </div>
    </div>
  );
}
