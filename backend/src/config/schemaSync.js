import { Op } from 'sequelize';
import { sequelize } from './database.js';
import {
  Notification,
  PasswordResetCode,
  Tenant,
  Profile,
  PracticeArea,
  MatterType,
  StageTemplate,
  USCISForm,
} from '../models/index.js';

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

const CANONICAL_PRACTICE_CONFIGS = [
  {
    key: 'immigration',
    name: 'Immigration Law',
    icon: 'Scale',
    defaultEnabled: true,
    matterTypes: [
      { key: 'i130_petition', name: 'Family petition (I-130)' },
      { key: 'i485_adjustment', name: 'Adjustment of status (I-485 package)' },
      { key: 'consular_processing', name: 'Consular processing (I-130 → NVC → interview)' },
      { key: 'i751_removal', name: 'Removal of conditions (I-751)' },
      { key: 'n400_citizenship', name: 'Naturalization (N-400)' },
      { key: 'employment_based', name: 'Employment-based (H-1B / PERM / I-140)' },
      { key: 'i589_asylum', name: 'Asylum (I-589)' },
      { key: 'work_travel_permit', name: 'Work permit (I-765) & travel document (I-131)' },
      { key: 'tps_daca', name: 'TPS / DACA renewals' },
      { key: 'removal_defense', name: 'Removal defense (immigration court)' },
    ],
    stages: [
      { sort_order: 1, key: 'intake_eligibility', name: 'Intake' },
      { sort_order: 2, key: 'retained', name: 'Retained' },
      { sort_order: 3, key: 'evidence_collection', name: 'Evidence collection' },
      { sort_order: 4, key: 'forms_prep', name: 'Forms preparation' },
      { sort_order: 5, key: 'attorney_review', name: 'Attorney review & signatures' },
      { sort_order: 6, key: 'filed_receipt', name: 'Filed — receipt' },
      { sort_order: 7, key: 'biometrics', name: 'Biometrics' },
      { sort_order: 8, key: 'rfe_noid', name: 'RFE / NOID response' },
      { sort_order: 9, key: 'interview', name: 'Interview' },
      { sort_order: 10, key: 'decision', name: 'Decision' },
      { sort_order: 11, key: 'post_decision', name: 'Post-decision' },
      { sort_order: 12, key: 'closed', name: 'Closed' },
    ],
  },
  {
    key: 'personal_injury',
    name: 'Personal Injury',
    icon: 'Heart',
    defaultEnabled: true,
    matterTypes: [
      { key: 'auto_accident', name: 'Auto / truck / motorcycle' },
      { key: 'pedestrian_bicycle', name: 'Pedestrian & bicycle' },
      { key: 'premises_liability', name: 'Premises (slip & fall)' },
      { key: 'medical_malpractice', name: 'Medical malpractice' },
      { key: 'product_liability', name: 'Product liability' },
      { key: 'wrongful_death', name: 'Wrongful death' },
      { key: 'dog_bite', name: 'Dog bite' },
      { key: 'govt_claim', name: 'Claims against a government entity' },
    ],
    stages: [
      { sort_order: 1, key: 'intake_sol', name: 'Intake & SOL check' },
      { sort_order: 2, key: 'signed', name: 'Signed' },
      { sort_order: 3, key: 'investigation', name: 'Investigation & liability' },
      { sort_order: 4, key: 'treatment', name: 'Treatment' },
      { sort_order: 5, key: 'records_bills', name: 'Records & bills' },
      { sort_order: 6, key: 'demand_sent', name: 'Demand sent' },
      { sort_order: 7, key: 'negotiation', name: 'Negotiation' },
      { sort_order: 8, key: 'litigation', name: 'Litigation' },
      { sort_order: 9, key: 'settlement', name: 'Settlement' },
      { sort_order: 10, key: 'liens_resolved', name: 'Liens resolved' },
      { sort_order: 11, key: 'closed', name: 'Disbursed & closed' },
    ],
  },
  {
    key: 'family',
    name: 'Family Law',
    icon: 'Users',
    defaultEnabled: true,
    matterTypes: [
      { key: 'dissolution', name: 'Dissolution (with / without children)' },
      { key: 'legal_separation', name: 'Legal separation' },
      { key: 'parenting_plan', name: 'Parenting plan / custody modification' },
      { key: 'child_support', name: 'Child support (establish / modify)' },
      { key: 'parentage', name: 'Parentage' },
      { key: 'protection_orders', name: 'Protection orders' },
      { key: 'relocation', name: 'Relocation' },
      { key: 'adoption_guardianship', name: 'Adoption & minor guardianship' },
    ],
    stages: [
      { sort_order: 1, key: 'intake', name: 'Intake' },
      { sort_order: 2, key: 'retained', name: 'Retained' },
      { sort_order: 3, key: 'petition_drafted', name: 'Petition drafted' },
      { sort_order: 4, key: 'filed_served', name: 'Filed & served' },
      { sort_order: 5, key: 'temporary_orders', name: 'Response / temporary orders' },
      { sort_order: 6, key: 'financial_disclosure', name: 'Financial disclosure & discovery' },
      { sort_order: 7, key: 'mediation', name: 'Mediation / settlement' },
      { sort_order: 8, key: 'trial_prep', name: 'Trial preparation' },
      { sort_order: 9, key: 'final_orders', name: 'Final orders' },
      { sort_order: 10, key: 'post_decree', name: 'Post-decree' },
      { sort_order: 11, key: 'closed', name: 'Closed' },
    ],
  },
  {
    key: 'criminal',
    name: 'Criminal Defense',
    icon: 'ShieldAlert',
    defaultEnabled: false,
    matterTypes: [
      { key: 'misdemeanor', name: 'Misdemeanor / gross misdemeanor' },
      { key: 'felony', name: 'Felony' },
      { key: 'dui', name: 'DUI' },
      { key: 'domestic_violence', name: 'Domestic violence' },
      { key: 'juvenile', name: 'Juvenile' },
      { key: 'traffic_offenses', name: 'Traffic offenses' },
      { key: 'vacation_of_record', name: 'Vacation of record' },
      { key: 'appeals', name: 'Appeals' },
    ],
    stages: [
      { sort_order: 1, key: 'intake_conflict', name: 'Intake & conflict check' },
      { sort_order: 2, key: 'retained', name: 'Retained' },
      { sort_order: 3, key: 'arraignment', name: 'Arraignment' },
      { sort_order: 4, key: 'discovery_investigation', name: 'Discovery & investigation' },
      { sort_order: 5, key: 'pretrial_motions', name: 'Pretrial motions' },
      { sort_order: 6, key: 'plea_negotiations', name: 'Plea negotiations' },
      { sort_order: 7, key: 'trial_readiness', name: 'Trial readiness' },
      { sort_order: 8, key: 'trial', name: 'Trial' },
      { sort_order: 9, key: 'sentencing', name: 'Sentencing' },
      { sort_order: 10, key: 'post_conviction', name: 'Post-conviction' },
      { sort_order: 11, key: 'closed', name: 'Closed' },
    ],
  },
  {
    key: 'business',
    name: 'Business & Corporate',
    icon: 'Building2',
    defaultEnabled: false,
    matterTypes: [
      { key: 'entity_formation', name: 'Entity formation (LLC / corporation)' },
      { key: 'operating_agreement', name: 'Operating agreement / bylaws' },
      { key: 'contract_drafting', name: 'Contract drafting & review' },
      { key: 'asset_stock_purchase', name: 'Asset / stock purchase' },
      { key: 'commercial_lease', name: 'Commercial lease review' },
      { key: 'corporate_governance', name: 'Corporate governance & annual compliance' },
      { key: 'business_disputes', name: 'Business disputes' },
    ],
    stages: [
      { sort_order: 1, key: 'intake', name: 'Intake' },
      { sort_order: 2, key: 'engaged', name: 'Engaged' },
      { sort_order: 3, key: 'info_gathering', name: 'Information gathering' },
      { sort_order: 4, key: 'drafting', name: 'Drafting' },
      { sort_order: 5, key: 'client_review', name: 'Client review' },
      { sort_order: 6, key: 'negotiation_redlines', name: 'Negotiation / redlines' },
      { sort_order: 7, key: 'execution', name: 'Execution' },
      { sort_order: 8, key: 'filing_closing', name: 'Filing & closing deliverables' },
      { sort_order: 9, key: 'ongoing_compliance', name: 'Ongoing compliance' },
      { sort_order: 10, key: 'closed', name: 'Closed' },
    ],
  },
  {
    key: 'real_estate',
    name: 'Real Estate',
    icon: 'Home',
    defaultEnabled: false,
    matterTypes: [
      { key: 'residential_sale', name: 'Residential purchase / sale' },
      { key: 'commercial_sale_lease', name: 'Commercial purchase / lease' },
      { key: 'landlord_tenant', name: 'Landlord-tenant / unlawful detainer' },
      { key: 'title_disputes', name: 'Title & boundary disputes' },
      { key: 'hoa_disputes', name: 'HOA disputes' },
      { key: 'deeds_transfers', name: 'Deeds & transfers' },
    ],
    stages: [
      { sort_order: 1, key: 'intake', name: 'Intake' },
      { sort_order: 2, key: 'engaged', name: 'Engaged' },
      { sort_order: 3, key: 'contract_review', name: 'Contract review' },
      { sort_order: 4, key: 'due_diligence', name: 'Due diligence' },
      { sort_order: 5, key: 'contingencies', name: 'Contingencies' },
      { sort_order: 6, key: 'financing_escrow', name: 'Financing & escrow' },
      { sort_order: 7, key: 'closing', name: 'Closing' },
      { sort_order: 8, key: 'recording_post_closing', name: 'Recording & post-closing' },
      { sort_order: 9, key: 'closed', name: 'Closed' },
    ],
  },
  {
    key: 'estate_planning',
    name: 'Estate Planning & Probate',
    icon: 'FileSignature',
    defaultEnabled: false,
    matterTypes: [
      { key: 'will_package', name: 'Will package' },
      { key: 'revocable_living_trust', name: 'Revocable living trust' },
      { key: 'durable_power_attorney', name: 'Durable power of attorney' },
      { key: 'healthcare_directive', name: 'Health care directive' },
      { key: 'community_property_agreement', name: 'Community property agreement' },
      { key: 'probate_administration', name: 'Probate administration' },
      { key: 'trust_administration', name: 'Trust administration' },
      { key: 'adult_guardianship', name: 'Adult guardianship' },
    ],
    stages: [
      { sort_order: 1, key: 'intake_questionnaire', name: 'Intake & questionnaire' },
      { sort_order: 2, key: 'engaged', name: 'Engaged' },
      { sort_order: 3, key: 'design_meeting', name: 'Design meeting' },
      { sort_order: 4, key: 'drafting', name: 'Drafting' },
      { sort_order: 5, key: 'client_review', name: 'Client review' },
      { sort_order: 6, key: 'signing_ceremony', name: 'Signing ceremony' },
      { sort_order: 7, key: 'funding', name: 'Funding' },
      { sort_order: 8, key: 'delivered_stored', name: 'Delivered & stored' },
      { sort_order: 9, key: 'closed', name: 'Periodic review' },
    ],
  },
  {
    key: 'employment',
    name: 'Employment Law',
    icon: 'Briefcase',
    defaultEnabled: false,
    matterTypes: [
      { key: 'discrimination_harassment', name: 'Discrimination / harassment (WLAD, Title VII)' },
      { key: 'retaliation_whistleblower', name: 'Retaliation / whistleblower' },
      { key: 'wrongful_termination', name: 'Wrongful termination' },
      { key: 'wage_and_hour', name: 'Wage & hour' },
      { key: 'severance_review', name: 'Severance review' },
      { key: 'non_compete_review', name: 'Non-compete review' },
      { key: 'employer_advisory', name: 'Employer advisory (policies, handbooks)' },
    ],
    stages: [
      { sort_order: 1, key: 'intake_deadline', name: 'Intake & deadline check' },
      { sort_order: 2, key: 'engaged', name: 'Engaged' },
      { sort_order: 3, key: 'evidence_gathering', name: 'Evidence gathering' },
      { sort_order: 4, key: 'agency_charge', name: 'Agency charge or demand' },
      { sort_order: 5, key: 'agency_process', name: 'Agency process' },
      { sort_order: 6, key: 'right_to_sue', name: 'Right-to-sue / negotiation' },
      { sort_order: 7, key: 'litigation', name: 'Litigation' },
      { sort_order: 8, key: 'settlement', name: 'Settlement' },
      { sort_order: 9, key: 'closed', name: 'Closed' },
    ],
  },
];

