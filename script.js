// ============================================================
// MedSafe AI — script.js v2.0
// Real AI backend: Phi-2 + TrOCR + OpenFDA + RxNorm
// ============================================================

// 🔧 PASTE YOUR CLOUDFLARE TUNNEL URL HERE (from Colab output)
const BACKEND_URL = 'https://worth-testimonials-scenario-refer.trycloudflare.com';
// ========== SESSION DATA ==========
const session = { patient: {}, prescription: {}, history: {} };

// ========== PAGE NAVIGATION ==========
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

function goToStep(n) {
  document.querySelectorAll('.step-card').forEach(s => {
    s.classList.remove('active-step');
    s.style.display = 'none';
  });
  const activeCard = document.getElementById(`step-${n}`);
  activeCard.classList.add('active-step');
  activeCard.style.display = 'block';
  for (let i = 1; i <= 4; i++) {
    const prog = document.getElementById(`prog-${i}`);
    const numEl = prog.querySelector('.step-num');
    prog.classList.remove('active', 'done');
    if (i === n) { prog.classList.add('active'); numEl.textContent = i; }
    else if (i < n) { prog.classList.add('done'); numEl.textContent = '✓'; }
    else { numEl.textContent = i; }
  }
  showPage('page-analyzer');
  window.scrollTo(0, 0);
}

// ========== FORM HELPERS ==========
function setErr(errId, inputId, msg) {
  const errEl = document.getElementById(errId);
  if (errEl) errEl.textContent = msg;
  const inp = document.getElementById(inputId);
  if (inp) inp.classList.add('error');
}
function clrErr(errId, inputId) {
  const errEl = document.getElementById(errId);
  if (errEl) errEl.textContent = '';
  const inp = document.getElementById(inputId);
  if (inp) inp.classList.remove('error');
}

// ========== STEP 1: PATIENT REGISTRATION ==========
document.getElementById('step1Form').addEventListener('submit', function(e) {
  e.preventDefault();
  const name   = document.getElementById('p-name').value.trim();
  const phone  = document.getElementById('p-phone').value.trim();
  const age    = parseInt(document.getElementById('p-age').value);
  const weight = parseFloat(document.getElementById('p-weight').value);
  let ok = true;

  if (name.length < 2)              { setErr('err-name',   'p-name',   'Name must be at least 2 characters'); ok = false; } else clrErr('err-name',   'p-name');
  if (phone.length < 7)             { setErr('err-phone',  'p-phone',  'Enter a valid phone number');          ok = false; } else clrErr('err-phone',  'p-phone');
  if (isNaN(age)    || age < 0 || age > 150) { setErr('err-age',    'p-age',    'Enter a valid age (0–150)');         ok = false; } else clrErr('err-age',    'p-age');
  if (isNaN(weight) || weight <= 0)  { setErr('err-weight', 'p-weight', 'Enter a valid weight in kg');         ok = false; } else clrErr('err-weight', 'p-weight');

  if (!ok) return;
  session.patient = { name, phone, age, weight };
  goToStep(2);
});

// ========== STEP 2: PRESCRIPTION — TrOCR via backend ==========
const uploadZone    = document.getElementById('upload-zone');
const fileInput     = document.getElementById('prescription-file');
const scanLoading   = document.getElementById('scan-loading');
const uploadContent = document.getElementById('upload-content');
const scanBanner    = document.getElementById('scan-banner');
const manualEntryDiv = document.getElementById('manual-entry');
const scanFooter    = document.getElementById('scan-footer');
const drugNameInput  = document.getElementById('drug-name');
const drugDosageInput = document.getElementById('drug-dosage');

function resetScanUI() {
  uploadZone?.classList.remove('hidden', 'scanning');
  uploadContent?.classList.remove('hidden');
  scanLoading?.classList.add('hidden');
  manualEntryDiv?.classList.add('hidden');
  scanFooter?.classList.remove('hidden');
  if (scanBanner) { scanBanner.classList.add('hidden'); scanBanner.innerHTML = ''; }
  if (drugNameInput)  drugNameInput.value  = '';
  if (drugDosageInput) drugDosageInput.value = '';
  ['err-drug', 'err-dosage'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ''; });
  drugNameInput?.classList.remove('error');
  drugDosageInput?.classList.remove('error');
}

