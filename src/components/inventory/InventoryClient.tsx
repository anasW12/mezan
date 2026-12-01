"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckSquare,
  FileText,
  Info,
  Lock,
  Package,
  Pencil,
  Search,
  Square,
  X,
} from "lucide-react";
import { QuotationBuilder } from "@/components/inventory/QuotationBuilder";
import {
  appendProductsToQuotationLines,
  buildInitialQuotationData,
  type QuotationData,
} from "@/components/inventory/quotation-types";
import { CurrencyDisplay } from "@/components/shared/CurrencyDisplay";
import { EmptyState } from "@/components/shared/EmptyState";
import { NumericInput } from "@/components/shared/NumericInput";
import { useToast } from "@/components/shared/ToastProvider";
import { updateProductAction } from "@/actions/inventory";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import type { Product } from "@/types";

const LOW_STOCK_THRESHOLD = 5;

interface InventoryClientProps {
  products: Product[];
}

export function InventoryClient({ products }: InventoryClientProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"list" | "quote">("list");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quoteData, setQuoteData] = useState<QuotationData>(() =>
    buildInitialQuotationData()
  );

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState<"ALL" | "LOW">("ALL");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isPending, startTransition] = useTransition();

  const [formName, setFormName] = useState("");
  const [formPrice, setFormPrice] = useState("");

  const toggleSelectProduct = (productId: string) => {
    setSelectedIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const openQuotationWithProducts = (targetProducts: Product[]) => {
    if (targetProducts.length === 0) return;
    setQuoteData((prev) => ({
      ...prev,
      lines: appendProductsToQuotationLines(prev.lines, targetProducts),
    }));
    setSelectedIds([]);
    setActiveTab("quote");
    showToast(
      targetProducts.length === 1
        ? `تمت إضافة "${targetProducts[0].name}" إلى عرض السعر`
        : `تمت إضافة ${formatNumber(targetProducts.length)} أصناف إلى عرض السعر`
    );
  };

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stockQuantity < LOW_STOCK_THRESHOLD).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      const matchesFilter =
        filter === "ALL" || p.stockQuantity < LOW_STOCK_THRESHOLD;
      return matchesSearch && matchesFilter;
    });
  }, [products, deferredSearch, filter]);

  const totalFilteredCostValue = useMemo(
    () =>
      filtered.reduce(
        (sum, p) => sum + p.stockQuantity * p.averageCostPrice,
        0
      ),
    [filtered]
  );

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormPrice(String(product.sellingPrice));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    if (!formName.trim()) {
      showToast("يرجى إدخال اسم المنتج", "error");
      return;
    }

    const numericPrice = Number(formPrice);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      showToast("يرجى إدخال سعر بيع صحيح", "error");
      return;
    }

    startTransition(async () => {
      const result = await updateProductAction({
        id: editingProduct.id,
        name: formName.trim(),
        sellingPrice: numericPrice,
      });

      if (!result.success) {
        showToast(result.error ?? "تعذر تحديث بيانات المنتج", "error");
        return;
      }

      showToast("تم تحديث اسم المنتج وسعر البيع بنجاح");
      setEditingProduct(null);
    });
  };

  const renderStockBadge = (stockQuantity: number) => {
    if (stockQuantity === 0) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
          <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
          <span className="tabular-nums">
            {formatNumber(stockQuantity)} قطع (نفد المخزون)
          </span>
        </span>
      );
    }
    if (stockQuantity < LOW_STOCK_THRESHOLD) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
          <span className="tabular-nums">
            {formatNumber(stockQuantity)} قطع (مخزون منخفض)
          </span>
        </span>
      );
    }
    return (
      <span className="tabular-nums text-sm font-medium text-slate-700">
        {formatNumber(stockQuantity)} قطعة
      </span>
    );
  };

  const allFilteredSelected =
    filtered.length > 0 &&
    filtered.every((product) => selectedIds.includes(product.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const merged = new Set(prev);
        for (const p of filtered) {
          merged.add(p.id);
        }
        return Array.from(merged);
      });
    }
  };

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
            المخزن
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            عرض الأصناف المتوفرة، تقييم المخزون بالتكلفة، وإصدار عروض الأسعار.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="أقسام المخزن"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "list"}
            onClick={() => setActiveTab("list")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              activeTab === "list"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Package className="h-4 w-4" />
            <span>أصناف المخزون</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "quote"}
            onClick={() => setActiveTab("quote")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              activeTab === "quote"
                ? "bg-[#1a365d] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <FileText className="h-4 w-4" />
            <span>عرض السعر</span>
          </button>
        </div>
      </div>

      {activeTab === "quote" ? (
        <QuotationBuilder
          products={products}
          data={quoteData}
          onChangeData={setQuoteData}
          onReset={() => {
            setQuoteData(buildInitialQuotationData());
            showToast("تمت إعادة ضبط عرض السعر");
          }}
        />
      ) : (
        <>
          <div className="flex flex-col items-start justify-between gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 sm:items-center">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 sm:mt-0" />
              <span>
                تُضاف الأصناف وتُحدّث الكميات تلقائياً عبر فواتير المشتريات
                وتُخصم تلقائياً عند تسجيل المبيعات
              </span>
            </div>
            <Link
              href="/purchases/new"
              className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-emerald-700 transition-colors hover:text-emerald-800"
            >
              <span>تسجيل فاتورة شراء جديدة</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1a365d]/20 bg-[#1a365d]/5 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1a365d]">
                <CheckSquare className="h-4 w-4 text-[#d97706]" />
                <span>
                  تم تحديد {formatNumber(selectedIds.length)} صنف لعرض السعر
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  إلغاء التحديد
                </button>
                <button
                  type="button"
                  onClick={() => openQuotationWithProducts(selectedProducts)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a365d] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0f2342]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>إنشاء عرض سعر للمحدد</span>
                </button>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ابحث باسم الصنف..."
                  className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 pe-3 ps-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilter("ALL")}
                  className={
                    filter === "ALL"
                      ? "rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"
                      : "rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"
                  }
                >
                  الكل ({formatNumber(products.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("LOW")}
                  className={
                    filter === "LOW"
                      ? "rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700"
                      : "rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"
                  }
                >
                  مخزون منخفض ({formatNumber(lowStockCount)})
                </button>
              </div>
            </div>

            {filtered.length === 0 ? (
              products.length === 0 ? (
                <EmptyState
                  title="المخزن فارغ حالياً"
                  description="تُضاف الأصناف والكميات تلقائياً عبر تسجيل فواتير المشتريات."
                  actionLabel="فاتورة شراء جديدة"
                  actionHref="/purchases/new"
                />
              ) : (
                <EmptyState
                  title="لا توجد أصناف مطابقة"
                  description="جرّب تغيير نص البحث أو اختيار عرض جميع الأصناف."
                />
              )
            ) : (
              <>
                <div className="divide-y divide-slate-100 md:hidden">
                  {filtered.map((product) => {
                    const totalCostValue =
                      product.stockQuantity * product.averageCostPrice;
                    const isSelected = selectedIds.includes(product.id);
                    return (
                      <div key={product.id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleSelectProduct(product.id)}
                              aria-label={`تحديد ${product.name} لعرض السعر`}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-[#1a365d]"
                            >
                              {isSelected ? (
                                <CheckSquare className="h-5 w-5 text-[#1a365d]" />
                              ) : (
                                <Square className="h-5 w-5" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">
                                {product.name}
                              </div>
                              <div
                                dir="ltr"
                                className="w-fit text-xs text-slate-400"
                              >
                                {product.sku}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openQuotationWithProducts([product])}
                              aria-label={`إضافة ${product.name} لعرض السعر`}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#1a365d]/20 bg-[#1a365d]/5 px-2.5 py-1.5 text-xs font-semibold text-[#1a365d] transition-colors hover:bg-[#1a365d] hover:text-white"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>عرض سعر</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => openEditModal(product)}
                              aria-label={`تعديل اسم وسعر ${product.name}`}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>تعديل</span>
                            </button>
                          </div>
                        </div>

                        <div>{renderStockBadge(product.stockQuantity)}</div>

                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              التكلفة
                            </span>
                            <CurrencyDisplay
                              amount={product.averageCostPrice}
                              className="mt-0.5 text-xs font-semibold text-slate-700"
                              currencyClassName="text-[11px]"
                            />
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              سعر البيع
                            </span>
                            <CurrencyDisplay
                              amount={product.sellingPrice}
                              className="mt-0.5 text-xs font-semibold text-slate-900"
                              currencyClassName="text-[11px]"
                            />
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              قيمة المخزون
                            </span>
                            <CurrencyDisplay
                              amount={totalCostValue}
                              className="mt-0.5 text-xs font-semibold text-emerald-700"
                              currencyClassName="text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full">
                    <thead className="bg-slate-50/80">
                      <tr>
                        <th className="w-10 px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={toggleSelectAllFiltered}
                            aria-label="تحديد جميع الأصناف المعروضة"
                            className="inline-flex items-center justify-center text-slate-400 hover:text-[#1a365d]"
                          >
                            {allFilteredSelected ? (
                              <CheckSquare className="h-4 w-4 text-[#1a365d]" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </button>
                        </th>
                        <th className="px-4 py-3.5 text-start text-xs font-semibold text-slate-500">
                          #
                        </th>
                        <th className="px-6 py-3.5 text-start text-xs font-semibold text-slate-500">
                          اسم الصنف
                        </th>
                        <th className="px-6 py-3.5 text-start text-xs font-semibold text-slate-500">
                          الكمية المتاحة
                        </th>
                        <th className="px-6 py-3.5 text-start text-xs font-semibold text-slate-500">
                          متوسط سعر التكلفة
                        </th>
                        <th className="px-6 py-3.5 text-start text-xs font-semibold text-slate-500">
                          سعر البيع للجمهور
                        </th>
                        <th className="px-6 py-3.5 text-start text-xs font-semibold text-slate-500">
                          إجمالي قيمة البضاعة بالتكلفة
                        </th>
                        <th className="px-6 py-3.5 text-end text-xs font-semibold text-slate-500">
                          الإجراءات
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((product, index) => {
                        const totalCostValue =
                          product.stockQuantity * product.averageCostPrice;
                        const isSelected = selectedIds.includes(product.id);

                        return (
                          <tr
                            key={product.id}
                            className={cn(
                              "border-t border-slate-100 transition-colors hover:bg-slate-50/50",
                              isSelected && "bg-[#1a365d]/[0.03]"
                            )}
                          >
                            <td className="px-4 py-4 text-center">
                              <button
                                type="button"
                                onClick={() => toggleSelectProduct(product.id)}
                                aria-label={`تحديد ${product.name}`}
                                className="inline-flex items-center justify-center text-slate-400 hover:text-[#1a365d]"
                              >
                                {isSelected ? (
                                  <CheckSquare className="h-4 w-4 text-[#1a365d]" />
                                ) : (
                                  <Square className="h-4 w-4" />
                                )}
                              </button>
                            </td>
                            <td className="tabular-nums px-4 py-4 text-sm text-slate-400">
                              {formatNumber(index + 1)}
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-medium text-slate-900">
                                {product.name}
                              </div>
                              <div
                                dir="ltr"
                                className="w-fit text-xs text-slate-400"
                              >
                                {product.sku}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm">
                              {renderStockBadge(product.stockQuantity)}
                            </td>
                            <td className="px-6 py-4 text-sm">
                              <div className="inline-flex items-center gap-1.5 text-slate-500">
                                <CurrencyDisplay
                                  amount={product.averageCostPrice}
                                  className="text-sm font-normal text-slate-600"
                                />
                                <Lock
                                  className="h-3 w-3 text-slate-300"
                                  aria-label="للقراءة فقط"
                                />
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm">
                              <CurrencyDisplay
                                amount={product.sellingPrice}
                                className="text-sm font-semibold text-slate-900"
                              />
                            </td>
                            <td className="px-6 py-4 text-sm">
                              <CurrencyDisplay
                                amount={totalCostValue}
                                className="text-sm font-semibold text-emerald-700"
                              />
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openQuotationWithProducts([product])
                                  }
                                  aria-label={`إنشاء عرض سعر للصنف ${product.name}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1a365d] transition-colors hover:bg-[#1a365d]/10"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>عرض سعر</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => openEditModal(product)}
                                  aria-label={`تعديل اسم وسعر ${product.name}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>تعديل</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3.5 text-sm text-slate-500 sm:px-6 sm:py-4">
              <span>
                عرض {formatNumber(filtered.length)} من{" "}
                {formatNumber(products.length)} صنف
              </span>
              <div className="flex items-center gap-2">
                <span>إجمالي قيمة البضاعة بالتكلفة:</span>
                <CurrencyDisplay
                  amount={totalFilteredCostValue}
                  className="text-sm font-semibold text-slate-800"
                />
              </div>
            </div>
          </div>
        </>
      )}

      {editingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => !isPending && setEditingProduct(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                تعديل البيانات الإدارية للصنف
              </h3>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setEditingProduct(null)}
                aria-label="إغلاق"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  اسم الصنف <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: رزمة ورق طباعة A4"
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  سعر البيع للجمهور (ج.م) <span className="text-rose-500">*</span>
                </label>
                <NumericInput
                  min={0}
                  step="0.01"
                  value={formPrice}
                  onTextChange={setFormPrice}
                  placeholder="0.00"
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>الكمية الحالية (للقراءة فقط):</span>
                  <span className="tabular-nums font-semibold text-slate-800">
                    {formatNumber(editingProduct.stockQuantity)} قطعة
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>متوسط سعر التكلفة (للقراءة فقط):</span>
                  <span className="tabular-nums font-semibold text-slate-800">
                    {formatCurrency(editingProduct.averageCostPrice)}
                  </span>
                </div>
                <p className="border-t border-slate-200 pt-1.5 text-[11px] text-slate-500">
                  تعديل الكمية أو التكلفة يتم حصرياً عبر تسجيل فواتير المشتريات
                  والبيع لضمان دقة الحسابات.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setEditingProduct(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isPending ? "جاري الحفظ..." : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
