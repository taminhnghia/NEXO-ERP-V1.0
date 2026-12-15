export interface ParsedInventoryScan {
  raw: string;
  primaryCode: string;
  candidates: string[];
  lotCode?: string;
  qtyHint?: number;
  isQrStructured: boolean;
}

const pushUnique = (list: string[], value: string | undefined | null) => {
  if (!value) return;
  const trimmed = String(value).trim();
  if (!trimmed) return;
  if (!list.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
    list.push(trimmed);
  }
};

/**
 * Parses raw Barcode (EAN-13, UPC, Code-128, SKU) or structured QR payloads:
 * - JSON: {"sku":"ROAR-ARA-500","lot":"LOT-2026A","qty":6}
 * - URL query params: https://.../item?sku=ROAR-ARA-500&lot=LOT-01&barcode=893531280001
 * - Key-value delimited: SKU:ROAR-ARA-500|LOT:LOT-01|QTY:12 or SKU=...|BARCODE=...
 * - GS1-128 Application Identifiers: (01)08935312800012(10)LOT2026A(30)12
 * - Pipe / semicolon / newline delimited tokens: NEXO|ROAR-ARA-500|LOT-01
 */
export function parseScannedInventoryCode(rawInput: string): ParsedInventoryScan {
  const raw = String(rawInput || '').trim();
  const candidates: string[] = [];
  let lotCode: string | undefined;
  let qtyHint: number | undefined;
  let isQrStructured = false;

  if (!raw) {
    return { raw: '', primaryCode: '', candidates: [], isQrStructured: false };
  }

  // 1. JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      if (obj && typeof obj === 'object') {
        isQrStructured = true;
        const skuVal = obj.sku ?? obj.SKU ?? obj.code ?? obj.productCode ?? obj.itemCode;
        const barcodeVal = obj.barcode ?? obj.ean ?? obj.gtin ?? obj.upc;
        const lotVal = obj.lot ?? obj.lotCode ?? obj.batch ?? obj.batchNo;
        const qtyVal = obj.qty ?? obj.quantity ?? obj.packQty;

        if (typeof skuVal === 'string' || typeof skuVal === 'number') pushUnique(candidates, String(skuVal));
        if (typeof barcodeVal === 'string' || typeof barcodeVal === 'number') pushUnique(candidates, String(barcodeVal));
        if (typeof lotVal === 'string' || typeof lotVal === 'number') {
          lotCode = String(lotVal).trim() || undefined;
          pushUnique(candidates, lotCode);
        }
        if (qtyVal !== undefined && qtyVal !== null && Number.isFinite(Number(qtyVal)) && Number(qtyVal) > 0) {
          qtyHint = Number(qtyVal);
        }
      }
    } catch {
      // Fall through to other parsers
    }
  }

  // 2. URL payload
  if (/^https?:\/\//i.test(raw) || raw.includes('?sku=') || raw.includes('?code=') || raw.includes('?barcode=')) {
    try {
      const normalizedUrl = /^https?:\/\//i.test(raw) ? raw : `https://local.scan/${raw.replace(/^\/+/, '')}`;
      const url = new URL(normalizedUrl);
      const skuParam = url.searchParams.get('sku') || url.searchParams.get('code') || url.searchParams.get('item');
      const barcodeParam = url.searchParams.get('barcode') || url.searchParams.get('ean') || url.searchParams.get('gtin');
      const lotParam = url.searchParams.get('lot') || url.searchParams.get('lotCode') || url.searchParams.get('batch');
      const qtyParam = url.searchParams.get('qty') || url.searchParams.get('quantity');

      if (skuParam || barcodeParam || lotParam) {
        isQrStructured = true;
        pushUnique(candidates, skuParam);
        pushUnique(candidates, barcodeParam);
        if (lotParam) {
          lotCode = lotParam.trim() || undefined;
          pushUnique(candidates, lotCode);
        }
        if (qtyParam && Number.isFinite(Number(qtyParam)) && Number(qtyParam) > 0) {
          qtyHint = Number(qtyParam);
        }
      }
      const lastSeg = url.pathname.split('/').filter(Boolean).pop();
      if (lastSeg && lastSeg.length >= 3 && !lastSeg.includes('.')) {
        pushUnique(candidates, decodeURIComponent(lastSeg));
      }
    } catch {
      // Ignore invalid URL syntax
    }
  }

  // 3. GS1-128 parenthesized Application Identifiers e.g. (01)08935312800012(10)LOT01(30)6
  if (/\(01\)|\((10|21|30|37)\)/.test(raw)) {
    isQrStructured = true;
    const gtinMatch = raw.match(/\(01\)([0-9]{8,14})/);
    const lotMatch = raw.match(/\(10\)([^(]+)/);
    const qtyMatch = raw.match(/\((?:30|37)\)([0-9]+)/);
    if (gtinMatch?.[1]) {
      pushUnique(candidates, gtinMatch[1]);
      if (gtinMatch[1].length === 14 && gtinMatch[1].startsWith('0')) {
        pushUnique(candidates, gtinMatch[1].slice(1));
      }
    }
    if (lotMatch?.[1]) {
      lotCode = lotMatch[1].trim() || undefined;
      pushUnique(candidates, lotCode);
    }
    if (qtyMatch?.[1] && Number(qtyMatch[1]) > 0) {
      qtyHint = Number(qtyMatch[1]);
    }
  }

  // 4. Delimited QR strings: "SKU:ROAR-01|LOT:LOT-A|QTY:6" or "NEXO|ROAR-01|LOT-A"
  if (/[|;\n]/.test(raw) || /^(SKU|CODE|BARCODE|EAN|LOT)\s*[:=]/i.test(raw)) {
    isQrStructured = true;
    const segments = raw
      .split(/[|;\r\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      const kv = seg.match(/^([A-Za-z_]+)\s*[:=]\s*(.+)$/);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        if (['sku', 'code', 'item', 'product', 'barcode', 'ean', 'gtin', 'upc'].includes(key)) {
          pushUnique(candidates, val);
        } else if (['lot', 'lotcode', 'batch', 'batchno', 'serial'].includes(key)) {
          lotCode = lotCode || val;
          pushUnique(candidates, val);
        } else if (['qty', 'quantity', 'pack', 'box'].includes(key)) {
          const n = Number(val);
          if (Number.isFinite(n) && n > 0) qtyHint = n;
        }
      } else if (!/^(NEXO|ERP|KOVA|ITEM|PROD|SO|PO|INV)$/i.test(seg) && seg.length >= 3) {
        if (/^LOT[-_A-Z0-9]+$/i.test(seg) && !lotCode) {
          lotCode = seg;
        }
        pushUnique(candidates, seg);
      }
    }
  }

  // 5. Always include raw string as fallback candidate (plus EAN-13 leading-zero normalization)
  pushUnique(candidates, raw);
  if (/^0[0-9]{12,13}$/.test(raw)) {
    pushUnique(candidates, raw.slice(1));
  }

  return {
    raw,
    primaryCode: candidates[0] || raw,
    candidates,
    lotCode,
    qtyHint,
    isQrStructured,
  };
}

/**
 * Matches a parsed scan against an item's candidate identifiers (SKU, barcode, lotCode, etc.).
 */
export function matchesParsedInventoryCode(
  parsed: ParsedInventoryScan,
  fields: Array<string | undefined | null>
): boolean {
  const normalizedFields = fields
    .map((f) => (f ? String(f).trim().toLowerCase() : ''))
    .filter(Boolean);
  if (normalizedFields.length === 0) return false;

  return parsed.candidates.some((cand) => {
    const c = cand.trim().toLowerCase();
    return normalizedFields.includes(c);
  });
}
