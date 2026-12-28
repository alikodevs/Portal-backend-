export type PracticeArea = { id: string; key: string; enabled: boolean };
export type PracticeType = { id: string; practice_area_id: string; enabled: boolean };
export type PracticeMatter = {
  id: string;
  title?: string;
  matter_type_id?: string | null;
  case_type: string;
  client_id: string | null;
  stage: string | null;
  current_stage_key?: string | null;
};

const IMMIGRATION_CASE_TYPES = new Set([
  'GREEN_CARD',
  'CITIZENSHIP',
  'TPS',
  'ASYLUM',
  'OTHER_IMMIGRATION',
]);

const FAMILY_LAW_CASE_TYPES = new Set([
  'FAMILY_LAW',
  'DIVORCE',
  'CHILD_CUSTODY',
  'CHILD_SUPPORT',
  'ADOPTION',
]);

export function isPersonalInjuryMatter(matter: any): boolean {
  if (!matter) return false;
  const pk = String(
    matter.practice_key || matter.practice_area?.key || matter.practice_area || matter.area || ''
  ).toLowerCase();
  if (pk === 'personal_injury' || pk === 'injury' || pk.includes('injury')) return true;

  const ct = String(matter.case_type || '').toUpperCase();
  if (
    ['PERSONAL_INJURY', 'AUTO_ACCIDENT', 'MEDICAL_MALPRACTICE', 'WORK_INJURY', 'PREMISES_LIABILITY'].includes(ct) ||
    ct.includes('INJURY') ||
    ct.includes('ACCIDENT') ||
    ct.includes('MALPRACTICE')
  ) {
    return true;
  }

  if (matter.injury_details?.id || matter.injury_details?.injury_category) return true;

  const title = String(matter.title || '').toLowerCase();
  return (
    title.includes('injury') ||
    title.includes('accident') ||
    title.includes('transit') ||
    title.includes('slip') ||
    title.includes('fall') ||
    title.includes('surgical') ||
    title.includes('collision') ||
    title.includes('malpractice')
  );
}

