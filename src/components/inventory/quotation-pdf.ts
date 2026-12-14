const QUOTATION_IMAGE_ASSETS = ["/mandex-logo.png", "/mandex-stamp.png"];

let pdfModulesPromise:
  | Promise<[typeof import("html2canvas-pro"), typeof import("jspdf")]>
  | null = null;
const imagePreloadPromises = new Map<string, Promise<void>>();

function loadPdfModules() {
  if (!pdfModulesPromise) {
    pdfModulesPromise = Promise.all([
      import("html2canvas-pro"),
      import("jspdf"),
    ]);
  }
  return pdfModulesPromise;
}

function preloadPublicImage(src: string): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  const existing = imagePreloadPromises.get(src);
  if (existing) {
    return existing;
  }

  const promise = new Promise<void>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().catch(() => undefined).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = src;
  });

  imagePreloadPromises.set(src, promise);
  return promise;
}

function preloadQuotationImages(): Promise<void[]> {
  return Promise.all(QUOTATION_IMAGE_ASSETS.map((src) => preloadPublicImage(src)));
}

/**
 * Warm heavy PDF libraries, Arabic webfonts, and quotation images in the background
 * so the very first Share / Download tap completes inside user activation.
 */
export async function preloadQuotationPdfTools(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await Promise.all([
      loadPdfModules(),
      preloadQuotationImages(),
      typeof document !== "undefined" && document.fonts?.ready
        ? document.fonts.ready.then(() => undefined)
        : Promise.resolve(),
    ]);
  } catch {
    // Warmup is best-effort; errors surface only on explicit user action if any
  }
}

export function detectMobileFileShareSupport(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const ua = navigator.userAgent || "";
  const isMobileUa =
    /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isCoarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const isMobileDevice =
    isMobileUa || (isCoarsePointer && window.innerWidth < 1024);

  if (
    !isMobileDevice ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }

  try {
    const probeFile = new File(["pdf"], "quotation.pdf", {
      type: "application/pdf",
    });
    return navigator.canShare({ files: [probeFile] });
  } catch {
    return false;
  }
}

export function buildQuotationFileName(customerName: string): string {
  const isoDate = new Date().toISOString().slice(0, 10);
  const safeCustomer = customerName
    .trim()
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40);

  return safeCustomer
    ? `عرض-سعر-${safeCustomer}-${isoDate}.pdf`
    : `عرض-سعر-${isoDate}.pdf`;
}

/**
 * Builds a strict ASCII-only filename for Android/iOS Web Share targets
 * (like WhatsApp) to prevent ContentProvider / FileProvider access errors on UTF-8 URIs.
 */
export function buildQuotationShareFileName(customerName: string): string {
  const isoDate = new Date().toISOString().slice(0, 10);
  const asciiCustomer = customerName
    .trim()
    .replace(/[^A-Za-z0-9\s_-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);

  return asciiCustomer
    ? `Mandex-Quotation-${asciiCustomer}-${isoDate}.pdf`
    : `Mandex-Quotation-${isoDate}.pdf`;
}

export interface GeneratedQuotationPdf {
  blob: Blob;
  bytes: Uint8Array<ArrayBuffer>;
}

export async function generateQuotationPdfAsset(
  sheetElement: HTMLElement
): Promise<GeneratedQuotationPdf> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  await preloadQuotationImages();

  const images = Array.from(sheetElement.querySelectorAll("img"));
  await Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      }
      if (typeof img.decode === "function") {
        try {
          await img.decode();
        } catch {
          // Ignore decode errors for already-loaded images
        }
      }
    })
  );

  const [{ default: html2canvas }, { jsPDF }] = await loadPdfModules();

  const targetHeight = Math.max(1123, sheetElement.scrollHeight);

  const canvas = await html2canvas(sheetElement, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    width: 794,
    height: targetHeight,
    windowWidth: 960,
    scrollX: 0,
    scrollY: 0,
    ignoreElements: (el) => el.getAttribute("data-export-hidden") === "true",
    onclone: (clonedDoc) => {
      const clonedHost = clonedDoc.querySelector(
        '[data-quotation-export-host="true"]'
      ) as HTMLElement | null;
      if (clonedHost) {
        clonedHost.style.position = "fixed";
        clonedHost.style.left = "0px";
        clonedHost.style.top = "0px";
        clonedHost.style.zIndex = "99999";
      }

      const clonedSheet = clonedDoc.querySelector(
        '[data-quotation-export-host="true"] [data-quotation-sheet="true"]'
      ) as HTMLElement | null;
      if (clonedSheet) {
        clonedSheet.style.width = "794px";
        clonedSheet.style.maxWidth = "794px";
        clonedSheet.style.minHeight = "1123px";
        clonedSheet.style.borderRadius = "0";
        clonedSheet.style.border = "none";
        clonedSheet.style.boxShadow = "none";
        clonedSheet.style.margin = "0";
      }
    },
  });

  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
  heightLeft -= pageHeight;

  while (heightLeft > 2) {
    position -= pageHeight;
    pdf.addPage();
    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
    heightLeft -= pageHeight;
  }

  const arrayBuffer = pdf.output("arraybuffer");
  const bytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([bytes], { type: "application/pdf" });

  return { blob, bytes };
}

export async function generateQuotationPdfBlob(
  sheetElement: HTMLElement
): Promise<Blob> {
  const { blob } = await generateQuotationPdfAsset(sheetElement);
  return blob;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
