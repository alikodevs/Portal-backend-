import sequelize from '../src/config/database.js';
import { Matter, MatterType, PracticeArea, Client } from '../src/models/index.js';

async function run() {
  console.log('[Migrate Case Types] Ensuring matters table supports all practice types...');
  await sequelize.query("ALTER TABLE matters MODIFY COLUMN case_type VARCHAR(100) NOT NULL DEFAULT 'NOT_SURE'");
  console.log('[Migrate Case Types] Altered matters.case_type to VARCHAR(100).');

  // Find all Family practice areas across tenants
  const familyAreas = await PracticeArea.findAll({
    where: { key: 'family' }
  });

  for (const fa of familyAreas) {
    let familyType = await MatterType.findOne({
      where: { practice_area_id: fa.id }
    });

    if (!familyType) {
      familyType = await MatterType.create({
        tenant_id: fa.tenant_id,
        practice_area_id: fa.id,
        key: 'family_divorce_custody',
        name: 'Divorce & Family Law',
        number_prefix: 'FAM',
        default_fee_model: 'flat',
        enabled: true,
      });
    }

    // Check if we already have family cases for this tenant
    const existingFamilyCases = await Matter.findAll({
      where: {
        tenant_id: fa.tenant_id,
        matter_type_id: familyType.id
      }
    });

    if (existingFamilyCases.length === 0) {
      // Find a client to link
      const client = await Client.findOne({ where: { tenant_id: fa.tenant_id } });

      await Matter.create({
        tenant_id: fa.tenant_id,
        client_id: client ? client.id : null,
        title: 'Aster & Dawit - Dissolution of Marriage & Custody',
        case_type: 'DIVORCE',
        stage: 'RETAINED',
        matter_type_id: familyType.id,
        current_stage_key: 'discovery_pleadings',
        assigned_staff_ids: [],
      });

      await Matter.create({
        tenant_id: fa.tenant_id,
        client_id: client ? client.id : null,
        title: 'Kassahun Tadesse - Child Custody & Support Agreement',
        case_type: 'CHILD_CUSTODY',
        stage: 'PREP',
        matter_type_id: familyType.id,
        current_stage_key: 'negotiation_settlement',
        assigned_staff_ids: [],
      });

      console.log(`[Migrate Case Types] Created 2 dedicated Family Law matters for tenant ${fa.tenant_id}.`);
    }
  }

  console.log('[Migrate Case Types] Migration complete!');
  process.exit(0);
}

run().catch((err) => {
  console.error('[Migrate Case Types] Error:', err);
  process.exit(1);
});