export async function normalizeAndSeedPractices() {
  try {
    // 1. Normalize alias keys in database
    await sequelize.query("UPDATE `practice_areas` SET `key` = 'personal_injury', `name` = 'Personal Injury' WHERE `key` IN ('injury', 'personalinjury')");
    await sequelize.query("UPDATE `practice_areas` SET `key` = 'criminal', `name` = 'Criminal Defense' WHERE `key` = 'criminal_defense'");
    await sequelize.query("UPDATE `practice_areas` SET `key` = 'business', `name` = 'Business & Corporate' WHERE `key` IN ('business_corporate', 'business_law')");
    await sequelize.query("UPDATE `practice_areas` SET `key` = 'employment', `name` = 'Employment Law' WHERE `key` = 'employment_law'");
    await sequelize.query("UPDATE `practice_areas` SET `key` = 'family', `name` = 'Family Law' WHERE `key` = 'family_law'");
    await sequelize.query("UPDATE `practice_areas` SET `name` = 'Estate Planning & Probate' WHERE `key` = 'estate_planning'");
    await sequelize.query("UPDATE `practice_areas` SET `name` = 'Immigration Law' WHERE `key` = 'immigration'");

    // 2. For all tenants, ensure unique practice area per canonical key and seed types & stages
    const tenants = await Tenant.findAll();
    for (const t of tenants) {
      for (const config of CANONICAL_PRACTICE_CONFIGS) {
        const matches = await PracticeArea.findAll({
          where: { tenant_id: t.id, key: config.key },
          order: [['created_at', 'ASC']],
        });

        let primaryArea = matches[0];
        if (!primaryArea) {
          primaryArea = await PracticeArea.create({
            tenant_id: t.id,
            key: config.key,
            name: config.name,
            icon: config.icon,
            enabled: config.defaultEnabled,
          });
        } else {
          // Keep canonical display name
          if (primaryArea.name !== config.name) {
            await primaryArea.update({ name: config.name });
          }
        }

        // Deduplicate any extra rows for this practice
        if (matches.length > 1) {
          for (let i = 1; i < matches.length; i++) {
            const dup = matches[i];
            await MatterType.update(
              { practice_area_id: primaryArea.id },
              { where: { practice_area_id: dup.id } }
            );
            await dup.destroy().catch(() => null);
          }
        }

        // Ensure all canonical matter types exist for this practice
        for (const mt of config.matterTypes) {
          const existing = await MatterType.findOne({
            where: {
              practice_area_id: primaryArea.id,
              [Op.or]: [{ key: mt.key }, { name: mt.name }],
            },
          });

          if (!existing) {
            const createdMt = await MatterType.create({
              tenant_id: t.id,
              practice_area_id: primaryArea.id,
              key: mt.key,
              name: mt.name,
              number_prefix: config.key.substring(0, 2).toUpperCase(),
              default_fee_model: 'flat',
              enabled: true,
            });

            // Seed stages for this matter type
            if (config.stages && config.stages.length > 0) {
              for (const st of config.stages) {
                await StageTemplate.create({
                  tenant_id: t.id,
                  matter_type_id: createdMt.id,
                  sort_order: st.sort_order,
                  key: st.key,
                  name: st.name,
                  client_name: st.name,
                  client_explainer: `Phase: ${st.name}`,
                }).catch(() => null);
              }
            }
          }
        }
      }
    }
    console.log('[SchemaSync] Practice areas, matter types, and stages normalized & seeded.');
  } catch (err) {
    console.error('[SchemaSync] Error normalizing practice areas:', err);
  }
}

