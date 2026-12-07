// TG-51 photon reference dose calculation for the SNC600c (Sun Nuclear model 1047).
// The photon kQ coefficients are Alissa et al., Physica Medica 94 (2022),
// Eq. (3), Table 6. N_D,w is always specific to a chamber and its certificate.

export const MODEL = 'Sun Nuclear 1047 · SNC600c';
export const EXAMPLE_CERTIFICATE = Object.freeze({
  serial: '252944005',
  laboratory: 'University of Wisconsin ADCL',
  certificateVoltage: 300,
  ndwGyPerC: 5.135e7,
  validThrough: '2028-01-05',
});

export const REFERENCES = Object.freeze({
  chamber: 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRL/rl.cfm?lid=412190&lpcd=LHN',
  kq: 'https://www.sunnuclear.com/uploads/images/Monte-Carlo-calculated-beam-quality-correction-factors-for-two-cylindrical-ionization-chambers-in-photon-beams.pdf',
  tg51: 'https://www.aapm.org/pubs/reports/detail.asp?docid=66',
  guidance: 'https://aapm.onlinelibrary.wiley.com/doi/full/10.1002/mp.15949',
  electron: 'https://www.aapm.org/pubs/reports/detail.asp?docid=284',
});

const finite = (value, name) => {
  if (value === '' || value === null || value === undefined || !Number.isFinite(Number(value))) {
    throw new Error(`${name} is required and must be a number.`);
  }
  return Number(value);
};

const between = (value, min, max, name) => {
  const n = finite(value, name);
  if (!(n > min && n < max)) throw new Error(`${name} must be between ${min} and ${max}.`);
  return n;
};

const dateOnly = (value, name) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${name} must be a complete YYYY-MM-DD date.`);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${name} is not a valid date.`);
  }
  return value;
};

/**
 * The chamber-specific photon fit, in the percent units used by the paper.
 * Do not put a fraction or clinical open-beam PDD in place of %dd(10)x.
 */
export function photonKq(pdd10x) {
  const q = between(pdd10x, 63, 86, '%dd(10)x');
  return 0.9468 + 2.607e-3 * q - 2.852e-5 * q * q;
}

