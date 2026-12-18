import type { GalleryFilterCounts } from "./gallery-filter";

export interface GalleryFilterLabel {
  value: string;
  label: string;
}

const FILTER_LABELS: readonly GalleryFilterLabel[] = [
  { value: "all", label: "全部" },
  { value: "straight", label: "直道" },
  { value: "corner", label: "弯道" },
  { value: "challenge", label: "难点" },
];

export function galleryFilterButtons(counts: GalleryFilterCounts): Array<GalleryFilterLabel & { count: number; accessibleName: string }> {
  const source = counts && typeof counts === "object" ? counts : null;
  return FILTER_LABELS.map((item) => {
    const raw = source?.[item.value as keyof GalleryFilterCounts];
    const count = Number.isFinite(raw) && raw! > 0 ? Math.floor(raw!) : 0;
    return { ...item, count, accessibleName: `${item.label}筛选，${count} 个零件` };
  });
}
