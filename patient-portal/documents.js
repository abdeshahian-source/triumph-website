/* Triumph patient portal: existing-patient document upload.
   Files are combined in the browser into one PDF (pdf-lib) and posted to the
   same BAA-covered Google Apps Script used by the intake, which emails it to
   info@triumphorthospine.com. Nothing is stored on the website. */
(function () {
  'use strict';
  const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycby6Q-aHFa7u1zEJXlH6R2u3r-7oUH69yIC1HjOr5ttLx568ZVXnevpO_pYnZEH9A9RS/exec";
  const MAX_FILES = 10;
  const MAX_TOTAL = 20 * 1024 * 1024;
  const files = [];
  const $ = (s) => document.querySelector(s);

  document.getElementById('year').textContent = new Date().getFullYear();

  const fmt = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const total = () => files.reduce((a, f) => a + f.size, 0);
  const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const isImg = (f) => (f.type || '').startsWith('image/') || /\.(jpe?g|png|heic|heif|webp|gif|bmp)$/i.test(f.name);

  function showError(msg) { const e = $('#docError'); e.textContent = msg || ''; e.style.display = msg ? 'block' : 'none'; }

  function render() {
    const ul = $('#docList'); ul.innerHTML = '';
    files.forEach((f, i) => {
      const li = document.createElement('li');
      const left = document.createElement('span'); left.className = 'doc-list__name';
      left.textContent = f.name;
      const sz = document.createElement('span'); sz.className = 'doc-list__size'; sz.textContent = fmt(f.size);
      left.appendChild(sz);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'upload-preview__remove'; btn.textContent = 'Remove';
      btn.onclick = () => { files.splice(i, 1); render(); };
      li.append(left, btn); ul.appendChild(li);
    });
    $('#docTotal').textContent = files.length ? `${files.length} file${files.length > 1 ? 's' : ''} · ${fmt(total())}` : '';
  }

  function addFiles(list) {
    showError('');
    for (const f of list) {
      if (!isPdf(f) && !isImg(f)) { showError(`"${f.name}" isn't supported. Please use PDF, JPG, PNG or HEIC.`); continue; }
      if (files.length >= MAX_FILES) { showError(`You can send up to ${MAX_FILES} files at a time.`); break; }
      if (total() + f.size > MAX_TOTAL) { showError('That would go over 20 MB. Send the rest in a second upload, or email them to info@triumphorthospine.com.'); break; }
      files.push(f);
    }
    render();
  }

  const input = $('#docInput');
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  const zone = document.querySelector('[data-upload="docs"]');
  ['dragover', 'dragenter'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('dragover'); }));
  zone.addEventListener('drop', e => addFiles(e.dataTransfer.files));

  // Any image the browser can display -> JPEG bytes (handles HEIC on iPhone Safari).
  function imageToJpeg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxSide = 2200;
        const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? b.arrayBuffer().then(resolve) : reject(new Error('convert')), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo format could not be read. Please use JPG or PNG.')); };
      img.src = url;
    });
  }

  async function buildPdf(d) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const out = await PDFDocument.create();
    const font = await out.embedFont(StandardFonts.Helvetica);
    const bold = await out.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792;
    const cover = out.addPage([W, H]);
    let y = H - 72;
    cover.drawText('Triumph Ortho & Spine', { x: 72, y, size: 18, font: bold, color: rgb(0.04, 0.06, 0.1) }); y -= 26;
    cover.drawText('Patient documents submitted through the patient portal', { x: 72, y, size: 11, font }); y -= 36;
    const rows = [
      ['Patient', `${d.firstName} ${d.lastName}`], ['Date of birth', d.dob], ['Phone', d.phone],
      ['Email', d.email || '-'], ['Doctor', d.doctor || 'Not sure'], ['Document type', d.docType],
      ['Submitted', new Date().toLocaleString('en-US')], ['Files', files.map(f => f.name).join(', ')],
    ];
    for (const [k, v] of rows) {
      cover.drawText(k + ':', { x: 72, y, size: 11, font: bold });
      const text = String(v).replace(/[^\x20-\x7E]/g, '?');
      const lines = text.match(/.{1,70}(\s|$)|.{1,70}/g) || [''];
      lines.forEach((ln, i) => cover.drawText(ln.trim(), { x: 190, y: y - i * 14, size: 11, font }));
      y -= 14 * lines.length + 8;
    }
    if (d.note) {
      y -= 6; cover.drawText('Note:', { x: 72, y, size: 11, font: bold });
      const note = d.note.replace(/[^\x20-\x7E\n]/g, '?');
      const lines = note.split('\n').flatMap(p => p.match(/.{1,80}(\s|$)|.{1,80}/g) || ['']);
      lines.slice(0, 30).forEach((ln, i) => cover.drawText(ln.trim(), { x: 190, y: y - i * 14, size: 11, font }));
    }
    for (const f of files) {
      if (isPdf(f)) {
        let src;
        try { src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true }); }
        catch (e) { throw new Error(`"${f.name}" could not be opened. If it is password-protected, please remove the password or email it to us.`); }
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(p => out.addPage(p));
      } else {
        const jpg = await out.embedJpg(await imageToJpeg(f));
        const page = out.addPage([W, H]);
        const m = 36, s = Math.min((W - 2 * m) / jpg.width, (H - 2 * m) / jpg.height);
        page.drawImage(jpg, { x: (W - jpg.width * s) / 2, y: (H - jpg.height * s) / 2, width: jpg.width * s, height: jpg.height * s });
      }
    }
    return out.save();
  }

  function b64(bytes) {
    let s = ''; const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }

  function status(kind, html) { const el = $('#autoSendStatus'); el.style.display = 'block'; el.className = 'autosend autosend--' + kind; el.innerHTML = html; }

  $('#docForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let ok = true;
    ['firstName', 'lastName', 'dob', 'phone'].forEach(id => {
      const el = document.getElementById(id); const bad = !el.value.trim();
      el.closest('.field').classList.toggle('has-error', bad); if (bad) ok = false;
    });
    if (!files.length) { showError('Please add at least one file.'); ok = false; }
    if (!ok) return;
    const d = {
      firstName: $('#firstName').value.trim(), lastName: $('#lastName').value.trim(), dob: $('#dob').value,
      phone: $('#phone').value.trim(), email: $('#email').value.trim(), doctor: $('#doctor').value,
      docType: $('#docType').value, note: $('#note').value.trim(),
    };
    const btn = $('#sendBtn'); btn.disabled = true;
    status('sending', '<span>Preparing and sending your documents&hellip;</span>');
    let bytes;
    try { bytes = await buildPdf(d); }
    catch (err) { btn.disabled = false; status('fail', `<div><strong>We couldn't prepare your files.</strong> ${err.message || ''}</div>`); return; }
    const safe = (s) => (s || 'patient').replace(/[^\w\-]/g, '_');
    const fname = `Triumph_Documents_${safe(d.lastName)}_${safe(d.firstName)}_${new Date().toISOString().slice(0, 10)}.pdf`;
    const name = `${d.firstName} ${d.lastName}`;
    try {
      const ctrl = ('AbortController' in window) ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 120000) : null;
      const r = await fetch(APPS_SCRIPT_URL, {
        method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'intakePdf', patientName: name + ' (documents: ' + d.docType + ')', patientDob: d.dob,
          patientPhone: d.phone, patientEmail: d.email, filename: fname, pdfBase64: b64(bytes) }),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (t) clearTimeout(t);
      const data = await r.json().catch(() => ({ ok: false }));
      if (!data || !data.ok) throw new Error((data && data.error) || 'Send failed');
      status('ok', '<div><strong>Sent to Triumph.</strong> Your documents are on their way to our care team. Thank you!</div>');
      files.length = 0; render(); $('#docForm').reset();
    } catch (err) {
      btn.disabled = false;
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove();
      $('#emailLink').href = `mailto:info@triumphorthospine.com?subject=${encodeURIComponent('Patient documents - ' + name)}&body=${encodeURIComponent('Hello Triumph team,\n\nAttached are my documents.\n\nName: ' + name + '\nDOB: ' + d.dob + '\nPhone: ' + d.phone + '\n\nThank you.')}`;
      $('#postFail').style.display = 'block';
      status('fail', '<div><strong>Secure send didn\'t go through.</strong> Please use <em>Email it instead</em> below, or call 1-877-215-PAIN.</div>');
    }
  });
})();
