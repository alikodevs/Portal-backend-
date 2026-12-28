import { getTenantDb } from '../src/config/tenantDb.js';
import { rawDefaultModels } from '../src/models/index.js';

const databases = [
  'serawitlaw_db',
  'lawfirm_garcialaw',
  'lawfirm_mengistu',
  'lawfirm_rostova',
];

const DEFAULT_PRACTICE_PACKS = [
  {
    key: 'immigration',
    name: 'Immigration',
    icon: 'Globe',
    enabled: true,
    matterTypes: [
      {
        key: 'i485_adjustment',
        name: 'I-485 Adjustment of Status',
        prefix: 'IMM',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Getting Started', client_explainer: 'Sharing your background and case documents.' },
          { key: 'DOCS_PENDING', name: 'Docs Pending', client_name: 'Collecting Documents', client_explainer: 'Upload required identity and supporting records.' },
          { key: 'PREP', name: 'Prep', client_name: 'Preparing Filing', client_explainer: 'Our attorneys are drafting your USCIS forms.' },
          { key: 'FILED', name: 'Filed', client_name: 'Filed with USCIS', client_explainer: 'Your application has been submitted to USCIS.' },
          { key: 'DECISION', name: 'Decision', client_name: 'Decision Received', client_explainer: 'Final notice or interview result received.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Case Complete', client_explainer: 'Your immigration case has concluded.' },
        ],
      },
      {
        key: 'n400_citizenship',
        name: 'N-400 Naturalization',
        prefix: 'CIT',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Getting Started', client_explainer: 'Initial review of eligibility.' },
          { key: 'PREP', name: 'Prep', client_name: 'Preparing N-400', client_explainer: 'Drafting your citizenship application.' },
          { key: 'FILED', name: 'Filed', client_name: 'Filed', client_explainer: 'Submitted and awaiting biometrics.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Completed', client_explainer: 'Oath ceremony completed.' },
        ],
      },
    ],
  },
  {
    key: 'injury',
    name: 'Personal Injury',
    icon: 'Activity',
    enabled: true,
    matterTypes: [
      {
        key: 'auto_accident',
        name: 'Auto Accident Claim',
        prefix: 'PI',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Case Opened', client_explainer: 'Reviewing crash report and insurance details.' },
          { key: 'MEDICAL_TREATMENT', name: 'Medical Treatment', client_name: 'Treatment & Recovery', client_explainer: 'Focus on your recovery while we track medical bills.' },
          { key: 'DEMAND_SENT', name: 'Demand Sent', client_name: 'Demand Package Sent', client_explainer: 'We sent a formal settlement demand to the insurer.' },
          { key: 'NEGOTIATION', name: 'Negotiation', client_name: 'Negotiating Settlement', client_explainer: 'Working with adjusters on fair compensation.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Settled & Disbursed', client_explainer: 'Settlement finalized and funds disbursed.' },
        ],
      },
    ],
  },
  {
    key: 'family',
    name: 'Family Law',
    icon: 'Users',
    enabled: true,
    matterTypes: [
      {
        key: 'family_petition_divorce',
        name: 'Divorce & Custody',
        prefix: 'FAM',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Consultation & Intake', client_explainer: 'Gathering family and financial details.' },
          { key: 'PREP', name: 'Petition Prep', client_name: 'Drafting Petition', client_explainer: 'Preparing court filings.' },
          { key: 'FILED', name: 'Filed', client_name: 'Filed with Court', client_explainer: 'Petition submitted to family court.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Resolved', client_explainer: 'Final decree entered.' },
        ],
      },
    ],
  },
  {
    key: 'criminal_defense',
    name: 'Criminal Defense',
    icon: 'Key',
    enabled: false,
    matterTypes: [
      {
        key: 'misdemeanor_felony',
        name: 'Criminal Defense Defense',
        prefix: 'CRIM',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Case Opened', client_explainer: 'Initial case review and arraignment assessment.' },
          { key: 'DISCOVERY', name: 'Discovery & Motions', client_name: 'Evidence Review', client_explainer: 'Examining evidence and filing defense motions.' },
          { key: 'NEGOTIATION', name: 'Negotiation', client_name: 'Plea & Case Negotiation', client_explainer: 'Negotiating with prosecution.' },
          { key: 'TRIAL', name: 'Trial / Hearing', client_name: 'Court Proceedings', client_explainer: 'Defense presentation in court.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Case Concluded', client_explainer: 'Final disposition entered.' },
        ],
      },
    ],
  },
  {
    key: 'business_corporate',
    name: 'Business & Corporate',
    icon: 'Building2',
    enabled: false,
    matterTypes: [
      {
        key: 'entity_formation',
        name: 'Entity Formation & Governance',
        prefix: 'CORP',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Initial Consultation', client_explainer: 'Defining business structure and shareholder requirements.' },
          { key: 'DRAFTING', name: 'Drafting Documents', client_name: 'Drafting Formation Docs', client_explainer: 'Preparing articles of organization and bylaws.' },
          { key: 'STATE_FILING', name: 'State Filing', client_name: 'Filing with State Agency', client_explainer: 'Submitting registration to secretary of state.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Entity Active', client_explainer: 'Formation complete and governance docs delivered.' },
        ],
      },
    ],
  },
  {
    key: 'real_estate',
    name: 'Real Estate',
    icon: 'Home',
    enabled: false,
    matterTypes: [
      {
        key: 'closing_title',
        name: 'Property Purchase & Title',
        prefix: 'RE',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Purchase Review', client_explainer: 'Reviewing purchase agreement and escrow instructions.' },
          { key: 'TITLE_SEARCH', name: 'Title Search', client_name: 'Title & Lien Clearance', client_explainer: 'Investigating property title and encumbrances.' },
          { key: 'CLOSING', name: 'Closing', client_name: 'Closing & Settlement', client_explainer: 'Deed signing and fund disbursements.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Ownership Recorded', client_explainer: 'Deed recorded with county registrar.' },
        ],
      },
    ],
  },
  {
    key: 'estate_planning',
    name: 'Estate Planning',
    icon: 'Landmark',
    enabled: false,
    matterTypes: [
      {
        key: 'will_trust',
        name: 'Wills & Trusts Package',
        prefix: 'EST',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Estate Evaluation', client_explainer: 'Reviewing family assets, beneficiaries, and wishes.' },
          { key: 'DRAFTING', name: 'Drafting Documents', client_name: 'Drafting Trust & Will', client_explainer: 'Preparing revocable trust, will, and power of attorney.' },
          { key: 'EXECUTION', name: 'Execution', client_name: 'Signing & Notarization', client_explainer: 'Formal signing ceremony and witness notarization.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Estate Plan Enacted', client_explainer: 'Final binder delivered.' },
        ],
      },
    ],
  },
  {
    key: 'employment_law',
    name: 'Employment Law',
    icon: 'Scale',
    enabled: false,
    matterTypes: [
      {
        key: 'labor_dispute',
        name: 'Employment Dispute & Severance',
        prefix: 'EMP',
        stages: [
          { key: 'INTAKE', name: 'Intake', client_name: 'Claim Intake', client_explainer: 'Reviewing employment contract and dispute details.' },
          { key: 'INVESTIGATION', name: 'Investigation', client_name: 'Evidence Review', client_explainer: 'Reviewing communications, pay stubs, and policies.' },
          { key: 'NEGOTIATION', name: 'Negotiation', client_name: 'Settlement Negotiation', client_explainer: 'Communicating with employer legal counsel.' },
          { key: 'CLOSED', name: 'Closed', client_name: 'Resolution Completed', client_explainer: 'Settlement agreement executed.' },
        ],
      },
    ],
  },
];

