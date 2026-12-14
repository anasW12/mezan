import type { Product } from "@/types";

export interface QuotationLine {
  id: string;
  productId?: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export interface StampPosition {
  /** Horizontal center percentage across the A4 sheet (left 0 -> right 100). */
  x: number;
  /** Vertical center percentage down the A4 sheet (top 0 -> bottom 100). */
  y: number;
}

export const DEFAULT_STAMP_POSITION: StampPosition = {
  x: 22,
  y: 83,
};

export function clampStampPosition(pos: StampPosition): StampPosition {
  return {
    x: Math.round(Math.min(88, Math.max(12, pos.x)) * 100) / 100,
    y: Math.round(Math.min(93, Math.max(8, pos.y)) * 100) / 100,
  };
}

export interface QuotationData {
  dateText: string;
  customerName: string;
  greetingText: string;
  introText: string;
  lines: QuotationLine[];
  terms: string[];
  closingText: string;
  showStamp: boolean;
  stampPosition: StampPosition;
}

export const DEFAULT_TERMS: string[] = [
  "السعر غير شامل ضريبة القيمة المضافة .",
  "التسليم خلال اسبوعين يوم من صدور أمر التوريد .",
  "التسليم مخازنا في القاهرة .",
  "مدة الإرتباط 15 يوم .",
];

export const DEFAULT_GREETING = "تحية طيبة وبعد...";
export const DEFAULT_INTRO =
  "تشرف شركة ماندكس للتجارة والتوريدات بتقديم عرض السعر الاتي طبقاً للشروط الموضحة:";
export const DEFAULT_CLOSING = "وافر التحية";

/**
 * Formats numbers using Western digits with thousands separators (e.g. 156,000).
 */
export function formatQuotationNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Formats a Date into Arabic month name with Western digits (e.g. "23 نوفمبر 2026").
 */
export function formatQuotationDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function createEmptyQuotationLine(): QuotationLine {
  return {
    id: `q-line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    unit: "كيلو",
    quantity: 1,
    unitPrice: 0,
  };
}

export function createQuotationLineFromProduct(
  product: Product
): QuotationLine {
  return {
    id: `q-line-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    name: product.name,
    unit: "كيلو",
    quantity: 1,
    unitPrice: product.sellingPrice,
  };
}

export function buildInitialQuotationData(
  selectedProducts: Product[] = []
): QuotationData {
  return {
    dateText: formatQuotationDate(new Date()),
    customerName: "مصنع الطائرات",
    greetingText: DEFAULT_GREETING,
    introText: DEFAULT_INTRO,
    lines:
      selectedProducts.length > 0
        ? selectedProducts.map(createQuotationLineFromProduct)
        : [createEmptyQuotationLine()],
    terms: [...DEFAULT_TERMS],
    closingText: DEFAULT_CLOSING,
    showStamp: true,
    stampPosition: { ...DEFAULT_STAMP_POSITION },
  };
}

export function isQuotationLineUntouched(line: QuotationLine): boolean {
  return (
    !line.productId &&
    line.name.trim() === "" &&
    line.quantity === 1 &&
    line.unitPrice === 0
  );
}

export function appendProductsToQuotationLines(
  existingLines: QuotationLine[],
  productsToAdd: Product[]
): QuotationLine[] {
  const newLines = productsToAdd.map(createQuotationLineFromProduct);
  const hasOnlyEmptyStarter =
    existingLines.length === 1 && isQuotationLineUntouched(existingLines[0]);
  return hasOnlyEmptyStarter ? newLines : [...existingLines, ...newLines];
}
