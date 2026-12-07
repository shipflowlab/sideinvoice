(function (global) {
  'use strict';

  const CURRENCIES = {
    USD: { code: 'USD', symbol: '$', label: 'USD ($)' },
    EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)' },
    GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)' },
    TND: { code: 'TND', symbol: 'DT ', label: 'TND (DT)' },
    CAD: { code: 'CAD', symbol: 'CA$', label: 'CAD ($)' },
    AUD: { code: 'AUD', symbol: 'A$', label: 'AUD ($)' },
  };

  function formatMoney(amount, currencyCode = 'USD') {
    const cfg = CURRENCIES[currencyCode] || CURRENCIES.USD;
    const val = Number(amount) || 0;
    const decimals = currencyCode === 'TND' ? 3 : 2;
    const abs = Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    const formatted = currencyCode === 'TND' ? `${abs} DT` : `${cfg.symbol}${abs}`;
    return val < 0 ? `-${formatted}` : formatted;
  }

  function detectCurrency(text) {
    const t = String(text || '');
    if (/\bTND\b|\bDT\b/i.test(t)) return 'TND';
    if (/\bCAD\b|CA\$/i.test(t)) return 'CAD';
    if (/\bAUD\b|A\$/i.test(t)) return 'AUD';
    if (/\bGBP\b|£/i.test(t)) return 'GBP';
    if (/\bEUR\b|€/i.test(t)) return 'EUR';
    if (/\bUSD\b|\$/i.test(t)) return 'USD';
    return '';
  }

  function parseNumber(raw) {
    let s = String(raw || '').trim().replace(/[^\d.,]/g, '');
    if (!s) return 0;
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > -1 && lastDot > -1) {
      s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (lastComma > -1) {
      const dec = s.length - lastComma - 1;
      s = dec === 2 || dec === 3 ? s.replace(',', '.') : s.replace(/,/g, '');
    }
    const n = parseFloat(s);
    return Number.isNaN(n) ? 0 : n;
  }

  const COMPANY_HINT_RX = /\b(inc\.?|corp\.?|llc|ltd\.?|gmbh|sas|sarl|studio|agency|labs?|group|digital|consulting|solutions|technologies|co\.?)\b/i;
  const ADDRESS_HINT_RX = /(?:^\d+[-\s\d]*(?:rue|st\.?|street|ave?\.?|avenue|blvd?\.?|boul\.?|rd\.?|road|suite|apt|chemin)\b|\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b|\b[A-Z]{2}\s+\d{5}\b|^(?:canada|usa|united\s+states|france|germany|uk|united\s+kingdom|uae|australia|switzerland|belgium|spain)$)/i;

  function extractPeriod(text) {
    const s = String(text || '');
    const m1 = s.match(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\s*(?:-|–|—|to)\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?\d{1,2}(?:,?\s*20\d{2})?)/i);
    if (m1) return m1[1].replace(/\s+/g, ' ').trim();
    const m2 = s.match(/\b(\d{1,2}[\/.-]\d{1,2}[\/.-]20\d{2}\s*(?:-|–|—|to)\s*\d{1,2}[\/.-]\d{1,2}[\/.-]20\d{2})/i);
    if (m2) return m2[1].replace(/\s+/g, ' ').trim();
    return '';
  }

  function parsePriceSegment(seg, defaultPeriod = '') {
    const s = String(seg || '').trim();
    if (!s) return null;

    // 1. Hourly pattern: "38 hours @ 15 CAD/hr", "12 hrs at $50/h", "10h x 45 EUR"
    const hrMatch = s.match(
      /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\s*(?:@|at|x|×|\*)\s*(?:[$€£]|CA\$|A\$|USD|EUR|GBP|CAD|AUD|TND|DT)?\s*([\d.,]+)\s*(?:[$€£]|USD|EUR|GBP|CAD|AUD|TND|DT)?(?:\s*\/\s*(?:hr|hour|h))?/i
    );
    if (hrMatch) {
      const qty = parseFloat(hrMatch[1]) || 1;
      const rate = parseNumber(hrMatch[2]);
      if (rate > 0) {
        let desc = s.replace(hrMatch[0], ' ').replace(/\([^)]*\)/g, ' ');
        if (defaultPeriod) desc = desc.replace(defaultPeriod, ' ');
        desc = desc.replace(/\b(?:for|on|during)\b\s*$/i, '').replace(/^\s*(?:for|on|–|-)+\s*/i, '').replace(/\s+/g, ' ').trim();
        return {
          description: desc || 'Consulting Hours',
          period: defaultPeriod,
          qty,
          rate,
          isHourly: true,
        };
      }
    }

    // 2. Flat price pattern: "Logo Design $450", "2x UX Audit €600"
    const priceMatch = s.match(/(?:([$€£]|CA\$|A\$|USD|EUR|GBP|CAD|AUD|TND|DT)\s*([\d.,]+)|([\d.,]+)\s*([$€£]|USD|EUR|GBP|CAD|AUD|TND|DT)\b)/i);
    if (!priceMatch) return null;

    const rawNum = priceMatch[2] || priceMatch[3];
    const rate = parseNumber(rawNum);
    if (rate <= 0) return null;

    let desc = s.replace(priceMatch[0], ' ').replace(/\s+/g, ' ').trim();
    if (defaultPeriod) desc = desc.replace(defaultPeriod, ' ');
    let qty = 1;
    const qtyPrefix = desc.match(/^(\d+(?:\.\d+)?)\s*[x×]\s+(.+)$/i);
    const qtySuffix = desc.match(/^(.+?)\s+[x×]\s*(\d+(?:\.\d+)?)$/i);
    if (qtyPrefix) {
      qty = parseFloat(qtyPrefix[1]) || 1;
      desc = qtyPrefix[2].trim();
    } else if (qtySuffix) {
      desc = qtySuffix[1].trim();
      qty = parseFloat(qtySuffix[2]) || 1;
    }

    desc = desc.replace(/^[-–—•*:\s]+|[-–—:\s]+$/g, '').trim();
    if (!desc) desc = 'Service Item';

    return { description: desc, period: defaultPeriod, qty, rate, isHourly: false };
  }

  function parseMagicText(raw) {
    const input = String(raw || '').trim();
    if (!input) {
      return { clientName: '', company: '', email: '', clientAddress: '', currency: '', unitLabel: '', items: [] };
    }

    const currency = detectCurrency(input);
    const period = extractPeriod(input);

    // 1. Extract email
    const emailMatch = input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const email = emailMatch ? emailMatch[0].trim() : '';

    // 2. Extract line items & header/address segments
    const items = [];
    const leftoverHeaderParts = [];

    const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      const dashSplit = line.split(/\s+[-–—]\s+/);
      if (dashSplit.length >= 2 && !parsePriceSegment(dashSplit[0], period)) {
        leftoverHeaderParts.push(dashSplit[0]);
        const itemBlob = dashSplit.slice(1).join(' - ');
        const fullBlobParsed = parsePriceSegment(itemBlob, period);
        if (fullBlobParsed && fullBlobParsed.isHourly) {
          items.push(fullBlobParsed);
        } else {
          for (const chunk of itemBlob.split(/[,;|]+/)) {
            const parsed = parsePriceSegment(chunk, period);
            if (parsed) items.push(parsed);
          }
        }
        continue;
      }

      const fullLineParsed = parsePriceSegment(line, period);
      if (fullLineParsed && fullLineParsed.isHourly) {
        items.push(fullLineParsed);
        continue;
      }

      const chunks = line.split(/[,;|]+/);
      for (const chunk of chunks) {
        const parsed = parsePriceSegment(chunk, period);
        if (parsed) {
          items.push(parsed);
        } else {
          leftoverHeaderParts.push(chunk);
        }
      }
    }

    // 3. Separate Client Name, Company, and Client Address
    let clientName = '';
    let company = '';
    const addressParts = [];

    const cleanParts = leftoverHeaderParts
      .join(',')
      .split(/[,;|]+/)
      .map((p) => p.replace(email, '').replace(/\b(?:from|to|client|contact|email|quote|invoice)\s*[:\-]/gi, '').trim())
      .filter((p) => p.length >= 2 && !/^[\d\s\-+()]+$/.test(p));

    for (const part of cleanParts) {
      if (ADDRESS_HINT_RX.test(part)) {
        addressParts.push(part);
      } else if (!company && COMPANY_HINT_RX.test(part)) {
        company = part;
      } else if (addressParts.length > 0 && addressParts.length < 3 && /^[A-Z][a-zA-ZÀ-ÿ\s.-]+$/.test(part)) {
        // City token following a street or preceding postal/country
        addressParts.push(part);
      } else if (!clientName) {
        clientName = part;
      } else if (!company) {
        company = part;
      }
    }

    const clientAddress = addressParts.join('\n');
    const hasHourly = items.some((it) => it.isHourly);
    const unitLabel = hasHourly ? 'Hours' : (items.length > 0 ? 'Qty' : '');

    return {
      clientName,
      company,
      email,
      clientAddress,
      currency,
      unitLabel,
      items: items.map(({ description, period: p, qty, rate }) => ({ description, period: p, qty, rate })),
    };
  }

  function buildShareMessage(inv = {}, profile = {}) {
    const curr = inv.currency || 'USD';
    const items = inv.items || [];
    const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const tax = subtotal * ((Number(inv.taxPct) || 0) / 100);
    const total = Math.max(0, subtotal + tax - (Number(inv.discount) || 0));
    const totalStr = formatMoney(total, curr);
    const num = inv.invoiceNumber || 'INV-001';
    const client = inv.clientName || inv.clientCompany || '';
    const sender = profile.name || 'SideInvoice';
    const due = inv.dueDate || '';
    const pay = profile.payment ? `\n\n${profile.payment}` : '';
    const lang = inv.lang || 'en';

    const templates = {
      en: {
        subject: `Invoice ${num} — ${totalStr}`,
        body: `Hi${client ? ` ${client}` : ''},\n\nPlease find attached invoice ${num} for ${totalStr}${due ? ` (due ${due})` : ''}.${pay}\n\nThank you,\n${sender}`,
      },
      fr: {
        subject: `Facture ${num} — ${totalStr}`,
        body: `Bonjour${client ? ` ${client}` : ''},\n\nVeuillez trouver ci-joint la facture ${num} d'un montant de ${totalStr}${due ? ` (échéance : ${due})` : ''}.${pay}\n\nMerci,\n${sender}`,
      },
      de: {
        subject: `Rechnung ${num} — ${totalStr}`,
        body: `Hallo${client ? ` ${client}` : ''},\n\nanbei erhalten Sie die Rechnung ${num} über ${totalStr}${due ? ` (fällig am ${due})` : ''}.${pay}\n\nVielen Dank,\n${sender}`,
      },
      es: {
        subject: `Factura ${num} — ${totalStr}`,
        body: `Hola${client ? ` ${client}` : ''},\n\nAdjunto la factura ${num} por ${totalStr}${due ? ` (vencimiento: ${due})` : ''}.${pay}\n\nGracias,\n${sender}`,
      },
      ar: {
        subject: `فاتورة ${num} — ${totalStr}`,
        body: `مرحباً${client ? ` ${client}` : ''}،\n\nمرفق لكم الفاتورة رقم ${num} بقيمة ${totalStr}${due ? ` (تاريخ الاستحقاق: ${due})` : ''}.${pay}\n\nشكراً لكم،\n${sender}`,
      },
    };
    return templates[lang] || templates.en;
  }

  global.SideInvoiceParser = {
    CURRENCIES,
    formatMoney,
    parseMagicText,
    buildShareMessage,
  };
})(typeof window !== 'undefined' ? window : globalThis);
