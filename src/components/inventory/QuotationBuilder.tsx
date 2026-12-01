"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileText,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { QuotationDocument } from "@/components/inventory/QuotationDocument";
import {
  buildQuotationFileName,
  detectMobileFileShareSupport,
  generateQuotationPdfBlob,
  triggerBlobDownload,
} from "@/components/inventory/quotation-pdf";
import {
  appendProductsToQuotationLines,
  createEmptyQuotationLine,
  formatQuotationNumber,
  type QuotationData,
} from "@/components/inventory/quotation-types";
import { useToast } from "@/components/shared/ToastProvider";
import type { Product } from "@/types";

const A4_WIDTH_PX = 794;

interface QuotationBuilderProps {
  products: Product[];
  data: QuotationData;
  onChangeData: (updater: (prev: QuotationData) => QuotationData) => void;
  onReset: () => void;
}

export function QuotationBuilder({
  products,
  data,
  onChangeData,
  onReset,
}: QuotationBuilderProps) {
  const { showToast } = useToast();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const exportSheetRef = useRef<HTMLDivElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const pickerInputRef = useRef<HTMLInputElement | null>(null);

  const [productQuery, setProductQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [swapLineId, setSwapLineId] = useState<string | null>(null);
  const [quickPanelOpen, setQuickPanelOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportAction, setExportAction] = useState<"download" | "share" | null>(
    null
  );
  const [canShareMobile, setCanShareMobile] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const [sheetNaturalHeight, setSheetNaturalHeight] = useState(1123);

  useEffect(() => {
    setCanShareMobile(detectMobileFileShareSupport());
    const handleResize = () => {
      setCanShareMobile(detectMobileFileShareSupport());
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const container = previewContainerRef.current;
    const sheetEl = sheetRef.current;
    if (!container || !sheetEl) return;

    const updateLayout = () => {
      const availableWidth = container.clientWidth;
      if (availableWidth > 0 && availableWidth < A4_WIDTH_PX) {
        setPreviewScale(availableWidth / A4_WIDTH_PX);
      } else {
        setPreviewScale(1);
      }
      setSheetNaturalHeight(sheetEl.scrollHeight || 1123);
    };

    updateLayout();

    const observer = new ResizeObserver(updateLayout);
    observer.observe(container);
    observer.observe(sheetEl);

    return () => observer.disconnect();
  }, [data]);

  const matchingProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const handleSelectInventoryProduct = (product: Product) => {
    onChangeData((prev) => {
      if (swapLineId) {
        return {
          ...prev,
          lines: prev.lines.map((line) =>
            line.id === swapLineId
              ? {
                  ...line,
                  productId: product.id,
                  name: product.name,
                  unitPrice: product.sellingPrice,
                }
              : line
          ),
        };
      }

      return {
        ...prev,
        lines: appendProductsToQuotationLines(prev.lines, [product]),
      };
    });

    setSwapLineId(null);
    setProductQuery("");
    setPickerOpen(false);
    showToast(`تمت إضافة "${product.name}" إلى عرض السعر`);
  };

  const handleAddBlankLine = () => {
    onChangeData((prev) => ({
      ...prev,
      lines: [...prev.lines, createEmptyQuotationLine()],
    }));
  };

  const handleRequestSwapProduct = (lineId: string) => {
    setSwapLineId(lineId);
    setPickerOpen(true);
    setProductQuery("");
    window.setTimeout(() => {
      pickerInputRef.current?.focus();
      pickerInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 50);
  };

  const prepareExportElement = async (): Promise<HTMLElement | null> => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setIsExporting(true);
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const el = exportSheetRef.current?.querySelector(
      '[data-quotation-sheet="true"]'
    ) as HTMLElement | null;
    return el;
  };

  const runPdfExport = async (mode: "download" | "share") => {
    if (exportAction) return;
    setExportAction(mode);
    try {
      const sheetEl = await prepareExportElement();
      if (!sheetEl) {
        throw new Error("تعذر العثور على مستند عرض السعر");
      }
      const pdfBlob = await generateQuotationPdfBlob(sheetEl);
      const fileName = buildQuotationFileName(data.customerName);

      if (mode === "share") {
        const pdfFile = new File([pdfBlob], fileName, {
          type: "application/pdf",
        });
        if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({
            files: [pdfFile],
            title: data.customerName
              ? `عرض سعر - ${data.customerName}`
              : "عرض سعر - Mandex",
          });
          return;
        }
      }

      triggerBlobDownload(pdfBlob, fileName);
      showToast(
        mode === "share"
          ? "تم تنزيل ملف PDF للمشاركة عبر واتساب"
          : "تم تنزيل ملف عرض السعر بصيغة PDF بنجاح"
      );
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      showToast(
        mode === "share"
          ? "تعذر مشاركة ملف PDF عبر واتساب"
          : "تعذر إنشاء ملف PDF، يرجى المحاولة مرة أخرى",
        "error"
      );
    } finally {
      setIsExporting(false);
      setExportAction(null);
    }
  };

  const handlePrint = async () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
    window.print();
  };

  const scaledContainerHeight =
    previewScale < 1 ? Math.ceil(sheetNaturalHeight * previewScale) : undefined;

  return (
    <div className="space-y-4">
      {/* Control Toolbar (hidden on print & PDF export) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Inventory Product Search Picker */}
          <div className="relative flex-1 lg:max-w-md">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-400" />
                <input
                  ref={pickerInputRef}
                  type="text"
                  value={productQuery}
                  onFocus={() => setPickerOpen(true)}
                  onChange={(e) => {
                    setProductQuery(e.target.value);
                    setPickerOpen(true);
                  }}
                  placeholder={
                    swapLineId
                      ? "اختر بديلًا من المخزون للبند المحدد..."
                      : "ابحث واختر منتجًا من المخزون لإضافته..."
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pe-8 ps-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1a365d] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1a365d]/15"
                />
                {(pickerOpen || swapLineId || productQuery) && (
                  <button
                    type="button"
                    aria-label="إغلاق قائمة المنتجات"
                    onClick={() => {
                      setPickerOpen(false);
                      setSwapLineId(null);
                      setProductQuery("");
                    }}
                    className="absolute inset-y-0 end-2 my-auto flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddBlankLine}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#1a365d]"
              >
                <Plus className="h-4 w-4 text-[#d97706]" />
                <span>سطر يدوي</span>
              </button>
            </div>

            {pickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => {
                    setPickerOpen(false);
                    setSwapLineId(null);
                  }}
                />
                <div className="absolute start-0 top-full z-20 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {products.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      لا توجد منتجات في المخزون حاليًا — يمكنك استخدام &quot;سطر
                      يدوي&quot;.
                    </div>
                  ) : matchingProducts.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      لا توجد أصناف مطابقة للبحث.
                    </div>
                  ) : (
                    matchingProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => handleSelectInventoryProduct(product)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-800">
                            {product.name}
                          </div>
                          <div className="text-xs text-slate-400">
                            المتاح: {formatQuotationNumber(product.stockQuantity)}
                          </div>
                        </div>
                        <div className="shrink-0 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-[#b45309] tabular-nums">
                          {formatQuotationNumber(product.sellingPrice)} ج.م
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* Export / Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickPanelOpen((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <span>{quickPanelOpen ? "إخفاء محرر البيانات" : "محرر سريع"}</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              title="إعادة ضبط النموذج"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">إعادة ضبط</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={exportAction !== null}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <Printer className="h-4 w-4 text-slate-600" />
              <span>طباعة</span>
            </button>

            <button
              type="button"
              onClick={() => runPdfExport("download")}
              disabled={exportAction !== null}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1a365d] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0f2342] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>
                {exportAction === "download"
                  ? "جاري تجهيز PDF..."
                  : "تنزيل PDF"}
              </span>
            </button>

            {canShareMobile && (
              <button
                type="button"
                onClick={() => runPdfExport("share")}
                disabled={exportAction !== null}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                <Share2 className="h-4 w-4" />
                <span>
                  {exportAction === "share"
                    ? "جاري التجهيز..."
                    : "إرسال للواتساب"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Helpful hint */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <PencilLine className="h-3.5 w-3.5 shrink-0 text-[#d97706]" />
            <span>
              اضغط مباشرة على أي نص أو رقم داخل ورقة عرض السعر لتعديله قبل تنزيل
              الـ PDF، أو استخدم المحرر السريع.
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <FileText className="h-3.5 w-3.5 text-[#1a365d]" />
            عدد البنود: {formatQuotationNumber(data.lines.length)}
          </span>
        </div>

        {/* Optional Quick Editor Panel (handy especially on mobile) */}
        {quickPanelOpen && (
          <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  التاريخ
                </label>
                <input
                  type="text"
                  value={data.dateText}
                  onChange={(e) =>
                    onChangeData((prev) => ({
                      ...prev,
                      dateText: e.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#1a365d] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  السادة (اسم العميل / الشركة)
                </label>
                <input
                  type="text"
                  value={data.customerName}
                  onChange={(e) =>
                    onChangeData((prev) => ({
                      ...prev,
                      customerName: e.target.value,
                    }))
                  }
                  placeholder="اسم العميل..."
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#1a365d] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  بنود عرض السعر
                </span>
                <button
                  type="button"
                  onClick={handleAddBlankLine}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1a365d] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة بند</span>
                </button>
              </div>
              {data.lines.map((line, idx) => (
                <div
                  key={line.id}
                  className="grid grid-cols-12 items-end gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      الصنف #{idx + 1}
                    </label>
                    <input
                      type="text"
                      value={line.name}
                      onChange={(e) =>
                        onChangeData((prev) => ({
                          ...prev,
                          lines: prev.lines.map((l) =>
                            l.id === line.id ? { ...l, name: e.target.value } : l
                          ),
                        }))
                      }
                      placeholder="اسم الصنف..."
                      className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-sm"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      الوحدة
                    </label>
                    <input
                      type="text"
                      value={line.unit}
                      onChange={(e) =>
                        onChangeData((prev) => ({
                          ...prev,
                          lines: prev.lines.map((l) =>
                            l.id === line.id ? { ...l, unit: e.target.value } : l
                          ),
                        }))
                      }
                      className="h-9 w-full rounded-md border border-slate-200 px-2 text-center text-sm"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      الكمية
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={line.quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeData((prev) => ({
                          ...prev,
                          lines: prev.lines.map((l) =>
                            l.id === line.id
                              ? { ...l, quantity: Number.isFinite(val) ? val : 0 }
                              : l
                          ),
                        }));
                      }}
                      className="tabular-nums h-9 w-full rounded-md border border-slate-200 px-2 text-center text-sm"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      السعر
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={line.unitPrice}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeData((prev) => ({
                          ...prev,
                          lines: prev.lines.map((l) =>
                            l.id === line.id
                              ? {
                                  ...l,
                                  unitPrice: Number.isFinite(val) ? val : 0,
                                }
                              : l
                          ),
                        }));
                      }}
                      className="tabular-nums h-9 w-full rounded-md border border-slate-200 px-2 text-center text-sm"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label={`حذف البند ${idx + 1}`}
                      onClick={() =>
                        onChangeData((prev) => ({
                          ...prev,
                          lines:
                            prev.lines.length > 1
                              ? prev.lines.filter((l) => l.id !== line.id)
                              : [createEmptyQuotationLine()],
                        }))
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  الشروط (كل شرط في سطر)
                </label>
              </div>
              <textarea
                rows={4}
                value={data.terms.join("\n")}
                onChange={(e) =>
                  onChangeData((prev) => ({
                    ...prev,
                    terms: e.target.value.split("\n"),
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 focus:border-[#1a365d] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Live A4 Sheet Preview */}
      <div className="w-full overflow-hidden rounded-xl bg-slate-100/80 py-4 sm:px-4 sm:py-6 print:overflow-visible print:bg-white print:p-0">
        <div
          ref={previewContainerRef}
          style={
            scaledContainerHeight
              ? { height: `${scaledContainerHeight}px` }
              : undefined
          }
          className="relative mx-auto w-full print:h-auto"
        >
          <div
            ref={sheetRef}
            data-quotation-scale="true"
            style={
              previewScale < 1
                ? {
                    width: `${A4_WIDTH_PX}px`,
                    transform: `scale(${previewScale})`,
                    transformOrigin: "top right",
                  }
                : undefined
            }
            className="quotation-preview-scale mx-auto print:w-full print:transform-none"
          >
            <QuotationDocument
              data={data}
              exporting={isExporting}
              onChangeData={onChangeData}
              onRequestSwapProduct={handleRequestSwapProduct}
            />
          </div>
        </div>
      </div>

      {/* Dedicated unscaled A4 host rendered only during PDF capture */}
      {isExporting && (
        <div
          aria-hidden="true"
          data-quotation-export-host="true"
          className="pointer-events-none fixed top-0 -left-[10000px] z-[-1] w-[794px] bg-white print:hidden"
        >
          <div ref={exportSheetRef}>
            <QuotationDocument
              data={data}
              exporting
              onChangeData={onChangeData}
            />
          </div>
        </div>
      )}
    </div>
  );
}
