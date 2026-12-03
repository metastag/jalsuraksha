import React from 'react';
import { X, Printer, FlaskConical, ShieldCheck, MapPin } from 'lucide-react';

const PARAMETER_ROWS = [
  {
    key: 'ph',
    label: 'pH',
    unit: '—',
    method: 'IS 3025 (Part 11)',
    acceptable: '6.5 – 8.5',
    permissible: '—',
    kind: 'range',
  },
  {
    key: 'tds',
    label: 'Total Dissolved Solids (TDS)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 16)',
    acceptable: '≤ 500',
    permissible: '≤ 2000',
  },
  {
    key: 'turbidity',
    label: 'Turbidity',
    unit: 'NTU',
    method: 'IS 3025 (Part 10)',
    acceptable: '≤ 1',
    permissible: '≤ 5',
  },
  {
    key: 'nitrate',
    label: 'Nitrate (NO₃⁻)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 34)',
    acceptable: '≤ 45',
    permissible: '≤ 45',
  },
  {
    key: 'fluoride',
    label: 'Fluoride (F⁻)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 60)',
    acceptable: '≤ 1.0',
    permissible: '≤ 1.5',
  },
  {
    key: 'arsenic',
    label: 'Arsenic (As)',
    unit: 'mg/L',
    method: 'APHA 3114 C / ICP-MS',
    acceptable: '≤ 0.01',
    permissible: '≤ 0.05',
  },
  {
    key: 'iron',
    label: 'Iron (Fe)',
    unit: 'mg/L',
    method: 'APHA 3120 B / ICP-OES',
    acceptable: '≤ 0.3',
    permissible: '≤ 1.0',
  },
  {
    key: 'hardness',
    label: 'Total Hardness (as CaCO₃)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 21)',
    acceptable: '≤ 200',
    permissible: '≤ 600',
  },
  {
    key: 'chloride',
    label: 'Chloride (Cl⁻)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 32)',
    acceptable: '≤ 250',
    permissible: '≤ 1000',
  },
  {
    key: 'sulphate',
    label: 'Sulphate (SO₄²⁻)',
    unit: 'mg/L',
    method: 'IS 3025 (Part 24)',
    acceptable: '≤ 200',
    permissible: '≤ 400',
  },
  {
    key: 'coliform',
    label: 'Total Coliform',
    unit: 'CFU/100 mL',
    method: 'IS 1622 / membrane filtration',
    acceptable: 'Absent',
    permissible: 'Absent',
    kind: 'coliform',
  },
];

function displayValue(value, unit) {
  if (value === undefined || value === null || value === '') return 'Not tested';
  if (typeof value === 'boolean') return value ? 'Present' : 'Absent';
  if (value === 'present') return 'Present';
  if (value === 'absent') return 'Absent';
  return `${value}${unit && unit !== '—' ? ` ${unit}` : ''}`;
}

