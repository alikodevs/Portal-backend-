import { sequelize } from '../src/config/database.js';
import {
  Tenant,
  Client,
  Matter,
  PracticeArea,
  MatterType,
  Employee,
  CaseAssignment,
} from '../src/models/index.js';

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

export async function seedPracticeMatters() {
  try {
    await sequelize.authenticate();
    console.log('[Seed] Database connected.');

    const tenant = (await Tenant.findByPk(DEFAULT_TENANT_ID)) || (await Tenant.findOne());
    if (!tenant) {
      console.error('[Seed] No tenant found!');
      return;
    }

    // Ensure sample clients exist
    const sampleClientsData = [
      { full_name: 'Bonsa B. Aliko', email: 'bonsa.aliko@example.com', phone: '(206) 555-0101' },
      { full_name: 'Aster Kebede', email: 'aster.kebede@example.com', phone: '(206) 555-0102' },
      { full_name: 'Dawit Worku', email: 'dawit.worku@example.com', phone: '(206) 555-0103' },
      { full_name: 'Marta Tadesse', email: 'marta.tadesse@example.com', phone: '(206) 555-0104' },
      { full_name: 'Henok Wolde', email: 'henok.wolde@example.com', phone: '(206) 555-0105' },
      { full_name: 'Sara Alemu', email: 'sara.alemu@example.com', phone: '(206) 555-0106' },
      { full_name: 'Daniel Bekele', email: 'daniel.bekele@example.com', phone: '(206) 555-0107' },
      { full_name: 'Selam Desta', email: 'selam.desta@example.com', phone: '(206) 555-0108' },
    ];

    const clients = [];
    for (const c of sampleClientsData) {
      let cli = await Client.findOne({ where: { email: c.email } });
      if (!cli) {
        cli = await Client.create({ ...c, tenant_id: tenant.id });
      }
      clients.push(cli);
    }

    const employees = await Employee.findAll({ where: { tenant_id: tenant.id } });
    const leadEmp = employees[0] || null;

    // Cases data across all 8 practices
    const casesToSeed = [
      // 1. FAMILY LAW
      {
        title: 'Kebede & Kebede – Dissolution with Children',
        client_id: clients[1].id,
        practice_key: 'family',
        case_type: 'dissolution',
        stage: 'petition_drafted',
        filing_number: '26-3-01234-1 SEA',
        metadata: {
          county: 'King County',
          opposing_party: 'Marta Kebede',
          opposing_counsel: 'J. Smith, Esq.',
          has_children: 'yes',
          service_date: '2026-11-01',
          next_deadline: '2027-01-30',
          deadline_reason: '90-day waiting period from service before divorce finalization (RCW 26.09.030)',
        },
      },
      {
        title: 'Tadesse – Child Support Modification',
        client_id: clients[3].id,
        practice_key: 'family',
        case_type: 'child_support',
        stage: 'temporary_orders',
        filing_number: '26-3-04918-2 SEA',
        metadata: {
          county: 'Pierce County',
          opposing_party: 'Yonas Tadesse',
          has_children: 'yes',
        },
      },
      {
        title: 'Alemu – Custody & Parenting Plan Dispute',
        client_id: clients[5].id,
        practice_key: 'family',
        case_type: 'parenting_plan',
        stage: 'mediation',
        filing_number: '25-3-09821-4 SEA',
        metadata: {
          county: 'Snohomish County',
          opposing_party: 'Elias Alemu',
          has_children: 'yes',
        },
      },
      {
        title: 'Bekele – Domestic Violence Protection Order',
        client_id: clients[6].id,
        practice_key: 'family',
        case_type: 'protection_orders',
        stage: 'intake',
        filing_number: '26-2-00812-3 SEA',
        metadata: {
          county: 'King County',
          opposing_party: 'T. Bekele',
          has_children: 'no',
        },
      },
      {
        title: 'Desta – Stepparent Adoption Petition',
        client_id: clients[7].id,
        practice_key: 'family',
        case_type: 'adoption_guardianship',
        stage: 'final_orders',
        filing_number: '25-5-00122-1 SEA',
        metadata: {
          county: 'King County',
          has_children: 'yes',
        },
      },
      {
        title: 'Mengistu – Legal Separation (Agreed)',
        client_id: clients[2].id,
        practice_key: 'family',
        case_type: 'legal_separation',
        stage: 'retained',
        filing_number: '26-3-08819-0 SEA',
        metadata: {
          county: 'King County',
          has_children: 'no',
        },
      },

      // 2. CRIMINAL DEFENSE
      {
        title: 'State v. Worku – DUI / Physical Control',
        client_id: clients[2].id,
        practice_key: 'criminal',
        case_type: 'dui',
        stage: 'arraignment',
        filing_number: '6Z1234567',
        metadata: {
          court: 'King Co. District Court',
          charges: 'DUI / Physical Control',
          custody_status: 'released',
          arraignment_date: '2026-11-10',
          next_deadline: '2027-02-08',
          deadline_reason: '90 days from arraignment (Speedy trial released · CrR 3.3)',
        },
      },
      {
        title: 'State v. Haile – Domestic Violence Allegation',
        client_id: clients[4].id,
        practice_key: 'criminal',
        case_type: 'domestic_violence',
        stage: 'discovery_investigation',
        filing_number: 'SM-2026-9921',
        metadata: {
          court: 'Seattle Municipal Court',
          charges: 'Assault 4 DV',
          custody_status: 'in_custody',
          arraignment_date: '2026-11-15',
          next_deadline: '2027-01-14',
          deadline_reason: '60 days from arraignment (Speedy trial in custody · CrR 3.3)',
        },
      },
      {
        title: 'State v. Mengistu – Superior Court Felony Class B',
        client_id: clients[2].id,
        practice_key: 'criminal',
        case_type: 'felony',
        stage: 'pretrial_motions',
        filing_number: '26-1-04912-3 SEA',
        metadata: {
          court: 'King County Superior Court',
          charges: 'VUCSA Possession Class B',
          custody_status: 'released',
        },
      },
      {
        title: 'State v. Girma – Vacation of Record & Firearm Rights',
        client_id: clients[6].id,
        practice_key: 'criminal',
        case_type: 'vacation_of_record',
        stage: 'plea_negotiations',
        filing_number: '20-1-01992-4',
        metadata: {
          court: 'Snohomish District Court',
          charges: 'Vacation of Non-Violent Record',
        },
      },

      // 3. BUSINESS & CORPORATE
      {
        title: 'Abebe Foods LLC – Operating Agreement & Formation',
        client_id: clients[0].id,
        practice_key: 'business',
        case_type: 'entity_formation',
        stage: 'drafting',
        filing_number: '604 123 456',
        metadata: {
          entity_name: 'Abebe Foods LLC',
          entity_type: 'LLC',
          state: 'WA',
          counterparty: 'Rainier Distributors',
        },
      },
      {
        title: 'Blue Nile Trading Corp – Commercial Lease Review',
        client_id: clients[3].id,
        practice_key: 'business',
        case_type: 'commercial_lease',
        stage: 'client_review',
        filing_number: '603 981 224',
        metadata: {
          entity_name: 'Blue Nile Trading Corp',
          entity_type: 'Corporation',
          state: 'WA',
          counterparty: 'Pike Place Properties LLC',
        },
      },
      {
        title: 'Habesha Tech Inc – Asset Purchase & Sale',
        client_id: clients[4].id,
        practice_key: 'business',
        case_type: 'asset_stock_purchase',
        stage: 'execution',
        filing_number: '602 119 443',
        metadata: {
          entity_name: 'Habesha Tech Inc',
          state: 'WA',
          counterparty: 'Cascade Cloud Ventures',
          deal_value: '$250,000',
        },
      },

      // 4. REAL ESTATE
      {
        title: '4521 Rainier Ave S – Residential Purchase & Sale',
        client_id: clients[1].id,
        practice_key: 'real_estate',
        case_type: 'residential_sale',
        stage: 'contract_review',
        filing_number: '12345-6789',
        metadata: {
          property_address: '4521 Rainier Ave S, Seattle, WA',
          role: 'buyer',
          escrow_company: 'Chicago Title',
          closing_date: '2026-12-18',
        },
      },
      {
        title: '1124 Pike St – Commercial Lease Negotiation',
        client_id: clients[5].id,
        practice_key: 'real_estate',
        case_type: 'commercial_sale_lease',
        stage: 'due_diligence',
        filing_number: '78120-0012',
        metadata: {
          property_address: '1124 Pike St, Suite 200, Seattle, WA',
          role: 'tenant',
          closing_date: '2027-01-15',
        },
      },
      {
        title: '890 Martin Luther King Way – Quiet Title & Boundary',
        client_id: clients[6].id,
        practice_key: 'real_estate',
        case_type: 'title_disputes',
        stage: 'contingencies',
        filing_number: '99012-3451',
        metadata: {
          property_address: '890 Martin Luther King Way S, Seattle, WA',
          role: 'seller',
        },
      },

      // 5. PERSONAL INJURY
      {
        title: 'Tesfaye v. State Farm – Auto Collision',
        client_id: clients[3].id,
        practice_key: 'personal_injury',
        case_type: 'auto_accident',
        stage: 'treatment',
        filing_number: '49-K221',
        metadata: {
          incident_date: '2026-10-02',
          at_fault_party: 'State Farm Insured',
          policy_limits: '$100k / $300k',
          next_deadline: '2029-10-02',
          deadline_reason: '3 years from accident date (Washington RCW 4.16.080(2))',
        },
      },
      {
        title: 'Wolde v. King County Metro – Pedestrian Accident',
        client_id: clients[4].id,
        practice_key: 'personal_injury',
        case_type: 'pedestrian_bicycle',
        stage: 'demand_sent',
        filing_number: 'KC-2026-0912',
        metadata: {
          incident_date: '2026-08-14',
          at_fault_party: 'King County Metro',
          policy_limits: '$1,000,000',
        },
      },

      // 6. IMMIGRATION LAW
      {
        title: 'Bonsa Aliko – I-485 Adjustment of Status',
        client_id: clients[0].id,
        practice_key: 'immigration',
        case_type: 'i485_adjustment',
        stage: 'biometrics',
        filing_number: 'IOE-0912345678',
        metadata: {
          a_number: 'A-123-456-789',
          priority_date: '2026-08-02',
          field_office: 'Seattle Field Office',
        },
      },
      {
        title: 'Sara Tadesse – N-400 Naturalization Petition',
        client_id: clients[3].id,
        practice_key: 'immigration',
        case_type: 'n400_citizenship',
        stage: 'interview',
        filing_number: 'IOE-0994821234',
        metadata: {
          a_number: 'A-987-654-321',
          priority_date: '2026-05-10',
          field_office: 'Seattle Field Office',
        },
      },

      // 7. ESTATE PLANNING & PROBATE
      {
        title: 'Estate of T. Wolde – Probate Administration',
        client_id: clients[4].id,
        practice_key: 'estate_planning',
        case_type: 'probate_administration',
        stage: 'design_meeting',
        filing_number: '26-4-01234-1 SEA',
        metadata: {
          decedent_name: 'Estate of T. Wolde',
          personal_rep: 'H. Wolde',
          estate_value: '$640,000',
          newspaper_notice_date: '2026-10-01',
          next_deadline: '2027-02-01',
          deadline_reason: '4 months from first publication of notice to creditors (RCW 11.40.051)',
        },
      },
      {
        title: 'Abebe – Comprehensive Living Trust Package',
        client_id: clients[0].id,
        practice_key: 'estate_planning',
        case_type: 'revocable_living_trust',
        stage: 'drafting',
        filing_number: 'EP-2026-0182',
        metadata: {
          personal_rep: 'Bonsa Aliko',
        },
      },

      // 8. EMPLOYMENT LAW
      {
        title: 'Tadesse v. Northwest Logistics – Retaliation & Whistleblower',
        client_id: clients[3].id,
        practice_key: 'employment',
        case_type: 'retaliation_whistleblower',
        stage: 'agency_charge',
        filing_number: '551-2026-01234',
        metadata: {
          employer_name: 'Northwest Logistics Inc.',
          claim_types: 'Disability Discrimination, Retaliation',
          adverse_date: '2026-09-15',
        },
      },
      {
        title: 'Girma v. Cascade Health – Disability Discrimination',
        client_id: clients[6].id,
        practice_key: 'employment',
        case_type: 'discrimination_harassment',
        stage: 'right_to_sue',
        filing_number: '551-2026-08819',
        metadata: {
          employer_name: 'Cascade Health System',
          claim_types: 'Failure to Accommodate, Wrongful Termination',
        },
      },
    ];

    let createdCount = 0;
    for (const c of casesToSeed) {
      let mat = await Matter.findOne({ where: { title: c.title } });
      if (!mat) {
        mat = await Matter.create({
          tenant_id: tenant.id,
          title: c.title,
          client_id: c.client_id,
          case_type: c.case_type,
          stage: c.stage,
          current_stage_key: c.stage,
          filing_number: c.filing_number,
          metadata: { ...c.metadata, practice_key: c.practice_key },
        });
        createdCount++;
      } else {
        // Update stage & metadata to ensure exact alignment
        await mat.update({
          stage: c.stage,
          current_stage_key: c.stage,
          filing_number: c.filing_number,
          metadata: { ...(mat.metadata || {}), ...c.metadata, practice_key: c.practice_key },
        });
      }

      if (leadEmp && mat) {
        await CaseAssignment.findOrCreate({
          where: { matter_id: mat.id, employee_id: leadEmp.id },
          defaults: {
            tenant_id: tenant.id,
            matter_id: mat.id,
            employee_id: leadEmp.id,
            assignment_role: 'ATTORNEY',
            status: 'ACTIVE',
          },
        });
      }
    }

    console.log(`[Seed] ✅ Seeded/updated ${casesToSeed.length} matters across all 8 practices (${createdCount} new created).`);
    return { success: true, count: casesToSeed.length, created: createdCount };
  } catch (err) {
    console.error('[Seed] Error seeding matters:', err);
    throw err;
  }
}

// Allow direct CLI execution
if (process.argv[1]?.replace(/\\/g, '/').endsWith('seed_all_practices.js')) {
  seedPracticeMatters()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