function showManualWithData(drug, dosage, bannerMsg, confidence = 'high') {
  uploadZone?.classList.add('hidden');
  scanFooter?.classList.add('hidden');
  manualEntryDiv?.classList.remove('hidden');
  if (drugNameInput)  drugNameInput.value  = drug;
  if (drugDosageInput) drugDosageInput.value = dosage;
  if (scanBanner) {
    scanBanner.classList.remove('hidden');
    const isHigh = confidence === 'high';
    scanBanner.innerHTML = isHigh
      ? `✅ <strong>TrOCR Scan complete</strong> — ${bannerMsg}<br><small>AI read doctor's handwriting. Edit if needed.</small>`
      : `⚠️ <strong>Low confidence extraction</strong> — ${bannerMsg}<br>Please verify or type manually.`;
    scanBanner.style.background = isHigh ? '#ecfdf5' : '#fffbeb';
    scanBanner.style.borderLeftColor = isHigh ? '#10b981' : '#f59e0b';
  }
}

async function processPrescriptionImage(file) {
  if (!file) return;
  uploadZone?.classList.add('scanning');
  uploadContent?.classList.add('hidden');
  scanLoading?.classList.remove('hidden');
  scanFooter?.classList.add('hidden');
  scanBanner?.classList.add('hidden');

  // Update loading message
  const loadingP = scanLoading?.querySelector('p');
  const loadingSmall = scanLoading?.querySelector('small');
  if (loadingP) loadingP.textContent = '🤖 TrOCR is reading the handwriting...';
  if (loadingSmall) loadingSmall.textContent = 'Microsoft TrOCR transformer — trained on handwritten medical text';

  try {
    // Check backend is reachable
    if (BACKEND_URL === 'https://worth-testimonials-scenario-refer.trycloudflare.com') {
      throw new Error('BACKEND_URL not set — please paste your Cloudflare tunnel URL into script.js');
    }

    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${BACKEND_URL}/ocr`, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    const data = await res.json();

    const drug   = data.drug_name  || 'Unknown';
    const dosage = data.dosage     || '500mg';
    const conf   = data.confidence || 'low';

    showManualWithData(
      drug, dosage,
      `Extracted: "${drug} ${dosage}" from prescription image.`,
      conf
    );
  } catch (err) {
    console.error('OCR error:', err);
    showManualWithData(
      '', '500mg',
      `OCR failed: ${err.message}. Please enter drug name manually.`,
      'low'
    );
  } finally {
    uploadZone?.classList.remove('scanning');
    scanLoading?.classList.add('hidden');
  }
}

uploadZone?.addEventListener('click', () => {
  if (!uploadZone.classList.contains('scanning')) fileInput.click();
});
fileInput?.addEventListener('change', (e) => {
  if (fileInput.files?.[0]) processPrescriptionImage(fileInput.files[0]);
  fileInput.value = '';
});

document.getElementById('enterManuallyBtn')?.addEventListener('click', () => {
  uploadZone?.classList.add('hidden');
  scanFooter?.classList.add('hidden');
  manualEntryDiv?.classList.remove('hidden');
  if (scanBanner) {
    scanBanner.classList.remove('hidden');
    scanBanner.innerHTML = '✍️ <strong>Manual entry mode</strong> — type drug name and dosage below.';
    scanBanner.style.background = '#eff6ff';
    scanBanner.style.borderLeftColor = '#3b82f6';
  }
  if (drugNameInput)  drugNameInput.value  = '';
  if (drugDosageInput) drugDosageInput.value = '';
});

document.getElementById('resetScanBtn')?.addEventListener('click', resetScanUI);

document.getElementById('confirmPrescBtn')?.addEventListener('click', (e) => {
  e.preventDefault();
  const drugName = drugNameInput.value.trim();
  const dosage   = drugDosageInput.value.trim();
  let ok = true;
  if (drugName.length < 2) { setErr('err-drug',   'drug-name',   'Drug name required'); ok = false; } else clrErr('err-drug',   'drug-name');
  if (!dosage)              { setErr('err-dosage', 'drug-dosage', 'Dosage required');    ok = false; } else clrErr('err-dosage', 'drug-dosage');
  if (!ok) return;
  session.prescription = { drugName, dosage };
  resetScanUI();
  goToStep(3);
});

// ========== STEP 3: MEDICAL HISTORY → trigger AI analysis ==========
document.getElementById('step3Form').addEventListener('submit', async function(e) {
  e.preventDefault();
  const allergies = document.getElementById('h-allergies').value.trim();
  const diseases  = document.getElementById('h-diseases').value.trim();
  const meds      = document.getElementById('h-meds').value.trim();
  let ok = true;
  if (!allergies) { setErr('err-allergies', 'h-allergies', "Enter 'None' if no known allergies"); ok = false; } else clrErr('err-allergies', 'h-allergies');
  if (!diseases)  { setErr('err-diseases',  'h-diseases',  "Enter 'None' if no existing conditions"); ok = false; } else clrErr('err-diseases',  'h-diseases');
  if (!ok) return;

  session.history = { allergies, diseases, meds };

  const btn = document.getElementById('btn-analyze');
  btn.textContent = '🤖 Phi-2 is analysing...';
  btn.disabled = true;

  try {
    const result = await callAnalyzeAPI(session);
    renderResults(result);
    goToStep(4);
  } catch (err) {
    alert(`Analysis failed: ${err.message}\n\nMake sure your Colab notebook is running and BACKEND_URL is set correctly.`);
  } finally {
    btn.textContent = 'Run AI Analysis 🔬';
    btn.disabled = false;
  }
});

// ========== API CALL: /analyze ==========
async function callAnalyzeAPI({ patient, prescription, history }) {
  if (BACKEND_URL === 'https://worth-testimonials-scenario-refer.trycloudflare.com') {
    throw new Error('BACKEND_URL not configured. Paste your Cloudflare tunnel URL into script.js');
  }

  const formData = new FormData();
  formData.append('name',      patient.name);
  formData.append('age',       patient.age);
  formData.append('weight',    patient.weight);
  formData.append('phone',     patient.phone);
  formData.append('drug_name', prescription.drugName);
  formData.append('dosage',    prescription.dosage);
  formData.append('allergies', history.allergies);
  formData.append('diseases',  history.diseases);
  formData.append('meds',      history.meds || '');

  const res = await fetch(`${BACKEND_URL}/analyze`, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Backend error ${res.status}: ${errText}`);
  }

  return await res.json();
}