/** Calculate 10 cm absorbed dose in water for a measured photon beam. */
export function calculatePhoton(input, today = new Date()) {
  if (!input || typeof input !== 'object') throw new Error('Enter measurement data.');
  if (!String(input.serial || '').trim()) throw new Error('Enter the chamber serial number from its calibration certificate.');
  if (input.certificateVerified !== true) throw new Error('Confirm the calibration certificate and chamber serial number.');

  const validThrough = dateOnly(input.validThrough, 'Certificate valid-through date');
  const todayISO = today instanceof Date && !Number.isNaN(today.valueOf())
    ? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    : dateOnly(today, 'Today');
  if (todayISO > validThrough) throw new Error(`The chamber calibration expired on ${validThrough}. Enter a current certificate.`);

  const certificateVoltage = finite(input.certificateVoltage, 'Signed certificate voltage');
  const measurementVoltage = finite(input.measurementVoltage, 'Signed measurement voltage');
  if (certificateVoltage === 0 || measurementVoltage !== certificateVoltage) {
    throw new Error('Signed measurement voltage must match the certificate voltage.');
  }
  const lowVoltage = between(input.lowVoltage, 0, Math.abs(measurementVoltage), 'Low voltage magnitude');
  const raw = between(input.rawNc, 0, 10000, 'High-voltage chamber reading (nC)');
  const opposite = between(input.oppositeNc, 0, 10000, 'Opposite-polarity reading magnitude (nC)');
  const low = between(input.lowNc, 0, raw + 1, 'Low-voltage reading (nC)');
  if (low > raw) throw new Error('Low-voltage reading cannot exceed the high-voltage reading.');
  const mu = between(input.mu, 0, 100000, 'Monitor units');
  const ndwGyPerC = between(input.ndwGyPerC, 0, 1e11, 'Chamber N_D,w (Gy/C)');

  const temperatureC = between(input.temperatureC, -20, 60, 'Water/chamber temperature (°C)');
  const ambientPressure = between(input.pressure, 0, 2000, 'Ambient absolute pressure');
  const pressureKpa = input.pressureUnit === 'mmHg'
    ? ambientPressure * 101.33 / 760
    : input.pressureUnit === 'mbar'
      ? ambientPressure / 10
      : input.pressureUnit === 'kPa'
        ? ambientPressure
        : NaN;
  if (!(pressureKpa > 50 && pressureKpa < 120)) {
    throw new Error('Check the pressure value and unit; enter absolute ambient pressure.');
  }

  const voltageRatio = Math.abs(measurementVoltage) / lowVoltage;
  const readingRatio = raw / low;
  if (!(readingRatio >= 1 && readingRatio < voltageRatio)) {
    throw new Error('Two-voltage readings are inconsistent with a pulsed beam; check readings and voltages.');
  }
  // TG-51 two-voltage method for pulsed beams, using readings at the same polarity.
  const pion = (voltageRatio - 1) / (voltageRatio - readingRatio);
  if (pion > 1.05) throw new Error('Computed P_ion exceeds 1.05; verify the chamber and two-voltage method.');

  const measuredPpol = (raw + opposite) / (2 * raw);
  if (input.polarityMode !== 'apply' && input.polarityMode !== 'certificate') {
    throw new Error('Choose the polarity treatment stated on the chamber certificate.');
  }
  const appliedPpol = input.polarityMode === 'apply' ? measuredPpol : 1;
  const ptp = (273.2 + temperatureC) / (273.2 + 22) * (101.33 / pressureKpa);
  const pelec = between(input.pelec, 0.9, 1.1, 'P_elec');
  const pleak = between(input.pleak, 0.9, 1.1, 'P_leak');
  const prp = between(input.prp, 0.9, 1.1, 'P_rp');
  const q = between(input.pdd10x, 63, 86, '%dd(10)x');
  const kq = photonKq(q);
  if (input.fff === true && input.foilConfirmed !== true) {
    throw new Error('Confirm the lead foil beam-quality method for an FFF beam before calculating. The foil must be removed for absolute dose.');
  }

  const warnings = [];
  if (q > 75 && input.foilConfirmed !== true) {
    warnings.push('Confirm the high-energy beam-quality method used to obtain %dd(10)x (preferably with lead foil).');
  }
  if (Math.abs(measuredPpol - 1) >= 0.004) {
    warnings.push('Measured P_pol falls outside the 0.996–1.004 reference-class photon specification.');
  }
  if (pion > 1.02) warnings.push('P_ion is over 1.02; verify two-voltage readings and dose-per-pulse behavior.');
  if (Math.abs(pleak - 1) >= 0.001) warnings.push('P_leak is outside the 0.999–1.001 reference-class specification.');
  if (input.fff === true && prp === 1) {
    warnings.push('FFF beam: P_rp is set to unity. Verify the radial-profile correction for this beam and chamber.');
  }
  if (input.polarityMode === 'certificate') {
    warnings.push('P_pol is reported but not multiplied into M. Verify the certificate was issued at this exact polarity without a polarity correction.');
  }
  if (Math.abs(ndwGyPerC - EXAMPLE_CERTIFICATE.ndwGyPerC) < 1 &&
      String(input.serial).trim() !== EXAMPLE_CERTIFICATE.serial) {
    warnings.push(`The user-supplied example N_D,w is linked to S/N ${EXAMPLE_CERTIFICATE.serial}. Verify the certificate if using it for another serial number.`);
  }

  // Original TG-51 formalism plus P_leak and P_rp from the photon addendum.
  const correctedNc = raw * ptp * pion * appliedPpol * pelec * pleak * prp;
  const doseAt10Gy = correctedNc * 1e-9 * ndwGyPerC * kq;
  const result = {
    model: MODEL, serial: String(input.serial).trim(),
    calibrationLab: String(input.calibrationLab || '').trim(),
    validThrough, ndwGyPerC,
    ndwCgyPerNc: ndwGyPerC * 1e-7, beam: String(input.beam || '').trim(),
    mu, q, kq, temperatureC, pressureKpa, ptp, pion,
    measuredPpol, appliedPpol, pelec, pleak, prp, correctedNc,
    doseAt10Gy, doseAt10Cgy: doseAt10Gy * 100,
    cgyPerMuAt10: doseAt10Gy * 100 / mu, warnings,
  };
  if (input.clinicalPdd !== '' && input.clinicalPdd !== undefined && input.clinicalPdd !== null) {
    const pdd = between(input.clinicalPdd, 20, 100.001, 'Clinical PDD(10) (%)');
    if (input.sameSsd !== true) throw new Error('Confirm that the clinical PDD conversion uses the same SSD and field geometry.');
    result.clinicalPdd = pdd;
    result.cgyPerMuAtDmax = result.cgyPerMuAt10 / (pdd / 100);
  }
  return result;
}
