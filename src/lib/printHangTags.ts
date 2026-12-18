import type { HangTag } from "@/lib/storeTag";

/** A sticker position on the sheet: a tag, or null for a sticker that is left blank. */
export type TagSlot = HangTag | null;

export function chunkHangTagRows(slots: TagSlot[]) {
  const rows: Array<{ left: TagSlot; right: TagSlot }> = [];
  for (let i = 0; i < slots.length; i += 2) {
    rows.push({ left: slots[i], right: slots[i + 1] ?? null });
  }
  return rows;
}

// Driver paper (USER) is 101.6 x 152.4 mm, two stickers per row.
export const PAGE_HEIGHT_MM = 152; // a hair under 152.4 so a page never spills onto an extra sheet
export const TAG_HEIGHT_MM = 24.6;

/**
 * How many sticker rows fit on one sheet. The last row needs no gap after it,
 * so a sheet with 5 rows of stickers really holds 5 (not 4).
 */
export function rowsPerSheet(pitchMm: number, topMm: number) {
  const pitch = Math.max(TAG_HEIGHT_MM + 0.5, pitchMm);
  const room = PAGE_HEIGHT_MM - Math.max(0, topMm) - TAG_HEIGHT_MM;
  return Math.max(1, Math.floor(room / pitch) + 1);
}

/**
 * How far the printer should feed for this many sticker rows.
 * A full sheet stays on the driver page. A short run stops after the last
 * printed row, so the blank stickers under it are not pulled out.
 */
export function sheetHeightMm(rowCount: number, topMm: number, pitchMm: number) {
  const pitch = Math.max(TAG_HEIGHT_MM + 0.5, pitchMm);
  const top = Math.max(0, topMm);
  const rows = Math.max(1, rowCount);
  const throughLastGap = top + rows * pitch;
  const throughLastSticker = top + (rows - 1) * pitch + TAG_HEIGHT_MM;
  const used = throughLastGap <= PAGE_HEIGHT_MM ? throughLastGap : throughLastSticker;
  return Math.round(Math.min(PAGE_HEIGHT_MM, used) * 10) / 10;
}

export function printHangTags() {
  const previousTitle = document.title;
  const style = document.createElement("style");
  style.setAttribute("data-hangtags-print", "true");
  const pages = [...document.querySelectorAll<HTMLElement>(".tag-print-page")];
  const rules = pages.map((page, index) => {
    const name = `hangtag-p${index}`;
    page.style.setProperty("page", name);
    const height = page.dataset.sheetHeight || String(PAGE_HEIGHT_MM);
    // A hair taller than the box so rounding never spills a blank sheet.
    const paper = Math.min(152.4, Number(height) + 0.4);
    return `@page ${name} { size: 101.6mm ${paper}mm; margin: 0; }`;
  });
  style.textContent = `@media print { ${rules.join("\n")} }`;
  document.head.appendChild(style);
  document.documentElement.classList.add("print-hangtags");
  document.title = " ";

  // window.print() returns before the sheet is captured. Taking the sticker
  // layout off here made the tags print on the receipt paper size.
  const done = () => {
    document.documentElement.classList.remove("print-hangtags");
    document.title = previousTitle;
    style.remove();
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  requestAnimationFrame(() => window.print());
}