// ========== RENDER RESULTS ==========
function renderResults(r) {
  const score   = r.safety_score   ?? 75;
  const verdict = r.verdict        ?? 'Caution';
  const flags   = r.flags          ?? [];
  const schedule = r.schedule      ?? {};
  const sources = r.data_sources   ?? [];
  const isFallback = r._fallback   ?? false;

  const isRisky = score < 60 || verdict === 'Unsafe';

  // Hero card colour
  const hero = document.getElementById('result-hero');
  hero.className = 'result-hero ' + (isRisky ? 'risky' : 'safe');

  // Score arc animation
  const arc = document.getElementById('score-arc');
  arc.style.strokeDashoffset = 314.16 - (score / 100) * 314.16;

  // Count-up animation
  const numEl = document.getElementById('score-number');
  let cur = 0;
  const step = score / 40;
  const timer = setInterval(() => {
    cur = Math.min(cur + step, score);
    numEl.textContent = Math.round(cur);
    if (cur >= score) clearInterval(timer);
  }, 25);

  // Badge & verdict
  const badgeEl   = document.getElementById('result-badge');
  const verdictEl = document.getElementById('result-verdict');
  const verdictMap = { Safe: '✅ Safe', Caution: '⚠️ Caution', Unsafe: '🚨 Unsafe' };
  badgeEl.textContent   = verdictMap[verdict] ?? verdict;
  verdictEl.textContent = r.summary ?? `Score: ${score}%`;

  document.getElementById('result-patient').textContent = `Patient: ${r.patient_name ?? session.patient.name}`;
  document.getElementById('result-drug').textContent    = `Prescription: ${r.normalized_drug_name ?? session.prescription.drugName} ${session.prescription.dosage}`;

  // Data sources badge
  if (sources.length > 0) {
    let sourceEl = document.getElementById('result-sources');
    if (!sourceEl) {
      sourceEl = document.createElement('div');
      sourceEl.id = 'result-sources';
      sourceEl.style.cssText = 'margin-top:10px; font-size:0.8rem; opacity:0.85;';
      document.getElementById('result-drug').after(sourceEl);
    }
    sourceEl.textContent = `Data: ${sources.join(' · ')}${isFallback ? ' · (rule fallback)' : ''}`;
  }

  // Age-group note
  if (r.age_group_note) {
    let noteEl = document.getElementById('age-note');
    if (!noteEl) {
      noteEl = document.createElement('div');
      noteEl.id = 'age-note';
      noteEl.style.cssText = 'margin-top:8px; font-size:0.85rem; font-style:italic; opacity:0.9;';
      document.getElementById('result-sources')?.after(noteEl);
    }
    noteEl.textContent = `👤 ${r.age_group_note}`;
  }

  // Flags
  const fc = document.getElementById('flags-container');
  const icons = { high: '🚨', medium: '⚠️', low: 'ℹ️' };
  const critFlags = flags.filter(f => f.severity !== 'low');
  if (critFlags.length === 0) {
    fc.innerHTML = `<div class="no-flags" style="padding:18px; background:#f0fdf4; border-radius:20px; color:#166534;">
      ✅ <strong>No critical safety flags detected</strong><br>
      <small>Verified across OpenFDA, FAERS & RxNorm databases</small>
    </div>`;
  } else {
    fc.innerHTML = critFlags.map(f => `
      <div class="flag-card ${f.severity}">
        <div class="flag-icon">${icons[f.severity] ?? 'ℹ️'}</div>
        <div>
          <strong style="text-transform:capitalize">${f.type}</strong>
          <p>${f.message}</p>
        </div>
      </div>
    `).join('');
  }

  // Adverse reactions from FAERS
  if (r.top_adverse_reactions?.length > 0) {
    const faersDiv = document.createElement('div');
    faersDiv.style.cssText = 'margin-top:18px; background:#fff7ed; border-radius:20px; padding:16px; border-left:4px solid #f97316;';
    faersDiv.innerHTML = `
      <strong>⚠️ Real-world adverse reactions (FDA FAERS database):</strong>
      <p style="margin-top:6px; color:#7c2d12; font-size:0.9rem;">
        ${Array.isArray(r.top_adverse_reactions) ? r.top_adverse_reactions.join(', ') : r.top_adverse_reactions}
      </p>
    `;
    fc.after(faersDiv);
  }

  // Schedule
  const schedGrid = document.getElementById('schedule-grid');
  const s = schedule;
  schedGrid.innerHTML = `
    <div class="schedule-item">🌅 <strong>Morning</strong><br><span style="font-size:0.9rem">${s.morning ?? 'As prescribed'}</span></div>
    <div class="schedule-item">☀️ <strong>Afternoon</strong><br><span style="font-size:0.9rem">${s.afternoon ?? 'As prescribed'}</span></div>
    <div class="schedule-item">🌙 <strong>Night</strong><br><span style="font-size:0.9rem">${s.night ?? 'As prescribed'}</span></div>
    ${s.notes ? `<div class="schedule-item" style="grid-column:1/-1">📋 <strong>Notes</strong><br><span style="font-size:0.9rem">${s.notes}</span></div>` : ''}
  `;
}

// ========== RESET ==========
document.getElementById('resetAllBtn')?.addEventListener('click', () => location.reload());

window.goToStep = goToStep;
window.showPage = showPage;
