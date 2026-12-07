import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePhoton, photonKq } from '../site/apps/tg51/calculator.mjs';

const base = {
  serial: '252944005', calibrationLab: 'University of Wisconsin ADCL', certificateVerified: true,
  certificateVoltage: 300, measurementVoltage: 300, lowVoltage: 150,
  polarityMode: 'apply', validThrough: '2028-01-05', ndwGyPerC: 5.135e7,
  beam: '6 MV', pdd10x: 66.5, fff: false, foilConfirmed: false,
  rawNc: 12.9, oppositeNc: 12.91, lowNc: 12.84, mu: 100,
  temperatureC: 22, pressure: 101.33, pressureUnit: 'kPa',
  pelec: 1, pleak: 1, prp: 1, clinicalPdd: '', sameSsd: false,
};
const date = '2026-12-07';
const close = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${actual} ≈ ${expected}`);

test('published 2022 SNC600c fit and independently calculated photon dose', () => {
  close(photonKq(66.5), 0.99404293, 1e-10);
  const result = calculatePhoton(base, date);
  close(result.ndwCgyPerNc, 5.135, 1e-12);
  close(result.ptp, 1);
  close(result.pion, 1.0046948357, 1e-9);
  close(result.measuredPpol, 1.0003875969, 1e-9);
  close(result.doseAt10Cgy, 66.1816769726, 1e-8);
  close(result.cgyPerMuAt10, 0.6618167697, 1e-10);
});

test('pressure units, PDD conversion and certificate polarity affect dose as documented', () => {
  const a = calculatePhoton({ ...base, pressure: 760, pressureUnit: 'mmHg',
    clinicalPdd: 66, sameSsd: true }, date);
  close(a.ptp, 1);
  close(a.cgyPerMuAtDmax, a.cgyPerMuAt10 / 0.66);
  const b = calculatePhoton({ ...base, polarityMode: 'certificate' }, date);
  close(b.appliedPpol, 1);
  close(a.doseAt10Gy / b.doseAt10Gy, a.measuredPpol);
});

test('certificate and beam-quality errors prevent a numerical dose result', () => {
  assert.throws(() => calculatePhoton({ ...base, serial: '' }, date), /serial number/i);
  assert.throws(() => calculatePhoton({ ...base, certificateVerified: false }, date), /confirm/i);
  assert.throws(() => calculatePhoton({ ...base, measurementVoltage: -300 }, date), /signed measurement voltage/i);
  assert.throws(() => calculatePhoton({ ...base, polarityMode: '' }, date), /polarity treatment/i);
  assert.throws(() => calculatePhoton({ ...base, fff: true }, date), /lead foil/i);
  assert.throws(() => calculatePhoton({ ...base, pdd10x: 62 }, date), /%dd\(10\)x/i);
  assert.throws(() => calculatePhoton({ ...base, lowNc: 11 }, date), /P_ion exceeds/i);
  assert.throws(() => calculatePhoton({ ...base, clinicalPdd: 66 }, date), /same SSD/i);
  assert.throws(() => calculatePhoton(base, '2028-01-06'), /expired/i);
  assert.doesNotThrow(() => calculatePhoton(base, '2028-01-05'));
  assert.match(calculatePhoton({ ...base, serial: 'DIFFERENT' }, date).warnings.join(' '), /linked to S\/N 252944005/);
});
