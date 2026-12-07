(function () {
  'use strict';

  const STORAGE_KEYS = {
    profile: 'sideinvoice_profile',
    active: 'sideinvoice_active_invoice',
    meta: 'sideinvoice_meta',
  };

  const INVOICE_I18N = {
    en: {
      invoiceWord: 'INVOICE',
      invNo: 'Invoice #:',
      date: 'Date:',
      due: 'Due:',
      paid: 'PAID',
      from: 'FROM',
      billTo: 'BILL TO',
      mobile: 'Mobile:',
      email: 'Email:',
      desc: 'Description',
      period: 'Period',
      hours: 'Hours',
      qty: 'Qty',
      rate: 'Rate',
      amount: 'Amount',
      subtotal: 'Subtotal',
      tax: 'Tax',
      discount: 'Discount',
      totalDue: 'Total Due',
      thankYou: 'Thank you.',
      termsLabel: 'Payment terms:',
      defaultTerms: 'Payable within 30 days by bank transfer or other agreed method.',
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    },
    fr: {
      invoiceWord: 'FACTURE',
      invNo: 'Facture N° :',
      date: 'Date :',
      due: 'Échéance :',
      paid: 'PAYÉE',
      from: 'DE',
      billTo: 'FACTURER À',
      mobile: 'Tél. :',
      email: 'E-mail :',
      desc: 'Description',
      period: 'Période',
      hours: 'Heures',
      qty: 'Qté',
      rate: 'Tarif',
      amount: 'Montant',
      subtotal: 'Sous-total',
      tax: 'TVA',
      discount: 'Remise',
      totalDue: 'Total à payer',
      thankYou: 'Merci pour votre confiance.',
      termsLabel: 'Conditions de paiement :',
      defaultTerms: 'Payable sous 30 jours par virement bancaire ou autre moyen convenu.',
      months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    },
    de: {
      invoiceWord: 'RECHNUNG',
      invNo: 'Rechnungs-Nr.:',
      date: 'Datum:',
      due: 'Fällig:',
      paid: 'BEZAHLT',
      from: 'VON',
      billTo: 'RECHNUNG AN',
      mobile: 'Tel.:',
      email: 'E-Mail:',
      desc: 'Beschreibung',
      period: 'Zeitraum',
      hours: 'Stunden',
      qty: 'Menge',
      rate: 'Satz',
      amount: 'Betrag',
      subtotal: 'Zwischensumme',
      tax: 'MwSt.',
      discount: 'Rabatt',
      totalDue: 'Gesamtbetrag',
      thankYou: 'Vielen Dank.',
      termsLabel: 'Zahlungsbedingungen:',
      defaultTerms: 'Zahlbar innerhalb von 30 Tagen per Überweisung oder nach Vereinbarung.',
      months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    },
    es: {
      invoiceWord: 'FACTURA',
      invNo: 'Factura N.º:',
      date: 'Fecha:',
      due: 'Vencimiento:',
      paid: 'PAGADA',
      from: 'DE',
      billTo: 'FACTURAR A',
      mobile: 'Tel.:',
      email: 'Correo:',
      desc: 'Descripción',
      period: 'Período',
      hours: 'Horas',
      qty: 'Cant.',
      rate: 'Tarifa',
      amount: 'Importe',
      subtotal: 'Subtotal',
      tax: 'Impuesto',
      discount: 'Descuento',
      totalDue: 'Total a pagar',
      thankYou: 'Gracias.',
      termsLabel: 'Condiciones de pago:',
      defaultTerms: 'Pagadero en 30 días por transferencia bancaria u otro método acordado.',
      months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    },
    ar: {
      invoiceWord: 'فاتورة',
      invNo: 'رقم الفاتورة:',
      date: 'التاريخ:',
      due: 'تاريخ الاستحقاق:',
      paid: 'مدفوعة',
      from: 'مِن',
      billTo: 'إلى',
      mobile: 'الهاتف:',
      email: 'البريد:',
      desc: 'البيان',
      period: 'الفترة',
      hours: 'الساعات',
      qty: 'الكمية',
      rate: 'السعر',
      amount: 'المبلغ',
      subtotal: 'المجموع الفرعي',
      tax: 'الضريبة',
      discount: 'الخصم',
      totalDue: 'الإجمالي المستحق',
      thankYou: 'شكراً لتعاملكم معنا.',
      termsLabel: 'شروط الدفع:',
      defaultTerms: 'يُستحق الدفع خلال 30 يوماً عبر التحويل البنكي أو الطريقة المتفق عليها.',
      months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    },
  };

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(keys, resolve);
      } else {
        const out = {};
        for (const k of keys) {
          try {
            const raw = localStorage.getItem(k);
            if (raw) out[k] = JSON.parse(raw);
          } catch (_) {}
        }
        resolve(out);
      }
    });
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatHumanDate(iso, lang = 'en') {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso || '';
    const d = parseInt(m[3], 10);
    const months = (INVOICE_I18N[lang] || INVOICE_I18N.en).months;
    const mon = months[parseInt(m[2], 10) - 1] || m[2];
    if (lang === 'en') return `${mon} ${d}, ${m[1]}`;
    if (lang === 'de') return `${d}. ${mon} ${m[1]}`;
    if (lang === 'es') return `${d} de ${mon} de ${m[1]}`;
    return `${d} ${mon} ${m[1]}`;
  }

  function formatTableMoney(val, curr) {
    const decimals = curr === 'TND' ? 3 : 2;
    const num = (Number(val) || 0).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${num} ${curr || 'USD'}`;
  }

  function renderSheet(profile, inv, meta) {
    const lang = INVOICE_I18N[inv.lang] ? inv.lang : 'en';
    const L = INVOICE_I18N[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

    const sheet = document.getElementById('invoiceSheet');
    const theme = inv.theme || 'swiss';
    const curr = inv.currency || 'USD';
    const unitLbl = inv.unitLabel === 'Qty' ? L.qty : L.hours;
    sheet.className = `sheet theme-${theme}`;
    sheet.style.setProperty('--accent', inv.accentColor || '#4F46E5');

    const items = inv.items || [];
    const showPeriod = items.some((it) => String(it.period || '').trim().length > 0);
    const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const tax = subtotal * ((Number(inv.taxPct) || 0) / 100);
    const discount = Number(inv.discount) || 0;
    const total = Math.max(0, subtotal + tax - discount);

    const fromLines = [
      profile.name || 'Your Business Name',
      profile.address,
      profile.phone ? `${L.mobile} ${profile.phone}` : '',
      profile.email ? `${L.email} ${profile.email}` : '',
      profile.taxId,
    ].filter(Boolean).join('\n');

    const toLines = [
      inv.clientCompany || inv.clientName || 'Client Name',
      inv.clientCompany && inv.clientName ? `(${inv.clientName})` : '',
      inv.clientAddress,
      inv.clientEmail,
    ].filter(Boolean).join('\n');

    const rowsHtml = items
      .map((it) => {
        const lineTot = (Number(it.qty) || 0) * (Number(it.rate) || 0);
        const qtyStr = (Number(it.qty) || 0).toFixed(2);
        return `
          <tr>
            <td class="desc-cell">${esc(it.description || 'Service')}</td>
            ${showPeriod ? `<td>${esc(it.period || '')}</td>` : ''}
            <td class="num">${qtyStr}</td>
            <td class="num">${formatTableMoney(it.rate, curr)}</td>
            <td class="num">${formatTableMoney(lineTot, curr)}</td>
          </tr>
        `;
      })
      .join('');

    const paymentText = profile.payment ? esc(profile.payment) : L.defaultTerms;

    sheet.innerHTML = `
      <header class="inv-head">
        <div class="inv-head-left">
          ${profile.logo ? `<img src="${esc(profile.logo)}" alt="Logo" class="biz-logo" />` : ''}
          <h1 class="inv-word">${esc(L.invoiceWord)}</h1>
        </div>
        <div class="inv-title-box">
          <div class="inv-meta-row"><span>${esc(L.invNo)}</span> ${esc(inv.invoiceNumber || 'INV-001')}</div>
          <div class="inv-meta-row"><span>${esc(L.date)}</span> ${esc(formatHumanDate(inv.issueDate, lang))}</div>
          <div class="inv-meta-row"><span>${esc(L.due)}</span> ${esc(formatHumanDate(inv.dueDate, lang))}</div>
          ${inv.status === 'PAID' ? `<div style="margin-top:8px;"><span class="paid-stamp">${esc(L.paid)}</span></div>` : ''}
        </div>
      </header>

      <section class="parties-grid">
        <div>
          <div class="party-lbl">${esc(L.from)}</div>
          <div class="party-body">${esc(fromLines)}</div>
        </div>
        <div>
          <div class="party-lbl">${esc(L.billTo)}</div>
          <div class="party-body">${esc(toLines)}</div>
        </div>
      </section>

      <table class="inv-table">
        <thead>
          <tr>
            <th>${esc(L.desc)}</th>
            ${showPeriod ? `<th>${esc(L.period)}</th>` : ''}
            <th class="num">${esc(unitLbl)}</th>
            <th class="num">${esc(L.rate)}</th>
            <th class="num">${esc(L.amount)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <section class="totals-wrap">
        <div class="totals-box">
          <div class="t-row"><span>${esc(L.subtotal)}</span><span>${formatTableMoney(subtotal, curr)}</span></div>
          ${inv.taxPct > 0 ? `<div class="t-row"><span>${esc(L.tax)} (${inv.taxPct}%)</span><span>${formatTableMoney(tax, curr)}</span></div>` : ''}
          ${discount > 0 ? `<div class="t-row"><span>${esc(L.discount)}</span><span>-${formatTableMoney(discount, curr)}</span></div>` : ''}
          <div class="t-row grand"><span>${esc(L.totalDue)}</span><span>${formatTableMoney(total, curr)}</span></div>
        </div>
      </section>

      <div class="thank-you">${esc(L.thankYou)}</div>
      <div class="pay-terms"><em>${esc(L.termsLabel)}</em> ${paymentText}</div>

      ${!meta?.isPro ? '<footer class="free-watermark">Generated with SideInvoice</footer>' : ''}
    `;
  }

  let currentProfile = {};
  let currentInv = { invoiceNumber: 'INV-001', currency: 'USD', lang: 'en', items: [] };

  function openShare(channel) {
    const { subject, body } = window.SideInvoiceParser.buildShareMessage(currentInv, currentProfile);
    const to = encodeURIComponent(currentInv.clientEmail || '');
    const su = encodeURIComponent(subject);
    const bo = encodeURIComponent(body);
    const full = encodeURIComponent(`${subject}\n\n${body}`);
    let url = '';
    if (channel === 'gmail') url = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${bo}`;
    else if (channel === 'whatsapp') url = `https://wa.me/?text=${full}`;
    else if (channel === 'telegram') url = `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${full}`;
    else url = `mailto:${currentInv.clientEmail || ''}?subject=${su}&body=${bo}`;
    window.open(url, '_blank');
  }

  document.getElementById('ptGmailBtn').addEventListener('click', () => openShare('gmail'));
  document.getElementById('ptWaBtn').addEventListener('click', () => openShare('whatsapp'));
  document.getElementById('ptTgBtn').addEventListener('click', () => openShare('telegram'));
  document.getElementById('ptMailBtn').addEventListener('click', () => openShare('email'));
  document.getElementById('printNowBtn').addEventListener('click', () => window.print());
  document.getElementById('closePrintBtn').addEventListener('click', () => window.close());

  storageGet([STORAGE_KEYS.profile, STORAGE_KEYS.active, STORAGE_KEYS.meta]).then((data) => {
    currentProfile = data[STORAGE_KEYS.profile] || {};
    currentInv = data[STORAGE_KEYS.active] || currentInv;
    const meta = data[STORAGE_KEYS.meta] || { isPro: false };
    document.title = `${currentInv.invoiceNumber || 'Invoice'} — SideInvoice`;
    renderSheet(currentProfile, currentInv, meta);
  });
})();
