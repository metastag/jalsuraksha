const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { evaluateSingleReport, calculateSourceAggregateRisk } = require('../services/riskEngine');

const uploadsDir = path.join(__dirname, '../../uploads');

function evidenceSvg({ code, name, finding, latitude, longitude, capturedAt }) {
  const esc = (text) => String(text).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="560" viewBox="0 0 900 560">
  <rect width="900" height="560" fill="#0f172a"/>
  <rect x="28" y="28" width="844" height="504" rx="18" fill="#111c33" stroke="#1e3a5f" stroke-width="2"/>
  <text x="60" y="90" fill="#38bdf8" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700">JalSuraksha Field Evidence</text>
  <text x="60" y="132" fill="#94a3b8" font-family="Segoe UI, Arial, sans-serif" font-size="17">Community Water Contamination Reporting &amp; Risk-Mapping Portal · Group G315</text>
  <line x1="60" y1="158" x2="840" y2="158" stroke="#1e3a5f" stroke-width="2"/>
  <text x="60" y="208" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700">${esc(code)} · ${esc(name)}</text>
  <text x="60" y="254" fill="#fbbf24" font-family="Segoe UI, Arial, sans-serif" font-size="19">Finding: ${esc(finding)}</text>
  <text x="60" y="300" fill="#cbd5e1" font-family="Consolas, monospace" font-size="17">GPS: ${latitude}, ${longitude}</text>
  <text x="60" y="338" fill="#cbd5e1" font-family="Consolas, monospace" font-size="17">Captured: ${esc(capturedAt)}</text>
  <rect x="60" y="384" width="780" height="96" rx="10" fill="#0b1220" stroke="#334155"/>
  <text x="80" y="424" fill="#94a3b8" font-family="Segoe UI, Arial, sans-serif" font-size="15">This is seeded demo evidence for the Milestone-2 walkthrough.</text>
  <text x="80" y="452" fill="#94a3b8" font-family="Segoe UI, Arial, sans-serif" font-size="15">Live uploads replace this with the reporter's own geotagged photo.</text>
</svg>`;
}

function writeSampleEvidence() {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const samples = {
    'seed-evidence-kasna.svg': evidenceSvg({
      code: 'GN-WS-101',
      name: 'Kasna Village Main Mark-II Handpump',
      finding: 'Coliform PRESENT · Nitrate 58 mg/L · Turbidity 6.8 NTU',
      latitude: '28.443800',
      longitude: '77.546200',
      capturedAt: '2026-11-14 09:20 IST',
    }),
    'seed-evidence-ecotech.svg': evidenceSvg({
      code: 'GN-WS-104',
      name: 'Ecotech-III Industrial Belt Borewell Pump',
      finding: 'Arsenic 0.038 mg/L · Iron 1.45 mg/L · pH 6.1',
      latitude: '28.532500',
      longitude: '77.479200',
      capturedAt: '2026-11-13 16:05 IST',
    }),
    'seed-evidence-chipyana.svg': evidenceSvg({
      code: 'GN-WS-114',
      name: 'Chipyana Buzurg Ward-2 Handpump',
      finding: 'Cloudy water · Foul odour · 2 households with diarrhoea',
      latitude: '28.498000',
      longitude: '77.562000',
      capturedAt: '2026-11-15 08:45 IST',
    }),
    'seed-evidence-ngo-beta1.svg': evidenceSvg({
      code: 'GN-WS-108',
      name: 'Beta-I Community Park Treated Water Standpost',
      finding: 'NGO confirmatory sample · All BIS IS 10500 parameters compliant',
      latitude: '28.478500',
      longitude: '77.526000',
      capturedAt: '2026-11-12 11:10 IST',
    }),
  };

  for (const [fileName, content] of Object.entries(samples)) {
    fs.writeFileSync(path.join(uploadsDir, fileName), content, 'utf8');
  }
}

// Formal laboratory-style reports layered on top of the seeded field readings.
// The metadata lives inside test_parameters.lab_report so no schema migration is needed.
const LAB_REPORT_SEEDS = [
  {
    source_code: 'GN-WS-101',
    report_no: 'UPJN/NDL/WQ/2026/1147',
    created_at: '2026-11-20T10:15:00+05:30',
    reporter_name: 'UP Jal Nigam Regional Water Testing Laboratory',
    notes:
      'Confirmatory laboratory analysis of a handpump sample collected from Kasna Village. Bacteriological contamination and nitrate exceedance were confirmed. The sample is non-compliant with IS 10500:2012 and immediate public-health action is recommended.',
    parameters: {
      ph: 7.9,
      tds: 1480,
      turbidity: 6.8,
      nitrate: 58,
      fluoride: 1.2,
      arsenic: 0.004,
      iron: 0.45,
      coliform: true,
      hardness: 420,
      chloride: 680,
      sulphate: 310,
      lab_report: {
        report_no: 'UPJN/NDL/WQ/2026/1147',
        sample_id: 'GN-WS-101/2026-11-18/01',
        report_date: '2026-11-20T10:15:00+05:30',
        collected_at: '2026-11-18T09:20:00+05:30',
        received_at: '2026-11-18T13:45:00+05:30',
        accreditation: 'NABL accredited laboratory (Reg. No. TC-7842) — demonstration record',
        sample_type: 'Grab sample — India Mark-II handpump',
        sample_condition: 'Sealed in sterile 500 mL container; transported at 4 °C',
        sampled_by: 'PHED Field Sampling Unit, Kasna',
        tested_by: 'Dr. Neelam Yadav, Senior Analyst',
        reviewed_by: 'Dr. A. K. Srivastava, Quality Manager',
        authorized_by: 'Dr. R. P. Singh, Laboratory In-charge',
        compliance: 'NON-COMPLIANT / UNSAFE',
        conclusion:
          'The sample failed the bacteriological requirement of IS 10500:2012. Total coliform was detected and nitrate, turbidity, TDS and fluoride exceeded their respective acceptable limits. The source is unsuitable for drinking without treatment and should be taken out of service immediately.',
        recommendation:
          'Issue a public-health advisory for Kasna Village, stop direct consumption, super-chlorinate the handpump and surrounding distribution line, remove the nearby drain contamination pathway, and submit a confirmatory sample after treatment. Provide alternate safe drinking water to affected households until clearance is issued.',
      },
    },
  },
  {
    source_code: 'GN-WS-104',
    report_no: 'UPJN/NDL/WQ/2026/1162',
    created_at: '2026-11-22T15:40:00+05:30',
    reporter_name: 'UP Jal Nigam Regional Water Testing Laboratory',
    notes:
      'Laboratory verification of the Ecotech-III industrial-belt borewell. Elevated arsenic, iron, nitrate, TDS and hardness were confirmed with an acidic pH. The source is non-compliant with IS 10500:2012 and requires source-specific treatment.',
    parameters: {
      ph: 6.1,
      tds: 2650,
      turbidity: 5.9,
      nitrate: 72,
      fluoride: 1.4,
      arsenic: 0.038,
      iron: 1.45,
      coliform: false,
      hardness: 610,
      chloride: 520,
      sulphate: 420,
      lab_report: {
        report_no: 'UPJN/NDL/WQ/2026/1162',
        sample_id: 'GN-WS-104/2026-11-20/01',
        report_date: '2026-11-22T15:40:00+05:30',
        collected_at: '2026-11-20T11:05:00+05:30',
        received_at: '2026-11-20T16:20:00+05:30',
        accreditation: 'NABL accredited laboratory (Reg. No. TC-7842) — demonstration record',
        sample_type: 'Grab sample — deep borewell handpump',
        sample_condition: 'Sealed in acid-preserved and sterile containers; transported at 4 °C',
        sampled_by: 'PHED Field Sampling Unit, Ecotech-III',
        tested_by: 'Shri Manoj Kaushik, Analytical Chemist',
        reviewed_by: 'Dr. A. K. Srivastava, Quality Manager',
        authorized_by: 'Dr. R. P. Singh, Laboratory In-charge',
        compliance: 'NON-COMPLIANT / UNSAFE',
        conclusion:
          'Arsenic exceeded the acceptable limit of 0.01 mg/L and approached the permissible limit of 0.05 mg/L. Iron, nitrate, TDS, turbidity, hardness, chloride, sulphate and pH also failed or exceeded acceptable limits. The source is not fit for drinking and presents a chronic exposure risk.',
        recommendation:
          'Immediately restrict drinking-water use at this source. Investigate industrial effluent and leachate ingress into the borewell, install arsenic- and iron-removal treatment, flush and disinfection the borewell, and conduct monthly confirmation testing. Advise workers and nearby households to use an alternate regulated supply.',
      },
    },
  },
  {
    source_code: 'GN-WS-108',
    report_no: 'UPJN/NDL/WQ/2026/1184',
    created_at: '2026-11-25T12:05:00+05:30',
    reporter_name: 'UP Jal Nigam Regional Water Testing Laboratory',
    notes:
      'Routine compliance sample from the Beta-I community park treated-water standpost. All tested physical, chemical and bacteriological parameters complied with the acceptable limits of IS 10500:2012.',
    parameters: {
      ph: 7.2,
      tds: 285,
      turbidity: 0.4,
      nitrate: 11,
      fluoride: 0.4,
      arsenic: 0.001,
      iron: 0.05,
      coliform: false,
      hardness: 180,
      chloride: 210,
      sulphate: 160,
      lab_report: {
        report_no: 'UPJN/NDL/WQ/2026/1184',
        sample_id: 'GN-WS-108/2026-11-24/01',
        report_date: '2026-11-25T12:05:00+05:30',
        collected_at: '2026-11-24T10:10:00+05:30',
        received_at: '2026-11-24T14:00:00+05:30',
        accreditation: 'NABL accredited laboratory (Reg. No. TC-7842) — demonstration record',
        sample_type: 'Grab sample — treated-water standpost',
        sample_condition: 'Sealed in sterile 500 mL container; transported at 4 °C',
        sampled_by: 'PHED Field Sampling Unit, Beta-I',
        tested_by: 'Dr. Neelam Yadav, Senior Analyst',
        reviewed_by: 'Dr. A. K. Srivastava, Quality Manager',
        authorized_by: 'Dr. R. P. Singh, Laboratory In-charge',
        compliance: 'COMPLIANT — ALL PARAMETERS WITHIN ACCEPTABLE LIMITS',
        conclusion:
          'The sample complied with the acceptable limits of IS 10500:2012 for all tested physical, chemical and bacteriological parameters. No coliform bacteria were detected. The treated-water standpost is suitable for drinking-water supply at the time of sampling.',
        recommendation:
          'Continue routine monthly monitoring, maintain the RO/UV filtration and chlorination schedule, record filter replacement dates, and retain the next compliance sample for trend comparison.',
      },
    },
  },
];

async function seedDemoLabReportsIfMissing() {
  const authorityRes = await db.query(
    "SELECT id, phone FROM users WHERE role = 'authority' ORDER BY id LIMIT 1"
  );
  if (authorityRes.rowCount === 0) {
    console.warn('[Seed] No authority user found; laboratory demo reports were not inserted.');
    return 0;
  }

  const authority = authorityRes.rows[0];
  const touchedSourceIds = new Set();
  let insertedCount = 0;

  for (const lab of LAB_REPORT_SEEDS) {
    const sourceRes = await db.query('SELECT id FROM water_sources WHERE code = $1', [
      lab.source_code,
    ]);
    if (sourceRes.rowCount === 0) {
      console.warn(`[Seed] Source ${lab.source_code} not found; skipping laboratory report.`);
      continue;
    }

    const sourceId = sourceRes.rows[0].id;
    const existingRes = await db.query(
      `SELECT id
       FROM reports
       WHERE source_id = $1
         AND test_parameters->'lab_report'->>'report_no' = $2
       LIMIT 1`,
      [sourceId, lab.report_no]
    );
    if (existingRes.rowCount > 0) continue;

    const evalSingle = evaluateSingleReport({
      report_type: 'test_reading',
      test_parameters: lab.parameters,
      symptom_data: {},
      visual_issues: [],
    });

    await db.query(
      `INSERT INTO reports (
         source_id, user_id, reporter_name, reporter_phone, reporter_role,
         report_type, test_parameters, symptom_data, visual_issues,
         notes, photo_url, photo_latitude, photo_longitude, photo_geotag_source,
         calculated_report_risk, verification_status, verified_by, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        sourceId,
        authority.id,
        lab.reporter_name,
        authority.phone,
        'authority',
        'test_reading',
        JSON.stringify(lab.parameters),
        JSON.stringify({}),
        JSON.stringify([]),
        lab.notes,
        null,
        null,
        null,
        null,
        evalSingle.score,
        'verified',
        authority.id,
        lab.created_at,
      ]
    );

    insertedCount += 1;
    touchedSourceIds.add(sourceId);
  }

  for (const sourceId of touchedSourceIds) {
    const allReportsRes = await db.query(
      'SELECT * FROM reports WHERE source_id = $1 ORDER BY created_at DESC',
      [sourceId]
    );
    const sourceRes = await db.query('SELECT status FROM water_sources WHERE id = $1', [sourceId]);
    if (sourceRes.rowCount === 0) continue;

    const aggregate = calculateSourceAggregateRisk(
      allReportsRes.rows,
      sourceRes.rows[0].status
    );
    const latestTest = allReportsRes.rows.find((row) => row.report_type === 'test_reading');

    await db.query(
      `UPDATE water_sources
       SET risk_score = $1,
           risk_level = $2,
           confidence_level = $3,
           latest_parameters = $4,
           last_tested_at = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6`,
      [
        aggregate.risk_score,
        aggregate.risk_level,
        aggregate.confidence_level,
        JSON.stringify(aggregate.latest_parameters || {}),
        latestTest ? latestTest.created_at : null,
        sourceId,
      ]
    );
  }

  if (insertedCount > 0) {
    console.log(
      `[Seed] Added ${insertedCount} laboratory-style demo report(s) for the PHED officer dashboard.`
    );
  }

  return insertedCount;
}

