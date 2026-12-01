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

  if (!isMobileDevice || typeof navigator.canShare !== "function") {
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

export async function generateQuotationPdfBlob(
  sheetElement: HTMLElement
): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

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

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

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

  return pdf.output("blob");
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