async function migrate() {
  console.log('--- Migrating practice configuration tables across tenant databases ---');

  for (const dbName of databases) {
    try {
      console.log(`\nMigrating database: ${dbName}...`);
      const { sequelize, models } = await getTenantDb(dbName, rawDefaultModels);

      // Sync new tables matching Sequelize schema (automatically compatible with tenants.id)
      await models.PracticeArea.sync();
      await models.MatterType.sync();
      await models.StageTemplate.sync();

      // Add nullable matter_type_id & current_stage_key to matters table if missing
      const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`matters\`;`);
      const existingCols = new Set(cols.map((c) => c.Field));
      if (!existingCols.has('matter_type_id')) {
        console.log('Adding matters.matter_type_id');
        await sequelize.query(`ALTER TABLE \`matters\` ADD COLUMN \`matter_type_id\` CHAR(36) NULL;`);
      }
      if (!existingCols.has('current_stage_key')) {
        console.log('Adding matters.current_stage_key');
        await sequelize.query(`ALTER TABLE \`matters\` ADD COLUMN \`current_stage_key\` VARCHAR(100) NULL;`);
      }

      // Seed default practice packs per tenant if not already existing
      const tenants = await models.Tenant.findAll();
      for (const tenant of tenants) {
        console.log(`Checking practice packs for tenant ${tenant.name} (${tenant.id})...`);
        for (const pack of DEFAULT_PRACTICE_PACKS) {
          const existingArea = await models.PracticeArea.findOne({
            where: { tenant_id: tenant.id, key: pack.key },
          });

          if (existingArea) {
            continue;
          }

          console.log(`  + Adding practice area ${pack.name} (${pack.key})`);
          const area = await models.PracticeArea.create({
            tenant_id: tenant.id,
            key: pack.key,
            name: pack.name,
            icon: pack.icon,
            enabled: pack.enabled,
          });

          for (const mt of pack.matterTypes) {
            const matterType = await models.MatterType.create({
              tenant_id: tenant.id,
              practice_area_id: area.id,
              key: mt.key,
              name: mt.name,
              number_prefix: mt.prefix,
              default_fee_model: 'flat',
              enabled: true,
            });

            for (let i = 0; i < mt.stages.length; i++) {
              const st = mt.stages[i];
              await models.StageTemplate.create({
                tenant_id: tenant.id,
                matter_type_id: matterType.id,
                sort_order: i,
                key: st.key,
                name: st.name,
                client_name: st.client_name,
                client_explainer: st.client_explainer,
              });
            }
          }
        }
      }

      console.log(`Database ${dbName} migrated & seeded successfully.`);
      await sequelize.close();
    } catch (err) {
      console.error(`Error migrating ${dbName}:`, err.message);
    }
  }

  console.log('\nAll tenant databases ready for Enabled Practices!');
  process.exit(0);
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});
