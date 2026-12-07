import { calculatePhoton, EXAMPLE_CERTIFICATE } from './calculator.mjs';

const form = document.querySelector('#tg51-form');
const $ = id => document.getElementById(id);
const PROFILE_KEY = 'rcg_tg51_snc600c_certificate_v1';
const PROFILE_FIELDS = ['serial', 'calibrationLab', 'ndwGyPerC', 'validThrough', 'certificateVoltage', 'polarityMode'];
const FIELD_IDS = [
  'serial', 'calibrationLab', 'ndwGyPerC', 'validThrough', 'certificateVoltage', 'polarityMode', 'beam', 'fff',
  'pdd10x', 'foilConfirmed', 'rawNc', 'oppositeNc', 'measurementVoltage', 'lowVoltage',
  'lowNc', 'mu', 'temperatureC', 'pressure', 'pressureUnit', 'pelec', 'pleak', 'prp',
  'clinicalPdd', 'sameSsd',
];
let lastResult = null;

function fields() {
  return Object.fromEntries(FIELD_IDS.map(id => [id, $(id).type === 'checkbox' ? $(id).checked : $(id).value]));
}

function clearResult() {
  lastResult = null;
  $('error').hidden = true;
  $('results').hidden = true;
  $('empty-result').hidden = false;
}

function putFields(data) {
  for (const id of FIELD_IDS) {
    if (!Object.hasOwn(data, id)) continue;
    const el = $(id);
    if (el.type === 'checkbox') el.checked = data[id] === true;
    else if (el.tagName === 'SELECT' && [...el.options].some(option => option.value === String(data[id]))) el.value = String(data[id]);
    else if (el.tagName !== 'SELECT') el.value = String(data[id]);
  }
  $('certificateVerified').checked = false;
  clearResult();
}

function row(label, value) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  const td = document.createElement('td');
  th.scope = 'row';
  th.textContent = label;
  td.textContent = value;
  tr.append(th, td);
  return tr;
}

function number(value, digits = 5) {
  return Number(value).toPrecision(digits);
}

function showResult(result) {
  lastResult = result;
  $('error').hidden = true;
  $('empty-result').hidden = true;
  $('results').hidden = false;
  $('dose-per-mu').textContent = number(result.cgyPerMuAt10, 6);
  const lines = [
    ['%dd(10)x', `${number(result.q, 5)} %`],
    ['kQ (SNC600c photon fit)', number(result.kq, 7)],
    ['N_D,w', `${number(result.ndwGyPerC, 6)} Gy/C = ${number(result.ndwCgyPerNc, 6)} cGy/nC`],
    ['P_TP', number(result.ptp, 7)],
    ['P_ion', number(result.pion, 7)],
    ['P_pol (measured)', number(result.measuredPpol, 7)],
    ['P_pol (applied)', number(result.appliedPpol, 7)],
    ['P_elec', number(result.pelec, 7)],
    ['P_leak', number(result.pleak, 7)],
    ['P_rp', number(result.prp, 7)],
    ['Corrected reading M', `${number(result.correctedNc, 7)} nC`],
    ['D_w at 10 cm', `${number(result.doseAt10Cgy, 7)} cGy / ${number(result.mu, 6)} MU`],
  ];
  if (result.cgyPerMuAtDmax !== undefined) {
    lines.push(['Same-SSD PDD(10)', `${number(result.clinicalPdd, 5)} %`]);
    lines.push(['D_w at dmax', `${number(result.cgyPerMuAtDmax, 6)} cGy/MU`]);
  }
  $('result-rows').replaceChildren(...lines.map(([label, value]) => row(label, value)));
  $('calculation-identity').textContent = `Chamber serial ${result.serial}` +
    (result.calibrationLab ? ` · ${result.calibrationLab}` : '') +
    ` · certificate valid through ${result.validThrough}` +
    (result.beam ? ` · ${result.beam}` : '');
  const warnings = $('warnings');
  warnings.replaceChildren();
  warnings.hidden = result.warnings.length === 0;
  if (result.warnings.length) {
    const title = document.createElement('strong');
    title.textContent = 'Review these points';
    const list = document.createElement('ul');
    for (const warning of result.warnings) {
      const item = document.createElement('li');
      item.textContent = warning;
      list.append(item);
    }
    warnings.append(title, list);
  }
}