async function seedDatabase() {
  console.log('[Seed] Verifying local PostgreSQL 18 database...');
  await db.ensureDatabaseExists();

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await db.query(schemaSql);

  // Create reusable demo evidence files so officers have files to download
  // immediately after the first seed (live uploads are added on top of these).
  writeSampleEvidence();

  // Clear existing rows for clean reproducible seeding
  await db.query('TRUNCATE TABLE alerts, reports, water_sources, phone_otps, users, user_warnings RESTART IDENTITY CASCADE');

  const passwordHash = await bcrypt.hash('password123', 10);

  // 1. Seed Users across all roles (FR1) — phone-first login (+91 OTP)
  const usersData = [
    {
      name: 'Ramesh Kumar (Citizen)',
      email: 'citizen@jalsuraksha.in',
      phone: '+919810452101',
      role: 'citizen',
      jurisdiction: 'Gautam Buddha Nagar (Greater Noida)',
    },
    {
      name: 'Abhibhav Sharma (Field Tester)',
      email: 'tester@jalsuraksha.in',
      phone: '+919818230416',
      role: 'tester',
      jurisdiction: 'Gautam Buddha Nagar (Greater Noida)',
    },
    {
      name: 'Jal Biradari NGO (Field Partner)',
      email: 'ngo@jalsuraksha.in',
      phone: '+919811000316',
      role: 'ngo',
      jurisdiction: 'Gautam Buddha Nagar (Greater Noida)',
    },
    {
      name: 'Er. Shivam Upmanyu (PHED Nodal Officer)',
      email: 'authority@jalsuraksha.in',
      phone: '+919910403000',
      role: 'authority',
      jurisdiction: 'Gautam Buddha Nagar (Greater Noida)',
    },
    {
      name: 'G315 Platform Admin',
      email: 'admin@jalsuraksha.in',
      phone: '+919811000315',
      role: 'admin',
      jurisdiction: 'All Jurisdictions (Uttar Pradesh / NCR)',
    },
  ];

  const insertedUsers = {};
  for (const u of usersData) {
    const res = await db.query(
      `INSERT INTO users (name, email, password_hash, phone, role, jurisdiction)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [u.name, u.email, passwordHash, u.phone, u.role, u.jurisdiction]
    );
    insertedUsers[u.role] = res.rows[0];
  }
  console.log('[Seed] Seeded 5 role-based accounts (phone OTP login: see +91 numbers in README)');

  // 2. Seed 12 Water Sources around Greater Noida / Gautam Buddha Nagar
  const sourcesSeed = [
    {
      code: 'GN-WS-101',
      name: 'Kasna Village Main Mark-II Handpump',
      source_type: 'handpump',
      description: 'Public India Mark-II handpump near Kasna primary school and market lane, heavily used by 85+ households.',
      locality: 'Kasna Village, Greater Noida',
      latitude: 28.4438,
      longitude: 77.5462,
      status: 'verified',
      authority_notes: 'Field sample confirmed coliform contamination due to nearby open drain seepage. Warning board installed; chlorination team scheduled.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.9, tds: 1480, turbidity: 6.8, coliform: true, fluoride: 1.2, arsenic: 0.004, nitrate: 58, iron: 0.45 },
          symptom_data: {},
          visual_issues: ['turbid_muddy', 'sewage_smell'],
          notes: 'H2S strip test turned black within 18 hours indicating faecal coliform presence. Nitrate also exceeds BIS 45 mg/L limit.',
          verification_status: 'verified',
          photo_url: '/uploads/seed-evidence-kasna.svg',
          photo_latitude: 28.4438,
          photo_longitude: 77.5462,
          photo_geotag_source: 'exif',
        },
        {
          user_role: 'citizen',
          reporter_name: 'Sunita Devi',
          report_type: 'symptom_report',
          test_parameters: {},
          symptom_data: { symptoms: ['diarrhea', 'vomiting', 'stomach_cramps'], affected_count: 11, severity: 'severe' },
          visual_issues: ['sewage_smell', 'yellow_brown_color'],
          notes: 'Over 10 children and elderly residents in Kasna lane 3 suffered acute gastroenteritis over the last 4 days after drinking from this pump.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-102',
      name: 'Techzone-II Labour Settlement Handpump (Near Bennett Univ)',
      source_type: 'handpump',
      description: 'Shallow bore handpump outside construction workers settlement near Dabra-Techzone-II road.',
      locality: 'Techzone-II / Dabra, Greater Noida',
      latitude: 28.4508,
      longitude: 77.5844,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 8.6, tds: 2340, turbidity: 4.2, coliform: false, fluoride: 1.85, arsenic: 0.008, nitrate: 49, iron: 0.62 },
          symptom_data: {},
          visual_issues: ['metallic_chemical_taste'],
          notes: 'Community outreach field kit test: High TDS (2340 mg/L > 2000 BIS permissible) and elevated Fluoride (1.85 mg/L > 1.5 BIS limit).',
          verification_status: 'pending',
        },
        {
          user_role: 'citizen',
          reporter_name: 'Mukesh Paswan',
          report_type: 'symptom_report',
          test_parameters: {},
          symptom_data: { symptoms: ['fluorosis', 'stomach_cramps'], affected_count: 6, severity: 'moderate' },
          visual_issues: ['metallic_chemical_taste'],
          notes: 'Water tastes salty and metallic; white crust forms on utensils and several families complain of joint stiffness and stomach pain.',
          verification_status: 'pending',
        },
      ],
    },
    {
      code: 'GN-WS-103',
      name: 'Dankaur Ward-4 Open Masonry Well',
      source_type: 'well',
      description: 'Historical open community well near Dankaur bus stand used for domestic water when supply is erratic.',
      locality: 'Dankaur Town, Gautam Buddha Nagar',
      latitude: 28.3512,
      longitude: 77.5541,
      status: 'under_treatment',
      authority_notes: 'PHED team dispatched on 15 Nov. Super-chlorination and parapet wall repair currently in progress.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.4, tds: 920, turbidity: 8.5, coliform: true, fluoride: 0.8, arsenic: 0.002, nitrate: 64, iron: 0.35 },
          symptom_data: {},
          visual_issues: ['turbid_muddy', 'foul_odor'],
          notes: 'High turbidity (8.5 NTU) and positive coliform test after recent unseasonal runoff.',
          verification_status: 'verified',
        },
        {
          user_role: 'citizen',
          reporter_name: 'Harish Bhati',
          report_type: 'symptom_report',
          test_parameters: {},
          symptom_data: { symptoms: ['typhoid', 'jaundice', 'diarrhea'], affected_count: 8, severity: 'severe' },
          visual_issues: ['foul_odor'],
          notes: 'Multiple fever and jaundice cases diagnosed at local clinic among households drawing water from Ward-4 well.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-104',
      name: 'Ecotech-III Industrial Belt Borewell Pump',
      source_type: 'handpump',
      description: 'Roadside deep borewell handpump serving factory workers and roadside stalls in Ecotech-III.',
      locality: 'Ecotech-III, Greater Noida',
      latitude: 28.5325,
      longitude: 77.4792,
      status: 'verified',
      authority_notes: 'Industrial effluent leaching suspected. Urgent sample sent to UP Jal Nigam Regional Lab.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 6.1, tds: 2650, turbidity: 5.9, coliform: false, fluoride: 1.4, arsenic: 0.038, nitrate: 72, iron: 1.45 },
          symptom_data: {},
          visual_issues: ['yellow_brown_color', 'metallic_chemical_taste'],
          notes: 'Arsenic measured at 0.038 mg/L ( nearly 4x BIS acceptable limit of 0.01 mg/L) and Iron at 1.45 mg/L with acidic pH 6.1.',
          verification_status: 'verified',
          photo_url: '/uploads/seed-evidence-ecotech.svg',
          photo_latitude: 28.5325,
          photo_longitude: 77.4792,
          photo_geotag_source: 'client',
        },
      ],
    },
    {
      code: 'GN-WS-105',
      name: 'Knowledge Park-III Public Standpost Tank',
      source_type: 'tank',
      description: 'Municipal overhead PVC drinking water kiosk near KP-III hostel enclave.',
      locality: 'Knowledge Park-III, Greater Noida',
      latitude: 28.4731,
      longitude: 77.4915,
      status: 'resolved',
      authority_notes: 'Tank cleaned, UV + chlorination dosing unit serviced, and post-treatment test confirmed BIS IS 10500 compliance.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.3, tds: 340, turbidity: 0.6, coliform: false, fluoride: 0.5, arsenic: 0.001, nitrate: 14, iron: 0.08 },
          symptom_data: {},
          visual_issues: [],
          notes: 'Post-cleaning verification test: all parameters well within BIS IS 10500 acceptable limits.',
          verification_status: 'resolved',
        },
      ],
    },
    {
      code: 'GN-WS-106',
      name: 'Pari Chowk Transit Camp Community Tank',
      source_type: 'tank',
      description: ' Stationary 5000L community water storage tank near Pari Chowk metro bus feeder point.',
      locality: 'Pari Chowk, Greater Noida',
      latitude: 28.4651,
      longitude: 77.5134,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.8, tds: 1120, turbidity: 2.9, coliform: false, fluoride: 1.15, arsenic: 0.003, nitrate: 36, iron: 0.42 },
          symptom_data: {},
          visual_issues: ['turbid_muddy'],
          notes: 'Moderate TDS (1120 mg/L) and Turbidity (2.9 NTU). Needs sediment flushing and filter replacement.',
          verification_status: 'pending',
        },
      ],
    },
    {
      code: 'GN-WS-107',
      name: 'Surajpur Basti Handpump #2',
      source_type: 'handpump',
      description: 'Community handpump located near Surajpur market road.',
      locality: 'Surajpur, Greater Noida',
      latitude: 28.5114,
      longitude: 77.5018,
      status: 'under_treatment',
      authority_notes: 'Pipe joint leakage near storm drain identified. Repair crew assigned.',
      reports: [
        {
          user_role: 'citizen',
          reporter_name: 'Ramesh Kumar (Citizen)',
          report_type: 'symptom_report',
          test_parameters: {},
          symptom_data: { symptoms: ['diarrhea', 'stomach_cramps'], affected_count: 5, severity: 'moderate' },
          visual_issues: ['pipe_leakage_drain', 'foul_odor'],
          notes: 'Drain water overflowing near the base platform of the handpump; 5 people in nearby houses reported stomach infection.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-108',
      name: 'Beta-I Community Park Treated Water Standpost',
      source_type: 'tank',
      description: 'GNIDA treated water supply standpost with RO/UV filtration unit.',
      locality: 'Sector Beta-I, Greater Noida',
      latitude: 28.4785,
      longitude: 77.5260,
      status: 'verified',
      authority_notes: 'Routine monthly inspection passed.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.2, tds: 285, turbidity: 0.4, coliform: false, fluoride: 0.4, arsenic: 0.0, nitrate: 11, iron: 0.05 },
          symptom_data: {},
          visual_issues: [],
          notes: 'Safe drinking water meeting all BIS IS 10500 acceptable thresholds.',
          verification_status: 'verified',
        },
        {
          user_role: 'ngo',
          reporter_name: 'Jal Biradari NGO (Field Partner)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.1, tds: 290, turbidity: 0.5, coliform: false, fluoride: 0.45, arsenic: 0.001, nitrate: 12, iron: 0.06 },
          symptom_data: {},
          visual_issues: [],
          notes: 'NGO independent confirmatory sample from the Beta-I standpost. All parameters within BIS IS 10500 acceptable limits; no community symptoms reported.',
          verification_status: 'verified',
          photo_url: '/uploads/seed-evidence-ngo-beta1.svg',
          photo_latitude: 28.4785,
          photo_longitude: 77.5260,
          photo_geotag_source: 'exif',
        },
      ],
    },
    {
      code: 'GN-WS-109',
      name: 'Dadri Railway Road Ward-7 Handpump',
      source_type: 'handpump',
      description: 'High-traffic public handpump near Dadri railway station approach road.',
      locality: 'Dadri, Gautam Buddha Nagar',
      latitude: 28.5504,
      longitude: 77.5562,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 8.2, tds: 1690, turbidity: 3.8, coliform: false, fluoride: 1.38, arsenic: 0.006, nitrate: 44, iron: 0.58 },
          symptom_data: {},
          visual_issues: ['yellow_brown_color', 'metallic_chemical_taste'],
          notes: 'Elevated iron (0.58 mg/L) causing reddish-yellow staining and high TDS (1690 mg/L).',
          verification_status: 'pending',
        },
      ],
    },
    {
      code: 'GN-WS-110',
      name: 'Bilaspur Mandi Community Open Well',
      source_type: 'well',
      description: 'Rural masonry well adjacent to Bilaspur agricultural mandi.',
      locality: 'Bilaspur, Gautam Buddha Nagar',
      latitude: 28.3895,
      longitude: 77.6112,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.7, tds: 1310, turbidity: 3.1, coliform: false, fluoride: 1.1, arsenic: 0.005, nitrate: 68, iron: 0.28 },
          symptom_data: {},
          visual_issues: ['turbid_muddy'],
          notes: 'Fertilizer runoff suspected: Nitrate is 68 mg/L (exceeds BIS 45 mg/L limit).',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-111',
      name: 'Alpha-II Market Public Drinking Water Kiosk',
      source_type: 'tank',
      description: 'Stainless steel community water ATM and tap station in Alpha-II commercial market.',
      locality: 'Sector Alpha-II, Greater Noida',
      latitude: 28.4862,
      longitude: 77.5195,
      status: 'verified',
      authority_notes: 'Verified safe by PHED testing squad.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.1, tds: 240, turbidity: 0.3, coliform: false, fluoride: 0.35, arsenic: 0.0, nitrate: 9, iron: 0.04 },
          symptom_data: {},
          visual_issues: [],
          notes: 'All parameters within BIS IS 10500 acceptable limits.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-112',
      name: 'Rabupura Rural Cluster Handpump #9',
      source_type: 'handpump',
      description: 'Deep mark-II handpump serving Rabupura village eastern hamlet.',
      locality: 'Rabupura, Gautam Buddha Nagar',
      latitude: 28.2564,
      longitude: 77.5988,
      status: 'verified',
      authority_notes: 'Fluoride mitigation defluoridation attachment recommended.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 8.4, tds: 1890, turbidity: 2.1, coliform: false, fluoride: 1.92, arsenic: 0.007, nitrate: 41, iron: 0.32 },
          symptom_data: { symptoms: ['fluorosis'], affected_count: 9, severity: 'moderate' },
          visual_issues: ['metallic_chemical_taste'],
          notes: 'High groundwater fluoride (1.92 mg/L > 1.5 mg/L BIS maximum permissible) with visible dental mottling in village children.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-113',
      name: 'Sector Pi-1 Community Handpump',
      source_type: 'handpump',
      description: 'Community handpump near Sector Pi-1 residential cluster; routine monitoring sample.',
      locality: 'Sector Pi-1, Greater Noida',
      latitude: 28.4620,
      longitude: 77.5050,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.4, tds: 680, turbidity: 1.8, coliform: false, fluoride: 0.95, arsenic: 0.003, nitrate: 42, iron: 0.35 },
          symptom_data: {},
          visual_issues: ['turbid_muddy'],
          notes: 'Moderate TDS (680 mg/L) and turbidity (1.8 NTU) above acceptable BIS limits; sediment flushing recommended.',
          verification_status: 'pending',
        },
      ],
    },
    {
      code: 'GN-WS-114',
      name: 'Chipyana Buzurg Ward-2 Handpump',
      source_type: 'handpump',
      description: 'Rural handpump serving Chipyana Buzurg village households.',
      locality: 'Chipyana Buzurg, Greater Noida',
      latitude: 28.4980,
      longitude: 77.5620,
      status: 'reported',
      authority_notes: null,
      reports: [
        {
          user_role: 'citizen',
          reporter_name: 'Sunita Devi',
          report_type: 'symptom_report',
          test_parameters: {},
          symptom_data: { symptoms: ['diarrhea'], affected_count: 2, severity: 'moderate' },
          visual_issues: ['foul_odor', 'turbid_muddy'],
          notes: 'Mild stomach upset reported by two families; water appears cloudy with unpleasant odor.',
          verification_status: 'pending',
          photo_url: '/uploads/seed-evidence-chipyana.svg',
          photo_latitude: 28.4980,
          photo_longitude: 77.5620,
          photo_geotag_source: 'source_fallback',
        },
      ],
    },
    {
      code: 'GN-WS-115',
      name: 'Sector Chi-V Treated Water ATM',
      source_type: 'tank',
      description: 'GNIDA treated-water ATM with RO/UV filtration; routine monthly compliance sample.',
      locality: 'Sector Chi-V, Greater Noida',
      latitude: 28.4700,
      longitude: 77.5300,
      status: 'verified',
      authority_notes: 'Routine monthly inspection passed; all parameters within BIS IS 10500 acceptable limits.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.2, tds: 260, turbidity: 0.4, coliform: false, fluoride: 0.4, arsenic: 0.001, nitrate: 12, iron: 0.05 },
          symptom_data: {},
          visual_issues: [],
          notes: 'Safe drinking water meeting all BIS IS 10500 acceptable thresholds.',
          verification_status: 'verified',
        },
      ],
    },
    {
      code: 'GN-WS-116',
      name: 'Greater Noida West Community RO Plant',
      source_type: 'tank',
      description: 'Community RO plant serving Greater Noida West residential sectors.',
      locality: 'Greater Noida West, Gautam Buddha Nagar',
      latitude: 28.5600,
      longitude: 77.4200,
      status: 'verified',
      authority_notes: 'Verified safe by PHED testing squad.',
      reports: [
        {
          user_role: 'tester',
          reporter_name: 'Abhibhav Sharma (Field Tester)',
          report_type: 'test_reading',
          test_parameters: { ph: 7.0, tds: 180, turbidity: 0.3, coliform: false, fluoride: 0.3, arsenic: 0.0, nitrate: 8, iron: 0.03 },
          symptom_data: {},
          visual_issues: [],
          notes: 'All parameters well within BIS IS 10500 acceptable limits.',
          verification_status: 'verified',
        },
      ],
    },
  ];

  let totalReportsCount = 0;
  let totalAlertsCount = 0;

  for (const s of sourcesSeed) {
    const insertSourceRes = await db.query(
      `INSERT INTO water_sources (
         code, name, source_type, description, locality, jurisdiction,
         latitude, longitude, status, authority_notes, last_tested_at
       )
       VALUES ($1, $2, $3, $4, $5, 'Gautam Buddha Nagar (Greater Noida)', $6, $7, $8, $9, CURRENT_TIMESTAMP - INTERVAL '2 days')
       RETURNING *`,
      [s.code, s.name, s.source_type, s.description, s.locality, s.latitude, s.longitude, s.status, s.authority_notes]
    );

    const sourceRow = insertSourceRes.rows[0];
    const insertedReportsForSource = [];

    for (const r of s.reports) {
      const evalSingle = evaluateSingleReport(r);
      const userObj = insertedUsers[r.user_role] || insertedUsers.citizen;

      const repRes = await db.query(
        `INSERT INTO reports (
           source_id, user_id, reporter_name, reporter_phone, reporter_role,
           report_type, test_parameters, symptom_data, visual_issues,
           notes, photo_url, photo_latitude, photo_longitude, photo_geotag_source,
           calculated_report_risk, verification_status, verified_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [
          sourceRow.id,
          userObj.id,
          r.reporter_name,
          userObj.phone,
          r.user_role,
          r.report_type,
          JSON.stringify(r.test_parameters || {}),
          JSON.stringify(r.symptom_data || {}),
          JSON.stringify(r.visual_issues || []),
          r.notes,
          r.photo_url || null,
          r.photo_latitude || null,
          r.photo_longitude || null,
          r.photo_geotag_source || null,
          evalSingle.score,
          r.verification_status,
          r.verification_status === 'verified' || r.verification_status === 'resolved'
            ? insertedUsers.authority.id
            : null,
        ]
      );
      insertedReportsForSource.push(repRes.rows[0]);
      totalReportsCount++;
    }

    // Calculate aggregate risk score for this source
    const agg = calculateSourceAggregateRisk(insertedReportsForSource, s.status);

    await db.query(
      `UPDATE water_sources
       SET risk_score = $1,
           risk_level = $2,
           confidence_level = $3,
           latest_parameters = $4
       WHERE id = $5`,
      [agg.risk_score, agg.risk_level, agg.confidence_level, JSON.stringify(agg.latest_parameters || {}), sourceRow.id]
    );

    // Create automated alerts for medium & high risk sources
    if (agg.risk_level === 'high' || agg.risk_level === 'medium') {
      const severity = agg.risk_level === 'high' ? 'critical' : 'warning';
      const alertStatus = s.status === 'under_treatment' ? 'acknowledged' : 'unread';
      const violationText = agg.violations.slice(0, 3).join('; ');
      const title =
        severity === 'critical'
          ? `CRITICAL CONTAMINATION ALERT: ${s.name}`
          : `Elevated Risk Warning: ${s.name}`;
      const message = `Source [${s.code}] in ${s.locality} scored ${agg.risk_score}/100 (${agg.risk_level.toUpperCase()} risk, ${agg.confidence_level} confidence). Findings: ${violationText || 'Multiple contamination indicators'}.`;

      await db.query(
        `INSERT INTO alerts (source_id, report_id, severity, title, message, assigned_jurisdiction, status)
         VALUES ($1, $2, $3, $4, $5, 'Gautam Buddha Nagar (Greater Noida)', $6)`,
        [sourceRow.id, insertedReportsForSource[0].id, severity, title, message, alertStatus]
      );
      totalAlertsCount++;
    }
  }

  const labReportsAdded = await seedDemoLabReportsIfMissing();

  console.log(
    `[Seed] Successfully populated ${sourcesSeed.length} Greater Noida water sources, ${totalReportsCount} reports, and ${totalAlertsCount} automated PHED alerts.`
  );
  if (labReportsAdded > 0) {
    console.log(`[Seed] ${labReportsAdded} laboratory-style report(s) attached to the demo sources.`);
  }
}

async function initAndSeedIfEmpty() {
  console.log('[DB] Checking PostgreSQL schema and initial dataset...');
  try {
    await db.ensureDatabaseExists();
  } catch (err) {
    // Database may already exist inside Docker container (created via POSTGRES_DB)
  }

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await db.query(schemaSql);

  const countRes = await db.query('SELECT COUNT(*)::int AS cnt FROM water_sources');
  const existingCount = countRes.rows[0]?.cnt || 0;
  if (existingCount > 0) {
    console.log(`[DB] Database already initialized with ${existingCount} water sources. Preserving existing data.`);
    await seedDemoLabReportsIfMissing();
    return;
  }

  console.log('[DB] Empty database detected — running initial Greater Noida seed...');
  await seedDatabase();
}

if (require.main === module) {
  const onlyIfEmpty = process.argv.includes('--if-empty');
  const labReportsOnly = process.argv.includes('--lab-reports');
  const runner = labReportsOnly
    ? seedDemoLabReportsIfMissing
    : onlyIfEmpty
    ? initAndSeedIfEmpty
    : seedDatabase;
  runner()
    .then(() => {
      console.log('[Seed] Database initialization complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Fatal error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase, initAndSeedIfEmpty, seedDemoLabReportsIfMissing };