function evaluateRow(row, rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { label: 'Not tested', className: 'bg-slate-100 text-slate-600 border-slate-200' };
  }

  if (row.kind === 'coliform') {
    const present =
      rawValue === true || String(rawValue).toLowerCase() === 'present' || Number(rawValue) > 0;
    return present
      ? { label: 'Fail — detected', className: 'bg-red-100 text-red-800 border-red-200' }
      : { label: 'Compliant — absent', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }

  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    return { label: 'Invalid result', className: 'bg-amber-100 text-amber-800 border-amber-200' };
  }

  if (row.kind === 'range') {
    if (value < 5.5 || value > 9.5) {
      return { label: 'Fail — outside range', className: 'bg-red-100 text-red-800 border-red-200' };
    }
    if (value < 6.5 || value > 8.5) {
      return { label: 'Above acceptable', className: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
    return { label: 'Compliant', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }

  const acceptable = Number(String(row.acceptable).replace(/[^\d.]/g, ''));
  const permissible = Number(String(row.permissible).replace(/[^\d.]/g, ''));

  if (Number.isFinite(permissible) && value > permissible) {
    return { label: 'Fail — exceeds limit', className: 'bg-red-100 text-red-800 border-red-200' };
  }
  if (Number.isFinite(acceptable) && value > acceptable) {
    return { label: 'Above acceptable', className: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  return { label: 'Compliant', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
}

function formatDate(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function LabReportModal({ report, onClose }) {
  if (!report) return null;

  let params = {};
  try {
    params =
      typeof report.test_parameters === 'string'
        ? JSON.parse(report.test_parameters || '{}')
        : report.test_parameters || {};
  } catch {
    params = {};
  }
  const meta = params.lab_report || {};
  const sourceLatitude = report.photo_latitude ?? report.latitude;
  const sourceLongitude = report.photo_longitude ?? report.longitude;

  const reportNo = meta.report_no || `JS-LAB/GN/2026/${String(report.id).padStart(4, '0')}`;
  const sampleId = meta.sample_id || `${report.source_code || 'GN-WS'}/R-${report.id}`;
  const reportDate = formatDate(meta.report_date || report.created_at);
  const collectedAt = formatDate(meta.collected_at || report.created_at, '—');
  const receivedAt = formatDate(meta.received_at, '—');

  const rows = PARAMETER_ROWS.map((row) => {
    const rawValue = params[row.key];
    return {
      ...row,
      result: displayValue(rawValue, row.unit),
      evaluation: evaluateRow(row, rawValue),
    };
  });

  const hasAnyResult = rows.some((row) => params[row.key] !== undefined && params[row.key] !== null);
  const compliance = meta.compliance || (hasAnyResult ? 'SEE CONCLUSION' : 'NOT AVAILABLE');

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="flex justify-center">
        <div className="lab-report-print bg-white text-slate-900 w-full max-w-5xl my-6 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
          <div className="no-print flex items-center justify-between gap-3 px-5 py-3 bg-slate-900 text-white">
            <div className="flex items-center gap-2 text-sm font-bold">
              <FlaskConical className="w-4 h-4 text-sky-400" />
              Laboratory Test Report
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                aria-label="Close laboratory report"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-9 space-y-6">
            <header className="border-b-2 border-slate-900 pb-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.3em] text-sky-800">
                    Government of Uttar Pradesh · Department of Namami Gange &amp; Rural Water Supply
                  </div>
                  <h1 className="mt-1 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                    UP Jal Nigam Regional Water Testing Laboratory
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Sector 39, Noida, Gautam Buddha Nagar, Uttar Pradesh 201301
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    {meta.accreditation || 'NABL accredited laboratory (demonstration record)'}
                  </p>
                </div>

                <div className="text-xs sm:text-right border border-slate-300 p-3 rounded-lg bg-slate-50 min-w-[235px]">
                  <div className="font-extrabold text-slate-950 text-sm">WATER ANALYSIS REPORT</div>
                  <div className="mt-1.5 grid grid-cols-[auto_auto] gap-x-2 gap-y-0.5">
                    <span className="text-slate-500">Report No.</span>
                    <span className="font-mono font-bold text-slate-900">{reportNo}</span>
                    <span className="text-slate-500">Sample ID</span>
                    <span className="font-mono font-bold text-slate-900">{sampleId}</span>
                    <span className="text-slate-500">Report Date</span>
                    <span className="font-semibold text-slate-900">{reportDate}</span>
                  </div>
                  <div
                    className={`mt-2 inline-block px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                      String(compliance).includes('NON')
                        ? 'bg-red-100 text-red-800'
                        : String(compliance).includes('COMPLIANT')
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {compliance}
                  </div>
                </div>
              </div>
            </header>

            <section className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <div className="font-extrabold uppercase text-slate-600 text-[10px] tracking-wider">
                  Sample &amp; Source Details
                </div>
                <div className="font-bold text-slate-950 text-sm">{report.source_name}</div>
                <div className="text-slate-600">
                  Source code: <span className="font-mono font-bold text-slate-900">{report.source_code}</span>
                </div>
                <div className="text-slate-600">
                  Locality: <span className="font-semibold text-slate-900">{report.locality}</span>
                </div>
                <div className="text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-700 mt-0.5 shrink-0" />
                  <span>
                    Sampling coordinates:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {sourceLatitude && sourceLongitude
                        ? `${Number(sourceLatitude).toFixed(5)}, ${Number(sourceLongitude).toFixed(5)}`
                        : 'Not recorded'}
                    </span>
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <div className="font-extrabold uppercase text-slate-600 text-[10px] tracking-wider">
                  Collection &amp; Receipt
                </div>
                <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
                  <span className="text-slate-500">Sample type</span>
                  <span className="font-semibold text-slate-900">
                    {meta.sample_type || 'Drinking water'}
                  </span>
                  <span className="text-slate-500">Condition</span>
                  <span className="font-semibold text-slate-900">
                    {meta.sample_condition || 'Received in laboratory-supplied container'}
                  </span>
                  <span className="text-slate-500">Collected</span>
                  <span className="font-semibold text-slate-900">{collectedAt}</span>
                  <span className="text-slate-500">Received</span>
                  <span className="font-semibold text-slate-900">{receivedAt}</span>
                  <span className="text-slate-500">Collected by</span>
                  <span className="font-semibold text-slate-900">
                    {meta.sampled_by || 'PHED field sampling team'}
                  </span>
                </div>
              </div>
            </section>

            <section>
              <div className="flex items-end justify-between gap-3 mb-2">
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-950">
                    Test Results — Chemical &amp; Bacteriological
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Reference specification: IS 10500:2012 — Drinking Water
                  </p>
                </div>
                <div className="text-[10px] font-semibold text-slate-500">
                  Sample: {sampleId}
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-lg">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white uppercase text-[10px] tracking-wide">
                      <th className="p-2.5">Parameter</th>
                      <th className="p-2.5">Method</th>
                      <th className="p-2.5">Unit</th>
                      <th className="p-2.5">Acceptable limit</th>
                      <th className="p-2.5">Permissible limit</th>
                      <th className="p-2.5">Result</th>
                      <th className="p-2.5">Assessment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((row) => (
                      <tr key={row.key} className="align-top">
                        <td className="p-2.5 font-semibold text-slate-900">{row.label}</td>
                        <td className="p-2.5 text-slate-600">{row.method}</td>
                        <td className="p-2.5 text-slate-600">{row.unit}</td>
                        <td className="p-2.5 text-slate-700">{row.acceptable}</td>
                        <td className="p-2.5 text-slate-700">{row.permissible}</td>
                        <td className="p-2.5 font-mono font-bold text-slate-950">{row.result}</td>
                        <td className="p-2.5">
                          <span
                            className={`inline-block whitespace-nowrap px-1.5 py-0.5 rounded border text-[10px] font-extrabold ${row.evaluation.className}`}
                          >
                            {row.evaluation.label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border-l-4 border-sky-700 bg-sky-50 p-4">
                <div className="font-extrabold uppercase text-sky-900 text-[10px] tracking-wider">
                  Conclusion
                </div>
                <p className="mt-1 text-slate-800 leading-relaxed">
                  {meta.conclusion ||
                    'Laboratory results have been reviewed against IS 10500:2012. Refer to the assessment column for parameter-level compliance.'}
                </p>
              </div>
              <div className="rounded-lg border-l-4 border-amber-600 bg-amber-50 p-4">
                <div className="font-extrabold uppercase text-amber-900 text-[10px] tracking-wider">
                  Recommendation
                </div>
                <p className="mt-1 text-slate-800 leading-relaxed">
                  {meta.recommendation ||
                    'Continue routine monitoring. If any parameter is marked above the acceptable limit, arrange confirmatory sampling and appropriate treatment.'}
                </p>
              </div>
            </section>

            <section className="pt-4 border-t border-slate-300">
              <div className="grid gap-4 sm:grid-cols-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-500">Tested by</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {meta.tested_by || 'Laboratory Analyst'}
                  </div>
                  <div className="text-slate-500">Analytical Chemistry Section</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-500">Reviewed by</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {meta.reviewed_by || 'Laboratory In-charge'}
                  </div>
                  <div className="text-slate-500">Quality Assurance</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-500">Authorized signatory</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {meta.authorized_by || 'Laboratory In-charge'}
                  </div>
                  <div className="text-slate-500">Regional Water Testing Laboratory</div>
                </div>
              </div>
              <div className="mt-5 text-[10px] text-slate-500 leading-relaxed border-t border-dashed border-slate-300 pt-3">
                This report relates only to the sample received and tested by the laboratory. Results are
                based on the sample as received; sampling and transport were performed by the designated
                field team. Demonstration record for the G315 capstone project — not a statutory certificate.
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