async function seedEmptyDatabase() {
  let tenant = await Tenant.findOne({ order: [['created_at', 'ASC']] });
  const isNewTenant = !tenant;
  const profileCount = await Profile.count();

  if (!tenant) {
    console.log('[SchemaSync] Empty database detected — seeding baseline firm, staff & practice templates...');

    tenant = await Tenant.create({
      id: DEFAULT_TENANT_ID,
      name: 'Practice Portal',
      subdomain: 'portal',
      primary_color: '#0c2340',
      secondary_color: '#0f2744',
      contact_email: 'admin@practiceportal.com',
      phone: '+1 (555) 234-5678',
      address: '123 Justice Way, Suite 400, Washington, DC',
      time_zone: 'America/New_York',
      enabled_modules: [
        'GREEN_CARD',
        'CITIZENSHIP',
        'TPS',
        'FAMILY_PETITION',
        'ASYLUM',
        'PERSONAL_INJURY',
      ],
    });
  }

  const adminRow = {
    email: 'admin@practiceportal.com',
    full_name: 'Managing Partner',
    role: 'SUPER_ADMIN',
    password_hash: '8123261892a90634cbbf5f9fef3a7cce:5587758307e12ddce5073776c2620ed2fcd814a695aca5883fdb2f4b03a3f01c0704f05dd35af3ef62ece6e5391b133c234e5e72ae22687180e847119558786d', // admin123
  };

  // Always ensure the baseline SUPER_ADMIN account exists with a valid salted password_hash
  const [adminProf, adminCreated] = await Profile.findOrCreate({
    where: { email: adminRow.email },
    defaults: { ...adminRow, tenant_id: tenant.id },
  });
  if (!adminCreated) {
    // Re-hash if missing or still using legacy (no colon) format
    const needsRehash = !adminProf.password_hash || !String(adminProf.password_hash).includes(':');
    if (needsRehash) {
      await adminProf.update({ password_hash: adminRow.password_hash, role: 'SUPER_ADMIN' });
    }
  }

  if (!isNewTenant && profileCount > 0) {
    return;
  }

  const staffRows = [
    {
      email: 'attorney@practiceportal.com',
      full_name: 'Dawit Mengistu, Esq.',
      role: 'ATTORNEY',
      password_hash: 'bf640938345eaf4e643274bf2ceb1cc2:10687aecec5a9abd0778c19cf75d9054a94b83f42c7c5847f662b7d279c3b5654ee80bf62c39beddf58d564e4cfdf139522142590cbda31d43fac41c0aeb4932', // attorney123
    },
    {
      email: 'sarah.paralegal@practiceportal.com',
      full_name: 'Sarah Jenkins (Paralegal)',
      role: 'PARALEGAL',
      password_hash: '567016f8d92224ea72d48f731d1943c4:a530276c69b69b83a54f9d729bfc2ef841b96de9358389b53094e163aeb4eb9210a9744de7548195ad3d8e3ca7804965bdc184d4af577f3db0276eea792b8cdd', // staff123
    },
  ];
  for (const row of staffRows) {
    const [prof, created] = await Profile.findOrCreate({
      where: { email: row.email },
      defaults: { ...row, tenant_id: tenant.id },
    });
    if (!created) {
      const needsRehash = !prof.password_hash || !String(prof.password_hash).includes(':');
      if (needsRehash) {
        await prof.update({ password_hash: row.password_hash });
      }
    }
  }

  const forms = [
    {
      code: 'I-130',
      name: 'Petition for Alien Relative',
      description: 'Establish qualifying family relationship with U.S. citizen or permanent resident.',
      fee: '$675',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/i-130',
      online_filing_available: true,
      related_case_types: ['GREEN_CARD', 'FAMILY_PETITION'],
    },
    {
      code: 'I-485',
      name: 'Application to Register Permanent Residence or Adjust Status',
      description: 'Apply for lawful permanent resident status in the United States.',
      fee: '$1,440',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/i-485',
      online_filing_available: false,
      related_case_types: ['GREEN_CARD', 'ASYLUM'],
    },
    {
      code: 'N-400',
      name: 'Application for Naturalization',
      description: 'Apply for U.S. citizenship.',
      fee: '$760',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/n-400',
      online_filing_available: true,
      related_case_types: ['CITIZENSHIP'],
    },
    {
      code: 'I-765',
      name: 'Application for Employment Authorization',
      description: 'Request U.S. work permit (EAD).',
      fee: '$520',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/i-765',
      online_filing_available: true,
      related_case_types: ['GREEN_CARD', 'ASYLUM', 'TPS'],
    },
    {
      code: 'I-131',
      name: 'Application for Travel Document',
      description: 'Advance parole, re-entry permit or refugee travel document.',
      fee: '$630',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/i-131',
      online_filing_available: true,
      related_case_types: ['TRAVEL'],
    },
    {
      code: 'I-589',
      name: 'Application for Asylum and Withholding of Removal',
      description: 'Request asylum protection in the United States.',
      fee: '$0',
      edition_date: 'Ed. 2025',
      last_checked_at: new Date(),
      instructions_url: 'https://www.uscis.gov/i-589',
      online_filing_available: false,
      related_case_types: ['ASYLUM'],
    },
  ];
  for (const f of forms) {
    const [record, created] = await USCISForm.findOrCreate({ where: { code: f.code }, defaults: f });
    if (!created && (!record.fee || record.fee === '$0' && f.fee !== '$0')) {
      await record.update({ fee: f.fee, edition_date: f.edition_date, last_checked_at: f.last_checked_at });
    }
  }

  console.log('[SchemaSync] Baseline seed completed automatically.');
}

