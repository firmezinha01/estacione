import { PrinterSize } from '../types/parking';

/**
 * High-reliability Thermal Ticket Printing Service
 * Uses isolated iframe printing and clean popup window fallbacks
 * to guarantee flawless output on thermal roll paper (58mm and 80mm).
 */

export function generateThermalPrintHtml(
  sourceEl: HTMLElement,
  size: PrinterSize = '80mm',
  title: string = 'Ticket Estacionamento'
): string {
  // Clone HTML
  const clone = sourceEl.cloneNode(true) as HTMLElement;

  // Remove any hidden elements from clone to prevent duplicate prints
  clone.querySelectorAll('.hidden, [hidden]').forEach(el => el.remove());

  // Ensure any canvas inside is converted to a crisp image
  const originalCanvases = sourceEl.querySelectorAll('canvas');
  const cloneCanvases = clone.querySelectorAll('canvas');
  originalCanvases.forEach((orig, idx) => {
    try {
      const dataUrl = orig.toDataURL('image/png');
      const img = document.createElement('img');
      img.src = dataUrl;
      img.style.maxWidth = '100%';
      img.style.display = 'block';
      img.style.margin = '4px auto';
      if (cloneCanvases[idx] && cloneCanvases[idx].parentNode) {
        cloneCanvases[idx].parentNode?.replaceChild(img, cloneCanvases[idx]);
      }
    } catch (e) {
      console.warn('Erro ao converter canvas para imagem:', e);
    }
  });

  const is58mm = size === '58mm';
  const widthMm = is58mm ? '52mm' : '76mm';
  const maxPx = is58mm ? '216px' : '310px';
  // Same 13.5px legibility on 58mm and 80mm; 58mm uses thicker sans-serif + text-stroke to prevent faint thermal output
  const baseFontSize = '13.5px';
  const fontStack = is58mm
    ? "'Arial', 'Segoe UI', 'Helvetica Neue', sans-serif"
    : "'Courier New', Courier, Consolas, monospace";
  const baseWeight = is58mm ? '900' : '700';
  const extra58mmInkCss = is58mm
    ? `
      -webkit-text-stroke: 0.45px #000000 !important;
      text-shadow: 0 0 0.35px #000000 !important;
      font-synthesis: weight style !important;
    `
    : '';
  const extra58mmWrapperCss = is58mm
    ? `
      filter: contrast(220%) brightness(0.88) !important;
      padding: 3px 4px !important;
    `
    : '';

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          @page {
            margin: 0mm;
            size: ${is58mm ? '58mm auto' : '80mm auto'};
          }
          *, *::before, *::after {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
            color: #000000 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: ${fontStack} !important;
            font-size: ${baseFontSize} !important;
            font-weight: ${baseWeight} !important;
            line-height: 1.15;
            width: 100%;
            -webkit-font-smoothing: none;
            ${extra58mmInkCss}
          }
          .thermal-print-wrapper {
            width: ${widthMm};
            max-width: ${maxPx};
            margin: 0 auto;
            padding: 1px 4px;
            background: #ffffff !important;
            color: #000000 !important;
            text-align: center;
            ${extra58mmWrapperCss}
          }
          .my-2, .my-1, .my-0\\.5 { margin-top: 1px !important; margin-bottom: 1px !important; }
          .mt-3, .mt-1\\.5, .mt-1, .mt-0\\.5 { margin-top: 1px !important; }
          .p-3, .p-2, .p-1\\.5, .p-0\\.5 { padding: 1px !important; }
          .flex { display: flex !important; }
          .flex-col { flex-direction: column !important; }
          .justify-between { justify-content: space-between !important; }
          .items-center { align-items: center !important; }
          .border-t-2 { border-top: 1px dashed #000000 !important; height: 0 !important; }
          .border-b-2, .border-b { border-bottom: 1px dashed #000000 !important; }
          /* All text elements must print solid black with bold stroke */
          body, p, span, div, strong, b, td, th {
            color: #000000 !important;
            font-family: ${fontStack} !important;
            font-weight: ${baseWeight} !important;
            ${extra58mmInkCss}
          }
          img {
            max-width: 100% !important;
            height: auto !important;
            display: block !important;
            margin: 1px auto !important;
            image-rendering: pixelated;
            image-rendering: crisp-edges;
            ${is58mm ? 'filter: contrast(240%) brightness(0.85) !important;' : ''}
          }
          .hidden, [hidden] {
            display: none !important;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          .border-dashed, .border-dotted, .border-t, .border-b, hr {
            border-color: #000000 !important;
          }
        </style>
      </head>
      <body>
        <div class="thermal-print-wrapper">
          ${clone.innerHTML}
        </div>
      </body>
    </html>
  `;
}

export function printThermalElement(
  elementId: string = 'printable-ticket',
  size: PrinterSize = '80mm',
  title: string = 'Ticket Estacionamento'
): boolean {
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    console.warn(`Elemento #${elementId} não encontrado no DOM. Tentando window.print().`);
    window.print();
    return false;
  }

  const ticketHtml = generateThermalPrintHtml(sourceEl, size, title);

  // Try printing via hidden isolated iframe
  let iframe = document.getElementById('thermal-print-iframe') as HTMLIFrameElement;
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = 'thermal-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0px';
    iframe.style.height = '0px';
    iframe.style.border = 'none';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);
  }

  try {
    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(ticketHtml);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (printErr) {
          console.warn('Falha no print do iframe, abrindo popup:', printErr);
          openPrintWindow(ticketHtml);
        }
      }, 350);
      return true;
    }
  } catch (err) {
    console.warn('Erro ao acessar iframe de impressão, abrindo janela popup:', err);
    openPrintWindow(ticketHtml);
    return true;
  }

  openPrintWindow(ticketHtml);
  return true;
}

/**
 * Popup window fallback for restricted environments
 */
export function openPrintWindow(
  contentOrHtml: string | HTMLElement,
  size: PrinterSize = '80mm',
  title: string = 'Ticket Estacionamento'
): void {
  let finalHtml = '';
  if (typeof contentOrHtml === 'string') {
    if (contentOrHtml.includes('<html')) {
      finalHtml = contentOrHtml;
    } else {
      // It's raw inner/outer HTML, wrap in standard thermal template
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = contentOrHtml;
      finalHtml = generateThermalPrintHtml(tempDiv, size, title);
    }
  } else if (contentOrHtml instanceof HTMLElement) {
    finalHtml = generateThermalPrintHtml(contentOrHtml, size, title);
  }

  const printWindow = window.open('', '_blank', 'width=420,height=600');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(finalHtml);
    printWindow.document.close();
    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 400);
  } else {
    // If popups are blocked, standard print
    window.print();
  }
}
