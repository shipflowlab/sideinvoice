(function () {
  'use strict';

  const FREE_EXPORT_LIMIT = 3;
  const DEV_PRO_CODE = 'SIDEPRO2026';
  const STORAGE_KEYS = {
    profile: 'sideinvoice_profile',
    history: 'sideinvoice_history',
    active: 'sideinvoice_active_invoice',
    meta: 'sideinvoice_meta',
  };

  const P = window.SideInvoiceParser;
  const $ = (id) => document.getElementById(id);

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

  function storageSet(obj) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(obj, resolve);
      } else {
        for (const [k, v] of Object.entries(obj)) {
          try {
            localStorage.setItem(k, JSON.stringify(v));
          } catch (_) {}
        }
        resolve();
      }
    });
  }

  let profile = {
    name: '',
    email: '',
    phone: '',
    address: '',
    taxId: '',
    payment: '',
    logo: '',
  };

  let history = [];
  let meta = {
    nextSeq: 1,
    freeExports: 0,
    isPro: false,
    licenseKey: '',
  };

  function todayStr(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function defaultInvoice(seq = 1) {
    return {
      id: `inv-${Date.now()}`,
      invoiceNumber: `INV-${String(seq).padStart(3, '0')}`,
      issueDate: todayStr(0),
      dueDate: todayStr(14),
      currency: 'USD',
      unitLabel: 'Hours',
      lang: 'en',
      status: 'UNPAID',
      clientName: '',
      clientCompany: '',
      clientEmail: '',
      clientAddress: '',
      items: [{ description: 'Design & Consulting Services', period: '', qty: 1, rate: 500 }],
      taxPct: 0,
      discount: 0,
      theme: 'swiss',
      accentColor: '#4F46E5',
    };
  }

  let invoice = defaultInvoice(1);

  let toastTimer = null;
  function showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
  }

  function flashElement(el) {
    if (!el) return;
    el.classList.remove('magic-flash');
    void el.offsetWidth;
    el.classList.add('magic-flash');
  }

  function calcTotals(inv) {
    const subtotal = (inv.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const tax = subtotal * ((Number(inv.taxPct) || 0) / 100);
    const discount = Number(inv.discount) || 0;
    const total = Math.max(0, subtotal + tax - discount);
    return { subtotal, tax, discount, total };
  }

  function updateTotalsAndPreview() {
    const { subtotal, tax, discount, total } = calcTotals(invoice);
    $('outSubtotal').textContent = P.formatMoney(subtotal, invoice.currency);
    $('outTax').textContent = P.formatMoney(tax, invoice.currency);
    $('outDiscount').textContent = `-${P.formatMoney(discount, invoice.currency)}`;
    $('outTotal').textContent = P.formatMoney(total, invoice.currency);

    const mp = $('miniPreview');
    mp.className = `mini-preview theme-${invoice.theme}`;
    mp.style.setProperty('--accent', invoice.accentColor);
    mp.innerHTML = `
      <div class="mini-top">
        <div>
          <strong>${profile.name || 'Your Business'}</strong>
          <div>${invoice.invoiceNumber} &bull; ${invoice.issueDate}</div>
        </div>
        <div>
          ${invoice.status === 'PAID' ? '<span class="mini-paid">PAID</span>' : `<strong>${P.formatMoney(total, invoice.currency)}</strong>`}
        </div>
      </div>
      <div>To: <strong>${invoice.clientName || 'Client Name'}</strong>${invoice.clientCompany ? ` (${invoice.clientCompany})` : ''}</div>
      <div>${invoice.items.length} item(s) &bull; Total ${P.formatMoney(total, invoice.currency)}</div>
    `;
  }

  function renderItems() {
    const box = $('itemsList');
    box.innerHTML = '';
    invoice.items.forEach((it, idx) => {
      const card = document.createElement('div');
      card.className = 'item-card';

      const top = document.createElement('div');
      top.className = 'item-top';

      const descIn = document.createElement('textarea');
      descIn.rows = 2;
      descIn.placeholder = '• Website creation\n• POS & inventory app';
      descIn.value = it.description || '';
      descIn.addEventListener('input', () => {
        invoice.items[idx].description = descIn.value;
        persistActive();
        updateTotalsAndPreview();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'del-item-btn';
      delBtn.type = 'button';
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', () => {
        if (invoice.items.length <= 1) {
          invoice.items[0] = { description: '', period: '', qty: 1, rate: 0 };
        } else {
          invoice.items.splice(idx, 1);
        }
        renderItems();
        persistActive();
        updateTotalsAndPreview();
      });
      top.append(descIn, delBtn);

      const metaRow = document.createElement('div');
      metaRow.className = 'item-meta-row';

      const wrapMini = (labelText, inputEl) => {
        const w = document.createElement('div');
        w.className = 'item-mini-field';
        const lbl = document.createElement('label');
        lbl.textContent = labelText;
        w.append(lbl, inputEl);
        return w;
      };

      const perIn = document.createElement('input');
      perIn.type = 'text';
      perIn.placeholder = 'May 1 - 31';
      perIn.value = it.period || '';
      perIn.addEventListener('input', () => {
        invoice.items[idx].period = perIn.value;
        persistActive();
      });

      const qtyIn = document.createElement('input');
      qtyIn.type = 'number';
      qtyIn.min = '0';
      qtyIn.step = '0.5';
      qtyIn.placeholder = 'Hours';
      qtyIn.value = it.qty;
      qtyIn.addEventListener('input', () => {
        invoice.items[idx].qty = parseFloat(qtyIn.value) || 0;
        persistActive();
        updateTotalsAndPreview();
      });

      const rateIn = document.createElement('input');
      rateIn.type = 'number';
      rateIn.min = '0';
      rateIn.step = '0.01';
      rateIn.placeholder = 'Rate';
      rateIn.value = it.rate;
      rateIn.addEventListener('input', () => {
        invoice.items[idx].rate = parseFloat(rateIn.value) || 0;
        persistActive();
        updateTotalsAndPreview();
      });

      metaRow.append(
        wrapMini('Period', perIn),
        wrapMini(invoice.unitLabel || 'Hours', qtyIn),
        wrapMini('Rate', rateIn)
      );
      card.append(top, metaRow);
      box.appendChild(card);
    });
  }

  function syncFormFromInvoice() {
    $('invNumber').value = invoice.invoiceNumber || 'INV-001';
    $('invCurrency').value = invoice.currency || 'USD';
    $('invUnitLabel').value = invoice.unitLabel || 'Hours';
    $('invLang').value = invoice.lang || 'en';
    $('invDate').value = invoice.issueDate || todayStr(0);
    $('invDue').value = invoice.dueDate || todayStr(14);
    $('clientName').value = invoice.clientName || '';
    $('clientCompany').value = invoice.clientCompany || '';
    $('clientEmail').value = invoice.clientEmail || '';
    $('clientAddress').value = invoice.clientAddress || '';
    $('invTax').value = invoice.taxPct || 0;
    $('invDiscount').value = invoice.discount || 0;

    const stBtn = $('statusToggleBtn');
    stBtn.textContent = invoice.status;
    stBtn.className = `status-pill ${invoice.status === 'PAID' ? 'paid' : 'unpaid'}`;

    document.querySelectorAll('.theme-chip').forEach((c) => {
      c.classList.toggle('active', c.getAttribute('data-theme') === invoice.theme);
    });
    $('accentPicker').value = invoice.accentColor || '#4F46E5';
    document.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s.getAttribute('data-color').toLowerCase() === (invoice.accentColor || '').toLowerCase());
    });

    renderItems();
    updateTotalsAndPreview();
  }

  function syncProfileForm() {
    $('profName').value = profile.name || '';
    $('profEmail').value = profile.email || '';
    $('profPhone').value = profile.phone || '';
    $('profAddress').value = profile.address || '';
    $('profTaxId').value = profile.taxId || '';
    $('profPayment').value = profile.payment || '';
    const prev = $('profLogoPreview');
    const rem = $('removeLogoBtn');
    if (profile.logo) {
      prev.src = profile.logo;
      prev.classList.remove('hidden');
      rem.classList.remove('hidden');
    } else {
      prev.classList.add('hidden');
      rem.classList.add('hidden');
    }
  }

  function refreshPlanUI() {
    const pill = $('planBadgeBtn');
    if (meta.isPro) {
      pill.textContent = 'PRO';
      pill.classList.add('pro');
      $('deactivateProBtn').classList.remove('hidden');
    } else {
      pill.textContent = `Free (${meta.freeExports}/${FREE_EXPORT_LIMIT})`;
      pill.classList.remove('pro');
      $('deactivateProBtn').classList.add('hidden');
    }
  }

  function renderHistory() {
    $('historyCount').textContent = String(history.length);
    const list = $('historyList');
    if (history.length === 0) {
      list.innerHTML = `<div style="color:#64748b;font-size:12px;">No saved invoices yet. Click <strong>Save Draft</strong> or <strong>Download PDF</strong> in the Editor.</div>`;
      return;
    }
    list.innerHTML = '';
    history.forEach((h, idx) => {
      const { total } = calcTotals(h);
      const row = document.createElement('div');
      row.className = 'hist-row';
      row.innerHTML = `
        <div class="hist-top">
          <span>${h.invoiceNumber} &mdash; ${h.clientName || h.clientCompany || 'Unnamed Client'}</span>
          <span class="status-pill ${h.status === 'PAID' ? 'paid' : 'unpaid'}">${h.status}</span>
        </div>
        <div class="hist-sub">${h.issueDate} &bull; ${P.formatMoney(total, h.currency)} (${h.theme})</div>
        <div class="hist-actions">
          <button class="btn btn-ghost btn-xs act-load" type="button">Load</button>
          <button class="btn btn-ghost btn-xs act-dup" type="button">Duplicate</button>
          <button class="btn btn-ghost btn-xs act-paid" type="button">Mark ${h.status === 'PAID' ? 'UNPAID' : 'PAID'}</button>
          <button class="btn btn-ghost btn-xs act-del" type="button">Delete</button>
        </div>
      `;
      row.querySelector('.act-load').addEventListener('click', () => {
        invoice = JSON.parse(JSON.stringify(h));
        syncFormFromInvoice();
        persistActive();
        switchTab('editor');
        showToast(`Loaded ${h.invoiceNumber}`);
      });
      row.querySelector('.act-dup').addEventListener('click', () => {
        meta.nextSeq += 1;
        const copy = JSON.parse(JSON.stringify(h));
        copy.id = `inv-${Date.now()}`;
        copy.invoiceNumber = `INV-${String(meta.nextSeq).padStart(3, '0')}`;
        copy.issueDate = todayStr(0);
        copy.status = 'UNPAID';
        invoice = copy;
        syncFormFromInvoice();
        storageSet({ [STORAGE_KEYS.meta]: meta, [STORAGE_KEYS.active]: invoice });
        switchTab('editor');
        showToast(`Duplicated as ${copy.invoiceNumber}`);
      });
      row.querySelector('.act-paid').addEventListener('click', () => {
        history[idx].status = history[idx].status === 'PAID' ? 'UNPAID' : 'PAID';
        if (invoice.id === history[idx].id) {
          invoice.status = history[idx].status;
          syncFormFromInvoice();
        }
        storageSet({ [STORAGE_KEYS.history]: history, [STORAGE_KEYS.active]: invoice });
        renderHistory();
        showToast(`Marked ${history[idx].status}`);
      });
      row.querySelector('.act-del').addEventListener('click', () => {
        history.splice(idx, 1);
        storageSet({ [STORAGE_KEYS.history]: history });
        renderHistory();
      });
      list.appendChild(row);
    });
  }

  function switchTab(name) {
    document.querySelectorAll('.nav-tab').forEach((b) => {
      const act = b.getAttribute('data-tab') === name;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', act ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
    $(`tab-${name}`).classList.remove('hidden');
  }

  function persistActive() {
    storageSet({ [STORAGE_KEYS.active]: invoice });
  }

  function saveCurrentToHistory() {
    const existingIdx = history.findIndex((x) => x.id === invoice.id);
    const snap = JSON.parse(JSON.stringify(invoice));
    if (existingIdx >= 0) {
      history[existingIdx] = snap;
    } else {
      history.unshift(snap);
      meta.nextSeq = Math.max(meta.nextSeq + 1, history.length + 1);
    }
    storageSet({ [STORAGE_KEYS.history]: history.slice(0, 100), [STORAGE_KEYS.meta]: meta });
    renderHistory();
  }

  const GUMROAD_PRODUCT_ID = 'wnpCvtkNKhvU7FnclkaAUg==';

  // Structured license verification (Dev test key + Live Gumroad License API)
  async function verifyProLicense(rawKey) {
    const key = String(rawKey || '').trim();
    if (!key) return { ok: false, message: 'Please enter a license key.' };
    if (key.toUpperCase() === DEV_PRO_CODE) {
      return { ok: true, message: 'Developer Pro activated! All themes & unlimited PDFs unlocked.' };
    }
    try {
      const body = new URLSearchParams({
        product_id: GUMROAD_PRODUCT_ID,
        license_key: key,
        increment_uses_count: 'true',
      });
      const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = await res.json();
      if (data && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
        return { ok: true, message: 'Pro license activated! All themes & unlimited PDFs unlocked.' };
      }
      return { ok: false, message: data?.message || 'License key could not be verified or was refunded.' };
    } catch (_) {
      return { ok: false, message: 'Network error contacting Gumroad verification API.' };
    }
  }

  // Event Listeners
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  $('magicToggleBtn').addEventListener('click', () => {
    const body = $('magicBody');
    const hidden = body.classList.toggle('hidden');
    $('magicChevron').textContent = hidden ? '▸' : '▾';
  });

  $('magicSampleBtn').addEventListener('click', () => {
    $('magicInput').value = 'John Doe, Acme Corp, john@acme.com - Logo Design $450, Brand Guide $300';
  });

  $('magicParseBtn').addEventListener('click', () => {
    const raw = $('magicInput').value;
    const res = P.parseMagicText(raw);
    if (!res.clientName && !res.company && !res.email && res.items.length === 0) {
      showToast('Nothing detected — try pasting text with prices like $450');
      return;
    }
    if (res.clientName) { invoice.clientName = res.clientName; flashElement($('clientName')); }
    if (res.company) { invoice.clientCompany = res.company; flashElement($('clientCompany')); }
    if (res.email) { invoice.clientEmail = res.email; flashElement($('clientEmail')); }
    if (res.clientAddress) { invoice.clientAddress = res.clientAddress; flashElement($('clientAddress')); }
    if (res.currency) { invoice.currency = res.currency; flashElement($('invCurrency')); }
    if (res.unitLabel) { invoice.unitLabel = res.unitLabel; flashElement($('invUnitLabel')); }
    if (res.items.length > 0) { invoice.items = res.items; }

    syncFormFromInvoice();
    persistActive();
    showToast(`Magic-Parsed ${res.items.length} item(s)!`);
  });

  const bindField = (id, key, isNum = false) => {
    $(id).addEventListener('input', () => {
      invoice[key] = isNum ? parseFloat($(id).value) || 0 : $(id).value;
      persistActive();
      updateTotalsAndPreview();
    });
  };
  bindField('invNumber', 'invoiceNumber');
  bindField('invCurrency', 'currency');
  $('invUnitLabel').addEventListener('input', () => {
    invoice.unitLabel = $('invUnitLabel').value;
    renderItems();
    persistActive();
    updateTotalsAndPreview();
  });
  bindField('invLang', 'lang');
  bindField('invDate', 'issueDate');
  bindField('invDue', 'dueDate');
  bindField('clientName', 'clientName');
  bindField('clientCompany', 'clientCompany');
  bindField('clientEmail', 'clientEmail');
  bindField('clientAddress', 'clientAddress');
  bindField('invTax', 'taxPct', true);
  bindField('invDiscount', 'discount', true);

  $('statusToggleBtn').addEventListener('click', () => {
    invoice.status = invoice.status === 'PAID' ? 'UNPAID' : 'PAID';
    syncFormFromInvoice();
    persistActive();
  });

  $('addItemBtn').addEventListener('click', () => {
    invoice.items.push({ description: '', period: '', qty: 1, rate: 0 });
    renderItems();
    persistActive();
    updateTotalsAndPreview();
  });

  document.querySelectorAll('.theme-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const th = chip.getAttribute('data-theme');
      if (th !== 'swiss' && !meta.isPro) {
        $('proModal').classList.remove('hidden');
        showToast('Creative Studio & Classic Executive require Pro');
        return;
      }
      invoice.theme = th;
      syncFormFromInvoice();
      persistActive();
    });
  });

  document.querySelectorAll('.swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      invoice.accentColor = sw.getAttribute('data-color');
      syncFormFromInvoice();
      persistActive();
    });
  });
  $('accentPicker').addEventListener('input', () => {
    invoice.accentColor = $('accentPicker').value;
    syncFormFromInvoice();
    persistActive();
  });

  $('saveHistoryBtn').addEventListener('click', () => {
    saveCurrentToHistory();
    showToast('Saved!');
  });

  $('newInvoiceBtn').addEventListener('click', () => {
    meta.nextSeq += 1;
    invoice = defaultInvoice(meta.nextSeq);
    syncFormFromInvoice();
    storageSet({ [STORAGE_KEYS.meta]: meta, [STORAGE_KEYS.active]: invoice });
    switchTab('editor');
  });

  $('downloadPdfBtn').addEventListener('click', async () => {
    if (!meta.isPro && meta.freeExports >= FREE_EXPORT_LIMIT) {
      $('proModal').classList.remove('hidden');
      showToast('Free export limit (3/3) reached — Upgrade to Pro');
      return;
    }
    if (!meta.isPro) {
      meta.freeExports += 1;
      refreshPlanUI();
    }
    saveCurrentToHistory();
    await storageSet({ [STORAGE_KEYS.active]: invoice, [STORAGE_KEYS.meta]: meta, [STORAGE_KEYS.profile]: profile });
    const url = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
      ? chrome.runtime.getURL('print.html')
      : './print.html';
    window.open(url, '_blank');
  });

  function openShareTarget(channel) {
    const { subject, body } = P.buildShareMessage(invoice, profile);
    const to = encodeURIComponent(invoice.clientEmail || '');
    const su = encodeURIComponent(subject);
    const bo = encodeURIComponent(body);
    const full = encodeURIComponent(`${subject}\n\n${body}`);
    let url = '';
    if (channel === 'gmail') url = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${bo}`;
    else if (channel === 'whatsapp') url = `https://wa.me/?text=${full}`;
    else if (channel === 'telegram') url = `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${full}`;
    else url = `mailto:${invoice.clientEmail || ''}?subject=${su}&body=${bo}`;
    window.open(url, '_blank');
  }

  $('sendGmailBtn').addEventListener('click', () => openShareTarget('gmail'));
  $('sendWaBtn').addEventListener('click', () => openShareTarget('whatsapp'));
  $('sendTgBtn').addEventListener('click', () => openShareTarget('telegram'));
  $('sendMailBtn').addEventListener('click', () => openShareTarget('email'));

  // Profile auto-save
  ['profName', 'profEmail', 'profPhone', 'profAddress', 'profTaxId', 'profPayment'].forEach((id) => {
    const key = id.replace('prof', '').toLowerCase();
    const map = { name: 'name', email: 'email', phone: 'phone', address: 'address', taxid: 'taxId', payment: 'payment' };
    $(id).addEventListener('input', () => {
      profile[map[key]] = $(id).value;
      storageSet({ [STORAGE_KEYS.profile]: profile });
      updateTotalsAndPreview();
    });
  });

  $('profLogoInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      profile.logo = String(reader.result || '');
      storageSet({ [STORAGE_KEYS.profile]: profile });
      syncProfileForm();
      showToast('Logo Saved!');
    };
    reader.readAsDataURL(file);
  });

  $('removeLogoBtn').addEventListener('click', () => {
    profile.logo = '';
    $('profLogoInput').value = '';
    storageSet({ [STORAGE_KEYS.profile]: profile });
    syncProfileForm();
  });

  // Pro Modal
  $('planBadgeBtn').addEventListener('click', () => $('proModal').classList.remove('hidden'));
  $('closeProModalBtn').addEventListener('click', () => $('proModal').classList.add('hidden'));
  $('proModal').addEventListener('click', (e) => {
    if (e.target === $('proModal')) $('proModal').classList.add('hidden');
  });

  $('activateProBtn').addEventListener('click', async () => {
    const res = await verifyProLicense($('licenseKeyInput').value);
    const msgEl = $('licenseStatusMsg');
    msgEl.textContent = res.message;
    msgEl.className = `license-msg ${res.ok ? 'ok' : 'err'}`;
    if (res.ok) {
      meta.isPro = true;
      meta.licenseKey = $('licenseKeyInput').value.trim();
      await storageSet({ [STORAGE_KEYS.meta]: meta });
      refreshPlanUI();
      showToast('SideInvoice Pro Activated!');
    }
  });

  $('deactivateProBtn').addEventListener('click', async () => {
    meta.isPro = false;
    meta.licenseKey = '';
    if (invoice.theme !== 'swiss') invoice.theme = 'swiss';
    await storageSet({ [STORAGE_KEYS.meta]: meta, [STORAGE_KEYS.active]: invoice });
    refreshPlanUI();
    syncFormFromInvoice();
    $('proModal').classList.add('hidden');
    showToast('Reset to Free Tier');
  });

  // Init
  storageGet([STORAGE_KEYS.profile, STORAGE_KEYS.history, STORAGE_KEYS.active, STORAGE_KEYS.meta]).then((data) => {
    if (data[STORAGE_KEYS.profile]) profile = { ...profile, ...data[STORAGE_KEYS.profile] };
    if (Array.isArray(data[STORAGE_KEYS.history])) history = data[STORAGE_KEYS.history];
    if (data[STORAGE_KEYS.meta]) meta = { ...meta, ...data[STORAGE_KEYS.meta] };
    invoice = data[STORAGE_KEYS.active] || defaultInvoice(meta.nextSeq);

    syncProfileForm();
    syncFormFromInvoice();
    renderHistory();
    refreshPlanUI();
  });
})();
