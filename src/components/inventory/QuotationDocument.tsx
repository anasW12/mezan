"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Move, Plus, Replace, RotateCcw, Trash2 } from "lucide-react";
import {
  EditableNumberField,
  EditableTextField,
} from "@/components/inventory/EditableDocumentField";
import {
  clampStampPosition,
  DEFAULT_STAMP_POSITION,
  formatQuotationNumber,
  type QuotationData,
  type QuotationLine,
  type StampPosition,
} from "@/components/inventory/quotation-types";

interface QuotationDocumentProps {
  data: QuotationData;
  exporting?: boolean;
  onChangeData: (updater: (prev: QuotationData) => QuotationData) => void;
  onRequestSwapProduct?: (lineId: string) => void;
}

export function QuotationDocument({
  data,
  exporting = false,
  onChangeData,
  onRequestSwapProduct,
}: QuotationDocumentProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const stampBoxRef = useRef<HTMLDivElement | null>(null);
  const lastTapAtRef = useRef<number>(0);
  const hintTimerRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
    startPos: StampPosition;
    moved: boolean;
  } | null>(null);

  const [stampMoveActive, setStampMoveActive] = useState(false);
  const [isDraggingStamp, setIsDraggingStamp] = useState(false);
  const [dragStampPos, setDragStampPos] = useState<StampPosition | null>(null);
  const [showDoubleTapHint, setShowDoubleTapHint] = useState(false);

  const committedStampPos = data.stampPosition ?? DEFAULT_STAMP_POSITION;
  const activeStampPos = dragStampPos ?? committedStampPos;
  const isStampInteractive = !exporting && (data.showStamp ?? true);

  useEffect(() => {
    if (!stampMoveActive || exporting) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        stampBoxRef.current &&
        !stampBoxRef.current.contains(target)
      ) {
        setStampMoveActive(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStampMoveActive(false);
      }
    };

    window.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [stampMoveActive, exporting]);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  const flashDoubleTapHint = () => {
    setShowDoubleTapHint(true);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setShowDoubleTapHint(false);
    }, 2200);
  };

  const commitStampPosition = (nextPos: StampPosition) => {
    const clamped = clampStampPosition(nextPos);
    onChangeData((prev) => ({
      ...prev,
      stampPosition: clamped,
    }));
  };

  const handleStampDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (exporting) return;
    e.preventDefault();
    e.stopPropagation();
    setShowDoubleTapHint(false);
    setStampMoveActive((prev) => !prev);
  };

  const handleStampPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isStampInteractive) return;
    if (e.target instanceof HTMLElement && e.target.closest("button")) {
      return;
    }

    dragOriginRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPos: activeStampPos,
      moved: false,
    };

    if (stampMoveActive && e.pointerType !== "mouse") {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleStampPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    const sheetEl = sheetRef.current;
    if (!origin || !sheetEl || origin.pointerId !== e.pointerId) return;

    // Require double-tap move mode on touchscreens so page scrolling stays natural
    if (origin.pointerType !== "mouse" && !stampMoveActive) {
      return;
    }

    const dxPx = e.clientX - origin.startClientX;
    const dyPx = e.clientY - origin.startClientY;

    if (!origin.moved && Math.hypot(dxPx, dyPx) < 4) {
      return;
    }

    if (!origin.moved) {
      origin.moved = true;
      setIsDraggingStamp(true);
      setStampMoveActive(true);
      setShowDoubleTapHint(false);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }

    const rect = sheetEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nextPos = clampStampPosition({
      x: origin.startPos.x + (dxPx / rect.width) * 100,
      y: origin.startPos.y + (dyPx / rect.height) * 100,
    });
    setDragStampPos(nextPos);
  };

  const finishStampPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;

    dragOriginRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (origin.moved) {
      if (dragStampPos) {
        commitStampPosition(dragStampPos);
      }
      setDragStampPos(null);
      setIsDraggingStamp(false);
      return;
    }

    // Touch double-tap detection (since mobile browsers skip React onDoubleClick on touch)
    if (origin.pointerType !== "mouse" && !exporting) {
      const now = Date.now();
      if (now - lastTapAtRef.current <= 360) {
        lastTapAtRef.current = 0;
        setShowDoubleTapHint(false);
        setStampMoveActive((prev) => !prev);
      } else {
        lastTapAtRef.current = now;
        if (!stampMoveActive) {
          flashDoubleTapHint();
        }
      }
    }
  };

  const handleStampKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isStampInteractive) return;
    const step = e.shiftKey ? 2 : 0.75;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      commitStampPosition({ ...activeStampPos, x: activeStampPos.x - step });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      commitStampPosition({ ...activeStampPos, x: activeStampPos.x + step });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      commitStampPosition({ ...activeStampPos, y: activeStampPos.y - step });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      commitStampPosition({ ...activeStampPos, y: activeStampPos.y + step });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setStampMoveActive((prev) => !prev);
    }
  };

  const isMovedFromDefault =
    Math.abs(committedStampPos.x - DEFAULT_STAMP_POSITION.x) > 0.5 ||
    Math.abs(committedStampPos.y - DEFAULT_STAMP_POSITION.y) > 0.5;

  const grandTotal = data.lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0
  );

  const updateLine = (lineId: string, patch: Partial<QuotationLine>) => {
    onChangeData((prev) => ({
      ...prev,
      lines: prev.lines.map((line) =>
        line.id === lineId ? { ...line, ...patch } : line
      ),
    }));
  };

  const removeLine = (lineId: string) => {
    onChangeData((prev) => {
      if (prev.lines.length <= 1) {
        return {
          ...prev,
          lines: [
            {
              ...prev.lines[0],
              productId: undefined,
              name: "",
              unit: "كيلو",
              quantity: 1,
              unitPrice: 0,
            },
          ],
        };
      }
      return {
        ...prev,
        lines: prev.lines.filter((line) => line.id !== lineId),
      };
    });
  };

  const updateTerm = (index: number, nextValue: string) => {
    onChangeData((prev) => ({
      ...prev,
      terms: prev.terms.map((term, idx) => (idx === index ? nextValue : term)),
    }));
  };

  const removeTerm = (index: number) => {
    onChangeData((prev) => ({
      ...prev,
      terms: prev.terms.filter((_, idx) => idx !== index),
    }));
  };

  const addTerm = () => {
    onChangeData((prev) => ({
      ...prev,
      terms: [...prev.terms, "شرط إضافي جديد ."],
    }));
  };

  return (
    <main
      ref={sheetRef}
      dir="rtl"
      data-quotation-sheet="true"
      data-purpose="quotation-document"
      className="quotation-document-card font-quotation relative mx-auto flex min-h-[297mm] w-[210mm] max-w-[210mm] flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-lg"
    >
      <div>
        {/* Top decorative brand accent bar */}
        <div
          className="h-2 w-full"
          style={{
            background:
              "linear-gradient(270deg, #1a365d 0%, #2a4a7f 50%, #d97706 100%)",
          }}
        />

        <div className="space-y-7 p-10">
          {/* DocumentHeader */}
          <header
            className="flex flex-row items-start justify-between gap-6 border-b border-slate-200 pb-6"
            data-purpose="document-header"
          >
            {/* Right side (in RTL): Quotation Title & Meta Info */}
            <div className="space-y-2">
              <div className="inline-block">
                <h1 className="text-3xl font-extrabold text-[#1a365d]">
                  عرض سعر
                </h1>
                <div
                  className="mt-1.5 h-1 w-14 bg-[#d97706]"
                  style={{ borderRadius: "2px" }}
                />
              </div>

              <div className="space-y-1 pt-2 text-base">
                <p className="font-semibold text-[#1a365d]">
                  <span className="font-normal text-slate-500">التاريخ: </span>
                  <EditableTextField
                    value={data.dateText}
                    onChange={(dateText) =>
                      onChangeData((prev) => ({ ...prev, dateText }))
                    }
                    placeholder="التاريخ"
                    exporting={exporting}
                    ariaLabel="تاريخ عرض السعر"
                    className="font-semibold text-[#1a365d]"
                  />
                </p>
                <p className="font-bold text-slate-800">
                  <span className="font-normal text-slate-500">السادة : </span>
                  <EditableTextField
                    value={data.customerName}
                    onChange={(customerName) =>
                      onChangeData((prev) => ({ ...prev, customerName }))
                    }
                    placeholder="اسم العميل / الشركة"
                    exporting={exporting}
                    ariaLabel="اسم العميل"
                    className="font-bold text-slate-800"
                  />
                </p>
              </div>
            </div>

            {/* Left side (in RTL): Mandex Brand Logo & Registration Info */}
            <div className="flex flex-col items-end text-right" dir="ltr">
              <div className="mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mandex-logo.png"
                  alt="Mandex Logo"
                  className="h-11 w-auto object-contain"
                />
              </div>
              <p className="text-sm font-semibold text-slate-600">
                for Trading and Supplies
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Comm Register: 54189 – Tax ID: 778-369-293
              </p>
            </div>
          </header>

          {/* GreetingAndIntro */}
          <section className="space-y-3" data-purpose="greeting-and-intro">
            <p className="text-lg font-bold text-[#1a365d]">
              <EditableTextField
                value={data.greetingText}
                onChange={(greetingText) =>
                  onChangeData((prev) => ({ ...prev, greetingText }))
                }
                exporting={exporting}
                ariaLabel="جملة التحية"
                className="font-bold text-[#1a365d]"
              />
            </p>
            <p className="text-base leading-relaxed font-medium text-slate-700">
              <EditableTextField
                value={data.introText}
                onChange={(introText) =>
                  onChangeData((prev) => ({ ...prev, introText }))
                }
                multiline
                exporting={exporting}
                ariaLabel="النص التمهيدي"
                className="w-full font-medium text-slate-700"
              />
            </p>
          </section>

          {/* PricingTable */}
          <section className="space-y-4" data-purpose="pricing-table-section">
            <div className="overflow-hidden rounded-lg border border-slate-200 shadow-sm">
              <table className="w-full border-collapse text-right" id="pricing-table">
                <thead>
                  <tr className="bg-[#1a365d] text-sm font-bold text-white">
                    <th className="w-12 border-l border-[#2a4a7f] px-3 py-3 text-center">
                      م
                    </th>
                    <th className="border-l border-[#2a4a7f] px-4 py-3">
                      الصنف
                    </th>
                    <th className="w-24 border-l border-[#2a4a7f] px-3 py-3 text-center">
                      الوحدة
                    </th>
                    <th className="w-24 border-l border-[#2a4a7f] px-3 py-3 text-center">
                      الكمية
                    </th>
                    <th className="w-28 border-l border-[#2a4a7f] px-3 py-3 text-center">
                      سعر الوحدة
                    </th>
                    <th className="w-32 px-4 py-3 text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-base">
                  {data.lines.map((line, index) => {
                    const lineTotal = line.quantity * line.unitPrice;
                    return (
                      <tr
                        key={line.id}
                        className="group transition-colors hover:bg-slate-50"
                      >
                        <td className="tabular-nums border-l border-slate-200 px-3 py-3.5 text-center font-semibold text-slate-600">
                          {index + 1}
                        </td>
                        <td className="border-l border-slate-200 px-4 py-3.5 font-bold text-slate-800">
                          <div className="flex items-center justify-between gap-2">
                            <EditableTextField
                              value={line.name}
                              onChange={(name) => updateLine(line.id, { name })}
                              placeholder="اكتب اسم الصنف أو اختر من المخزون..."
                              exporting={exporting}
                              ariaLabel={`اسم الصنف رقم ${index + 1}`}
                              className="flex-1 font-bold text-slate-800"
                            />
                            {!exporting && onRequestSwapProduct && (
                              <button
                                type="button"
                                data-export-hidden="true"
                                onClick={() => onRequestSwapProduct(line.id)}
                                title="اختيار / تغيير الصنف من المخزون"
                                aria-label={`اختيار من المخزون للبند ${index + 1}`}
                                className="shrink-0 rounded p-1 text-slate-400 opacity-70 transition-all hover:bg-slate-100 hover:text-[#1a365d] group-hover:opacity-100 print:hidden"
                              >
                                <Replace className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="border-l border-slate-200 px-3 py-3.5 text-center text-slate-700">
                          <EditableTextField
                            value={line.unit}
                            onChange={(unit) => updateLine(line.id, { unit })}
                            placeholder="كيلو"
                            exporting={exporting}
                            ariaLabel={`الوحدة للبند ${index + 1}`}
                            className="text-center text-slate-700"
                            inputClassName="text-center"
                          />
                        </td>
                        <td className="border-l border-slate-200 px-3 py-3.5 text-center font-medium text-slate-800">
                          <EditableNumberField
                            value={line.quantity}
                            displayValue={formatQuotationNumber(line.quantity)}
                            onChange={(quantity) =>
                              updateLine(line.id, { quantity })
                            }
                            exporting={exporting}
                            ariaLabel={`الكمية للبند ${index + 1}`}
                            className="font-medium text-slate-800"
                          />
                        </td>
                        <td className="border-l border-slate-200 px-3 py-3.5 text-center font-medium text-slate-800">
                          <EditableNumberField
                            value={line.unitPrice}
                            displayValue={formatQuotationNumber(line.unitPrice)}
                            onChange={(unitPrice) =>
                              updateLine(line.id, { unitPrice })
                            }
                            exporting={exporting}
                            ariaLabel={`سعر الوحدة للبند ${index + 1}`}
                            className="font-medium text-slate-800"
                          />
                        </td>
                        <td className="px-4 py-3.5 text-center font-bold text-[#1a365d]">
                          <div className="flex items-center justify-center gap-1.5">
                            <span className="tabular-nums">
                              {formatQuotationNumber(lineTotal)}
                            </span>
                            {!exporting && (
                              <button
                                type="button"
                                data-export-hidden="true"
                                onClick={() => removeLine(line.id)}
                                title="حذف السطر"
                                aria-label={`حذف البند ${index + 1}`}
                                className="rounded p-1 text-slate-300 opacity-60 transition-colors hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 print:hidden"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Highlighted Total Box */}
            <div className="flex justify-end">
              <div
                className="flex items-center gap-4 rounded-lg border-2 bg-amber-50 px-6 py-3 shadow-sm"
                style={{ borderColor: "rgba(217, 119, 6, 0.4)" }}
                data-purpose="total-highlight-box"
              >
                <span className="text-base font-bold text-[#1a365d]">
                  الإجمالي
                </span>
                <span className="tabular-nums text-xl font-extrabold text-[#b45309]">
                  {formatQuotationNumber(grandTotal)}
                </span>
              </div>
            </div>
          </section>

          {/* TermsAndConditions */}
          <section
            className="space-y-3 rounded-lg border bg-slate-50 p-5"
            style={{ borderColor: "rgba(226, 232, 240, 0.8)" }}
            data-purpose="terms-and-conditions"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-lg font-bold text-[#1a365d]">الشروط :-</h2>
              {!exporting && (
                <button
                  type="button"
                  data-export-hidden="true"
                  onClick={addTerm}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#1a365d] transition-colors hover:bg-slate-200/70 print:hidden"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة شرط</span>
                </button>
              )}
            </div>

            <ul className="list-none space-y-2 text-base text-slate-700">
              {data.terms.map((term, idx) => (
                <li
                  key={idx}
                  className="group flex items-center justify-between gap-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-1.5 w-1.5 shrink-0 bg-[#d97706]"
                      style={{ borderRadius: "9999px" }}
                    />
                    <EditableTextField
                      value={term}
                      onChange={(nextVal) => updateTerm(idx, nextVal)}
                      placeholder="اكتب الشرط هنا..."
                      exporting={exporting}
                      ariaLabel={`الشرط رقم ${idx + 1}`}
                      className="flex-1 text-slate-700"
                    />
                  </div>
                  {!exporting && data.terms.length > 1 && (
                    <button
                      type="button"
                      data-export-hidden="true"
                      onClick={() => removeTerm(idx)}
                      title="حذف الشرط"
                      aria-label={`حذف الشرط ${idx + 1}`}
                      className="shrink-0 rounded p-1 text-slate-300 opacity-60 transition-colors hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 print:hidden"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* Closing */}
          <section className="pt-4 text-center" data-purpose="closing-statement">
            <p className="text-lg font-bold text-[#1a365d]">
              <EditableTextField
                value={data.closingText}
                onChange={(closingText) =>
                  onChangeData((prev) => ({ ...prev, closingText }))
                }
                exporting={exporting}
                ariaLabel="جملة الختام"
                className="font-bold text-[#1a365d]"
                inputClassName="text-center"
              />
            </p>
          </section>
        </div>
      </div>

      {/* Official Movable Company Stamp (positioned cleanly above footer by default) */}
      {(data.showStamp ?? true) && (
        <div
          ref={stampBoxRef}
          data-purpose="company-stamp"
          role={exporting ? undefined : "button"}
          tabIndex={exporting ? -1 : 0}
          aria-label="ختم شركة ماندكس — اضغط مرتين لتحريكه"
          title={
            exporting
              ? undefined
              : "اضغط مرتين أو اسحب لتحريك الختم إلى المكان المطلوب"
          }
          onDoubleClick={handleStampDoubleClick}
          onPointerDown={handleStampPointerDown}
          onPointerMove={handleStampPointerMove}
          onPointerUp={finishStampPointer}
          onPointerCancel={finishStampPointer}
          onKeyDown={handleStampKeyDown}
          style={{
            left: `${activeStampPos.x}%`,
            top: `${activeStampPos.y}%`,
            marginLeft: "-96px",
            marginTop: "-48px",
            touchAction: stampMoveActive ? "none" : "manipulation",
          }}
          className={`group/stamp absolute z-20 flex h-24 w-48 select-none items-center justify-center rounded-lg transition-shadow print:cursor-default print:border-0 print:bg-transparent print:ring-0 ${
            exporting
              ? "pointer-events-none"
              : stampMoveActive || isDraggingStamp
                ? "cursor-grab active:cursor-grabbing bg-[#1a365d]/5 ring-2 ring-dashed ring-[#1a365d]"
                : "cursor-grab hover:bg-amber-50/40 hover:ring-1 hover:ring-dashed hover:ring-amber-400/80"
          }`}
        >
          {!exporting && (stampMoveActive || showDoubleTapHint) && (
            <div
              dir="rtl"
              data-export-hidden="true"
              className="absolute -top-9 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a365d] shadow-md print:hidden"
            >
              {stampMoveActive ? (
                <>
                  <Move className="h-3 w-3 text-[#d97706]" />
                  <span>اسحب الختم</span>
                  {isMovedFromDefault && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        commitStampPosition({ ...DEFAULT_STAMP_POSITION });
                      }}
                      title="إرجاع للمكان الافتراضي"
                      className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 hover:bg-slate-200"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>افتراضي</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setStampMoveActive(false);
                    }}
                    className="inline-flex items-center gap-0.5 rounded bg-[#1a365d] px-1.5 py-0.5 text-[10px] text-white hover:bg-[#0f2342]"
                  >
                    <Check className="h-2.5 w-2.5" />
                    <span>تثبيت</span>
                  </button>
                </>
              ) : (
                <span className="text-slate-600">اضغط مرتين لتحريك الختم</span>
              )}
            </div>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mandex-stamp.png"
            alt="ختم شركة ماندكس للتجارة والتوريدات"
            draggable={false}
            className="pointer-events-none h-24 w-48 object-contain"
          />
        </div>
      )}

      {/* DocumentFooter */}
      <footer
        className="border-t border-slate-200 bg-slate-50 px-10 py-5"
        data-purpose="document-footer"
      >
        <div className="flex flex-row items-center justify-between gap-4 text-sm text-slate-600">
          {/* Address */}
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#d97706]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
              <path
                d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
            <span>6 اكتوبر , الجيزه , مصر</span>
          </div>

          {/* Phone */}
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#1a365d]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
            <span className="font-medium" dir="ltr">
              +20 114 311 1222
            </span>
          </div>

          {/* Email */}
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#d97706]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
            <a
              className="border-b border-slate-300 pb-0.5 text-[#1a365d] transition-colors hover:text-[#d97706]"
              href="mailto:waheeds895@gmail.com"
            >
              waheeds895@gmail.com
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