export function matterBelongsToPractice(
  matter: PracticeMatter,
  area: PracticeArea,
  types: PracticeType[] = []
): boolean {
  const areaKey = (area.key || area.id || '').toLowerCase();
  const matterTitle = (matter.title || (matter as any)?.name || '').toLowerCase();
  const caseType = String(matter.case_type || '').toUpperCase();

  // 0. Direct practice_key match (authoritative if provided)
  const explicitPK = (matter as any).practice_key || (matter as any).metadata?.practice_key;
  if (explicitPK) {
    const normMatterPK = String(explicitPK).toLowerCase().replace(/_law$/, '').replace(/_defense$/, '');
    const normAreaKey = areaKey.replace(/_law$/, '').replace(/_defense$/, '');
    if (normMatterPK === normAreaKey) return true;
  }

  // 1. Authoritative: if matter_type_id matches a type whose practice_area_id matches area.id
  if (matter.matter_type_id && types.length > 0) {
    const matchingType = types.find((t) => t.id === matter.matter_type_id);
    if (matchingType) {
      if (matchingType.practice_area_id === area.id) return true;
    }
  }

  // 2. Strict Mutually Exclusive Categorization:

  // --- Family Law ---
  const isFamilyPractice = areaKey === 'family';
  const isFamilyMatter =
    FAMILY_LAW_CASE_TYPES.has(caseType) ||
    matterTitle.includes('divorce') ||
    matterTitle.includes('custody') ||
    matterTitle.includes('child support') ||
    matterTitle.includes('spousal') ||
    matterTitle.includes('adoption') ||
    matterTitle.includes('marriage dissolution');

  if (isFamilyMatter) {
    return isFamilyPractice;
  }

  // --- Personal Injury ---
  const isInjuryPractice = areaKey === 'personal_injury';
  const isInjuryMatter =
    caseType === 'PERSONAL_INJURY' ||
    matterTitle.includes('injury') ||
    matterTitle.includes('accident') ||
    matterTitle.includes('transit') ||
    matterTitle.includes('slip') ||
    matterTitle.includes('fall') ||
    matterTitle.includes('surgical') ||
    matterTitle.includes('collision') ||
    matterTitle.includes('malpractice');

  if (isInjuryMatter) {
    return isInjuryPractice;
  }

  // --- Immigration ---
  const isImmigrationPractice = areaKey === 'immigration';
  const isImmigrationMatter =
    IMMIGRATION_CASE_TYPES.has(caseType) ||
    caseType === 'FAMILY_PETITION' ||
    matterTitle.includes('green card') ||
    matterTitle.includes('citizenship') ||
    matterTitle.includes('naturalization') ||
    matterTitle.includes('asylum') ||
    matterTitle.includes('tps') ||
    matterTitle.includes('uscis') ||
    matterTitle.includes('i-130') ||
    matterTitle.includes('i-485') ||
    matterTitle.includes('n-400') ||
    matterTitle.includes('work permit') ||
    matterTitle.includes('eb-2') ||
    matterTitle.includes('alien');

  if (isImmigrationMatter) {
    return isImmigrationPractice;
  }

  // --- Criminal Defense ---
  const isCriminalPractice = areaKey === 'criminal';
  const isCriminalMatter =
    caseType === 'CRIMINAL_DEFENSE' ||
    matterTitle.includes('criminal') ||
    matterTitle.includes('felony') ||
    matterTitle.includes('misdemeanor') ||
    matterTitle.includes('dui') ||
    matterTitle.includes('dwi');

  if (isCriminalMatter) {
    return isCriminalPractice;
  }

  // --- Business & Corporate ---
  const isBusinessPractice = areaKey === 'business_corporate' || areaKey === 'business' || areaKey === 'corporate';
  const isBusinessMatter =
    caseType === 'BUSINESS_CORPORATE' ||
    matterTitle.includes('corporate') ||
    matterTitle.includes('llc') ||
    matterTitle.includes('incorporation') ||
    matterTitle.includes('business');

  if (isBusinessMatter) {
    return isBusinessPractice;
  }

  // --- Real Estate ---
  const isRealEstatePractice = areaKey === 'real_estate' || areaKey === 'realestate';
  const isRealEstateMatter =
    caseType === 'REAL_ESTATE' ||
    matterTitle.includes('real estate') ||
    matterTitle.includes('closing') ||
    matterTitle.includes('title') ||
    matterTitle.includes('property');

  if (isRealEstateMatter) {
    return isRealEstatePractice;
  }

  // --- Estate Planning ---
  const isEstatePractice = areaKey === 'estate_planning' || areaKey === 'estate';
  const isEstateMatter =
    caseType === 'ESTATE_PLANNING' ||
    matterTitle.includes('estate') ||
    matterTitle.includes('trust') ||
    matterTitle.includes('will') ||
    matterTitle.includes('probate');

  if (isEstateMatter) {
    return isEstatePractice;
  }

  // --- Employment Law ---
  const isEmploymentPractice = areaKey === 'employment_law' || areaKey === 'employment';
  const isEmploymentMatter =
    caseType === 'EMPLOYMENT_LAW' ||
    matterTitle.includes('employment') ||
    matterTitle.includes('labor') ||
    matterTitle.includes('severance') ||
    matterTitle.includes('wage');

  if (isEmploymentMatter) {
    return isEmploymentPractice;
  }

  return false;
}

export function practiceMatters<T extends PracticeMatter>(
  matters: T[],
  area: PracticeArea,
  types: PracticeType[]
) {
  return matters.filter((m) => matterBelongsToPractice(m, area, types));
}

export function isActivePracticeMatter(matter: PracticeMatter) {
  const stage = String(matter.stage || '').toUpperCase();
  const currentStage = String(matter.current_stage_key || '').toUpperCase();
  const status = String((matter as any).status || '').toUpperCase();
  return stage !== 'CLOSED' && currentStage !== 'CLOSED' && status !== 'CLOSED';
}

export function practiceCounts(matters: PracticeMatter[]) {
  return {
    total: matters.length,
    active: matters.filter(isActivePracticeMatter).length,
    closed: matters.filter((m) => !isActivePracticeMatter(m)).length,
    clients: new Set(matters.map((m) => m.client_id).filter(Boolean)).size,
  };
}

export function enabledPracticeTypes(area: PracticeArea, types: PracticeType[]) {
  return area.enabled ? types.filter((t) => t.enabled && t.practice_area_id === area.id) : [];
}