export async function ensureClientSyncSchema() {
  // On a brand-new empty cPanel MySQL database, create all base tables automatically (zero SSH needed)
  const [tables] = await sequelize.query("SHOW TABLES LIKE 'tenants'");
  if (!tables.length) {
    console.log('[SchemaSync] Fresh database detected — creating all tables via sequelize.sync()...');
    await sequelize.sync();
  }

  await Notification.sync();
  await PasswordResetCode.sync();
  const { CustomRole } = await import('../models/index.js');
  await CustomRole.sync();

  const cols = [
    ['tasks', 'client_visible', 'BOOLEAN DEFAULT FALSE'],
    ['tasks', 'status', 'VARCHAR(50) DEFAULT "TODO"'],
    ['tasks', 'priority', 'VARCHAR(50) DEFAULT "MEDIUM"'],
    ['messages', 'read_at', 'DATETIME NULL'],
    ['appointments', 'reminder_sent_at', 'DATETIME NULL'],
    ['appointments', 'application_type', 'VARCHAR(100) NULL'],
    ['appointments', 'status', 'VARCHAR(100) DEFAULT "SCHEDULED"'],
    ['leads', 'case_type', 'VARCHAR(100) NULL'],
    ['clients', 'address', 'TEXT NULL'],
    ['clients', 'avatar_url', 'TEXT NULL'],
    ['clients', 'trust_balance', 'DECIMAL(12, 2) DEFAULT 0.00'],
    ['clients', 'password_hash', 'VARCHAR(255) NULL'],
    ['clients', 'email_notifications', 'BOOLEAN DEFAULT TRUE'],
    ['profiles', 'password_hash', 'VARCHAR(255) NULL'],
    ['profiles', 'employee_id', 'CHAR(36) NULL'],
    ['profiles', 'permissions', 'JSON NULL'],
    ['profiles', 'avatar_url', 'TEXT NULL'],
    ['profiles', 'phone', 'VARCHAR(100) NULL'],
    ['employees', 'permissions', 'JSON NULL'],
    ['matters', 'assigned_staff_ids', 'JSON NULL'],
    ['matters', 'filing_number', 'VARCHAR(255) NULL'],
    ['matters', 'metadata', 'JSON NULL'],
    ['uscis_forms', 'fee', 'VARCHAR(50) DEFAULT "$0"'],
    ['uscis_forms', 'edition_date', 'VARCHAR(100) DEFAULT "Ed. 2025"'],
    ['uscis_forms', 'last_checked_at', 'DATETIME NULL'],
  ];

  for (const [table, col, def] of cols) {
    const [existing] = await sequelize.query(
      'SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      { replacements: [table, col] }
    );
    if (!existing.length) {
      await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
      console.log(`[SchemaSync] Added ${table}.${col}`);
    }
  }

  // Ensure matters.stage is VARCHAR(100) so all 8 practice-specific stages persist without ENUM truncation (Tasks 2 & 3)
  try {
    await sequelize.query("ALTER TABLE `matters` MODIFY COLUMN `stage` VARCHAR(100) DEFAULT 'INTAKE'");
  } catch {}

  // Ensure documents.status supports REQUESTED for staff document requests
  try {
    await sequelize.query(
      "ALTER TABLE `documents` MODIFY COLUMN `status` ENUM('PENDING', 'APPROVED', 'NEEDS_REVISION', 'REQUESTED') DEFAULT 'PENDING'"
    );
  } catch {}

  // Ensure profiles.role and employees.role are VARCHAR(100) so custom roles persist without ENUM truncation
  try {
    await sequelize.query("ALTER TABLE `profiles` MODIFY COLUMN `role` VARCHAR(100) DEFAULT 'STAFF'");
  } catch {}
  try {
    await sequelize.query("ALTER TABLE `employees` MODIFY COLUMN `role` VARCHAR(100) NOT NULL DEFAULT 'PARALEGAL'");
  } catch {}

  await seedEmptyDatabase();
  await normalizeAndSeedPractices();
}

export default ensureClientSyncSchema;