function calculate(event) {
  event.preventDefault();
  clearResult();
  try {
    const raw = fields();
    const data = {
      ...raw,
      certificateVerified: $('certificateVerified').checked,
      fff: raw.fff === 'fff',
    };
    const result = calculatePhoton(data);
    showResult(result);
  } catch (error) {
    $('error').textContent = error.message;
    $('error').hidden = false;
    $('error').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function saveJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

form.addEventListener('submit', calculate);
form.addEventListener('input', clearResult);
form.addEventListener('change', clearResult);

$('load-example').addEventListener('click', () => {
  $('serial').value = EXAMPLE_CERTIFICATE.serial;
  $('calibrationLab').value = EXAMPLE_CERTIFICATE.laboratory;
  $('ndwGyPerC').value = String(EXAMPLE_CERTIFICATE.ndwGyPerC);
  $('validThrough').value = EXAMPLE_CERTIFICATE.validThrough;
  $('certificateVoltage').value = String(EXAMPLE_CERTIFICATE.certificateVoltage);
  $('measurementVoltage').value = '';
  $('polarityMode').value = '';
  $('certificateVerified').checked = false;
  $('profile-message').textContent = 'S/N, laboratory, N_D,w, expiry and +300 V loaded. Check the certificate polarity treatment, then enter the actual measurement voltage.';
  clearResult();
});

$('save-profile').addEventListener('click', () => {
  try {
    if (!$('serial').value.trim() || !$('ndwGyPerC').value || !$('validThrough').value ||
        !$('certificateVoltage').value || !$('polarityMode').value || !$('certificateVerified').checked) {
      throw new Error('Complete and confirm the chamber certificate before saving it.');
    }
    const profile = Object.fromEntries(PROFILE_FIELDS.map(id => [id, $(id).value]));
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    $('profile-message').textContent = 'Certificate values saved in this browser. Reconfirm the certificate each time you calculate.';
  } catch (error) {
    $('profile-message').textContent = error.message;
  }
});

$('clear-profile').addEventListener('click', () => {
  try { localStorage.removeItem(PROFILE_KEY); } catch { /* storage can be disabled */ }
  $('profile-message').textContent = 'Saved certificate values removed from this browser.';
});

$('clear-all').addEventListener('click', () => {
  form.reset();
  for (const id of ['ndwGyPerC', 'validThrough', 'serial', 'certificateVoltage', 'measurementVoltage']) $(id).value = '';
  try { localStorage.removeItem(PROFILE_KEY); } catch { /* storage can be disabled */ }
  $('profile-message').textContent = 'All worksheet entries and locally saved certificate values cleared.';
  clearResult();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('download-json').addEventListener('click', () => {
  if (!lastResult) return;
  const clean = (lastResult.beam || 'photon').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
  saveJson(`TG51_SNC600c_${clean}_${new Date().toISOString().slice(0, 10)}.json`, {
    worksheet: 'RCG-TG51-SNC600c-photon-v1',
    inputs: fields(), result: lastResult,
    generated: new Date().toISOString(),
    reference: 'Alissa et al., Physica Medica 94 (2022), Eq. 3 and Table 6',
  });
});
$('print-report').addEventListener('click', () => { if (lastResult) window.print(); });

$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw new Error('JSON worksheet exceeds 100 kB.');
    const object = JSON.parse(await file.text());
    if (object.worksheet !== 'RCG-TG51-SNC600c-photon-v1' || !object.inputs || typeof object.inputs !== 'object') {
      throw new Error('This is not a TG-51 SNC600c worksheet file.');
    }
    putFields(object.inputs);
    $('profile-message').textContent = 'Worksheet loaded. Check the certificate and measurements, then calculate again.';
  } catch (error) {
    $('profile-message').textContent = error.message;
  }
  event.target.value = '';
});

try {
  const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
  if (saved && typeof saved === 'object') {
    putFields(saved);
    $('profile-message').textContent = 'Saved chamber certificate loaded from this browser. Check it against the current certificate before calculating.';
  }
} catch { /* private browsing and locked-down work computers may disable storage */ }
