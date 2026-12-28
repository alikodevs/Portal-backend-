// Legal Practice Suite - Application Constants

import { CaseType, DocumentType, AppointmentType, MatterStage } from "./types";

// Firm Information
export const FIRM_INFO = {
  name: "Practice Portal",
  shortName: "Practice Portal",
  tagline: "We help people and families throughout Washington and New York State.",
  description: "Practice Portal provides comprehensive legal matter management, client communications, and document workflows for car accidents, personal injury, medical malpractice, immigration, and family law.",
  locations: [
    {
      name: "Seattle Office",
      address: "5611 University Way NE, #100B",
      city: "Seattle",
      state: "WA",
      zip: "98105",
      phone: "(206) 953-2098",
      officePhone: "(206) 802-5090",
    },
  ],
  email: "contact@legalpracticeportal.com",
  barAssociations: [
    "Washington State Bar Association",
    "New York State Bar Association",
    "American Immigration Lawyers Association",
    "Washington State Association for Justice (Eagle Member)",
  ],
};

// Attorney Information
export const ATTORNEY_INFO = {
  name: "Managing Attorney",
  title: "Attorney at Law",
  credentials: "LL.M",
  bio: `The attorney has been in the legal profession since 2004. His first job after law school was teaching laws. He taught on various areas of laws for three years before he won full scholarship from the University Of San Francisco School of Law to do his second degree in law. He earned his Master's Degree in law (LL.M) in 2008. Prior to opening his own law firm, The attorney worked with various law offices.

The attorney is admitted to practice law in the states of Washington and New York. He is a member of the Washington State Bar Association, the New York State Bar Association, and the American Immigration Lawyers Association. He is also an Eagle Member of the Washington State Association for Justice.

His practice emphasizes on car accidents, personal injury, medical mistakes, immigration, and family laws.`,
  yearsExperience: new Date().getFullYear() - 2004,
};

// Common USCIS Forms
export const USCIS_FORMS = [
  {
    code: "I-130",
    name: "Petition for Alien Relative",
    description: "Used to establish the relationship between a U.S. citizen or permanent resident and an eligible relative.",
    pdfUrl: "https://www.uscis.gov/i-130",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-130instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: true,
    relatedCaseTypes: [CaseType.FAMILY_PETITION, CaseType.GREEN_CARD],
  },
  {
    code: "I-485",
    name: "Application to Register Permanent Residence",
    description: "Used to apply for lawful permanent resident status (Green Card) while in the United States.",
    pdfUrl: "https://www.uscis.gov/i-485",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-485instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: true,
    relatedCaseTypes: [CaseType.GREEN_CARD],
  },
  {
    code: "N-400",
    name: "Application for Naturalization",
    description: "Used to apply for U.S. citizenship (naturalization).",
    pdfUrl: "https://www.uscis.gov/n-400",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/n-400instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: true,
    relatedCaseTypes: [CaseType.CITIZENSHIP],
  },
  {
    code: "I-821",
    name: "Application for Temporary Protected Status",
    description: "Used to apply for Temporary Protected Status (TPS) or re-register for TPS.",
    pdfUrl: "https://www.uscis.gov/i-821",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-821instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: false,
    relatedCaseTypes: [CaseType.TPS],
  },
  {
    code: "I-765",
    name: "Application for Employment Authorization",
    description: "Used to request an Employment Authorization Document (EAD).",
    pdfUrl: "https://www.uscis.gov/i-765",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-765instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: true,
    relatedCaseTypes: [CaseType.GREEN_CARD, CaseType.TPS, CaseType.ASYLUM],
  },
  {
    code: "I-131",
    name: "Application for Travel Document",
    description: "Used to apply for a travel document, including Advance Parole.",
    pdfUrl: "https://www.uscis.gov/i-131",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-131instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: true,
    relatedCaseTypes: [CaseType.GREEN_CARD, CaseType.TPS, CaseType.ASYLUM],
  },
  {
    code: "I-140",
    name: "Immigrant Petition for Alien Workers",
    description: "Used by employers to petition for foreign workers seeking permanent residence based on employment.",
    pdfUrl: "https://www.uscis.gov/i-140",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-140instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: false,
    relatedCaseTypes: [CaseType.GREEN_CARD],
  },
  {
    code: "I-864",
    name: "Affidavit of Support Under Section 213A",
    description: "Used by a sponsor to show they have sufficient income to support the intending immigrant.",
    pdfUrl: "https://www.uscis.gov/i-864",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-864instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: false,
    relatedCaseTypes: [CaseType.GREEN_CARD, CaseType.FAMILY_PETITION],
  },
  {
    code: "I-589",
    name: "Application for Asylum and for Withholding of Removal",
    description: "Used to apply for asylum in the United States and for withholding of removal.",
    pdfUrl: "https://www.uscis.gov/i-589",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-589instr.pdf",
    filingFeeUrl: "https://www.uscis.gov/forms/filing-fees",
    onlineFilingAvailable: false,
    relatedCaseTypes: [CaseType.ASYLUM],
  },
];

// Document checklists by case type
export const DOCUMENT_CHECKLISTS: Record<CaseType, DocumentType[]> = {
  [CaseType.GREEN_CARD]: [
    DocumentType.PASSPORT,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.MARRIAGE_CERTIFICATE,
    DocumentType.I94,
    DocumentType.VISA_PAGE,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.EMPLOYMENT_RECORDS,
    DocumentType.PHOTOS,
  ],
  [CaseType.CITIZENSHIP]: [
    DocumentType.PASSPORT,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.MARRIAGE_CERTIFICATE,
    DocumentType.IMMIGRATION_NOTICE,
    DocumentType.PHOTOS,
    DocumentType.EMPLOYMENT_RECORDS,
  ],
  [CaseType.TPS]: [
    DocumentType.PASSPORT,
    DocumentType.NATIONAL_ID,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.I94,
    DocumentType.PHOTOS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.FAMILY_PETITION]: [
    DocumentType.PASSPORT,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.MARRIAGE_CERTIFICATE,
    DocumentType.PHOTOS,
    DocumentType.AFFIDAVITS,
    DocumentType.FINANCIAL_DOCUMENTS,
  ],
  [CaseType.PERSONAL_INJURY]: [
    DocumentType.NATIONAL_ID,
    DocumentType.MEDICAL_RECORDS,
    DocumentType.POLICE_REPORTS,
    DocumentType.PHOTOS,
    DocumentType.EVIDENCE_SUPPORTING,
    DocumentType.COURT_DOCUMENTS,
  ],
  [CaseType.ASYLUM]: [
    DocumentType.PASSPORT,
    DocumentType.NATIONAL_ID,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.PHOTOS,
    DocumentType.EVIDENCE_SUPPORTING,
    DocumentType.AFFIDAVITS,
    DocumentType.POLICE_REPORTS,
  ],
  [CaseType.OTHER_IMMIGRATION]: [
    DocumentType.PASSPORT,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.NATIONAL_ID,
    DocumentType.I94,
    DocumentType.VISA_PAGE,
    DocumentType.PHOTOS,
  ],
  [CaseType.DIVORCE]: [
    DocumentType.MARRIAGE_CERTIFICATE,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.CHILD_CUSTODY]: [
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.CHILD_SUPPORT]: [
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EMPLOYMENT_RECORDS,
  ],
  [CaseType.ADOPTION]: [
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.MARRIAGE_CERTIFICATE,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.POLICE_REPORTS,
    DocumentType.PHOTOS,
  ],
  [CaseType.FAMILY_LAW]: [
    DocumentType.COURT_DOCUMENTS,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.CRIMINAL_DEFENSE]: [
    DocumentType.POLICE_REPORTS,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.BUSINESS_CORPORATE]: [
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.EMPLOYMENT_RECORDS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.REAL_ESTATE]: [
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
    DocumentType.COURT_DOCUMENTS,
  ],
  [CaseType.ESTATE_PLANNING]: [
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.EMPLOYMENT_LAW]: [
    DocumentType.EMPLOYMENT_RECORDS,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
  ],
  [CaseType.GENERAL_LEGAL]: [
    DocumentType.NATIONAL_ID,
    DocumentType.COURT_DOCUMENTS,
    DocumentType.EVIDENCE_SUPPORTING,
    DocumentType.FINANCIAL_DOCUMENTS,
    DocumentType.OTHER,
  ],
  [CaseType.NOT_SURE]: [
    DocumentType.PASSPORT,
    DocumentType.NATIONAL_ID,
    DocumentType.BIRTH_CERTIFICATE,
  ],
};

// Intake wizard steps by case type
export const INTAKE_STEPS = {
  common: [
    { key: "personal", title: "Personal Information", description: "Basic contact and identity details" },
    { key: "caseType", title: "Case Type", description: "Select your application type" },
  ],
  [CaseType.GREEN_CARD]: [
    { key: "immigration", title: "Immigration History", description: "Your entry and immigration status" },
    { key: "employment", title: "Employment", description: "Current and past employment" },
    { key: "family", title: "Family Details", description: "Spouse and dependent information" },
  ],
  [CaseType.CITIZENSHIP]: [
    { key: "residency", title: "Residency", description: "Your residence history" },
    { key: "travel", title: "Travel History", description: "Trips outside the U.S." },
    { key: "background", title: "Background", description: "Background and eligibility" },
  ],
  [CaseType.TPS]: [
    { key: "nationality", title: "Nationality", description: "Country of nationality" },
    { key: "presence", title: "Continuous Presence", description: "Proof of continuous presence" },
    { key: "eligibility", title: "Eligibility", description: "TPS eligibility criteria" },
  ],
  [CaseType.FAMILY_PETITION]: [
    { key: "petitioner", title: "Petitioner Details", description: "Information about the U.S. citizen or LPR" },
    { key: "beneficiary", title: "Beneficiary Details", description: "Information about the relative" },
    { key: "relationship", title: "Relationship", description: "Proof of relationship" },
  ],
  [CaseType.PERSONAL_INJURY]: [
    { key: "incident", title: "Incident Details", description: "What happened and when" },
    { key: "injuries", title: "Injuries", description: "Description of injuries" },
    { key: "medical", title: "Medical Treatment", description: "Treatment received" },
    { key: "insurance", title: "Insurance", description: "Insurance information" },
  ],
  [CaseType.ASYLUM]: [
    { key: "country", title: "Country of Origin", description: "Your home country and conditions" },
    { key: "persecution", title: "Persecution Details", description: "Description of persecution faced" },
    { key: "entry", title: "Entry to U.S.", description: "How and when you entered" },
    { key: "evidence", title: "Supporting Evidence", description: "Documents supporting your claim" },
  ],
  [CaseType.OTHER_IMMIGRATION]: [
    { key: "application", title: "Application Type", description: "Describe your immigration need" },
    { key: "history", title: "Immigration History", description: "Your immigration background" },
    { key: "purpose", title: "Purpose", description: "Why you need this benefit" },
  ],
  final: [
    { key: "documents", title: "Documents", description: "Upload required documents" },
    { key: "review", title: "Review & Submit", description: "Review your application" },
  ],
};

// Case stage progression
export const STAGE_PROGRESSION: MatterStage[] = [
  MatterStage.INTAKE,
  MatterStage.CONSULT_DONE,
  MatterStage.RETAINED,
  MatterStage.DOCS_PENDING,
  MatterStage.DOCS_COMPLETE,
  MatterStage.PREP,
  MatterStage.REVIEW,
  MatterStage.FILED,
  MatterStage.DECISION,
  MatterStage.CLOSED,
];

// Client-visible stages (subset for timeline)
export const CLIENT_VISIBLE_STAGES: MatterStage[] = [
  MatterStage.INTAKE,
  MatterStage.CONSULT_DONE,
  MatterStage.RETAINED,
  MatterStage.DOCS_COMPLETE,
  MatterStage.FILED,
  MatterStage.DECISION,
  MatterStage.CLOSED,
];

// Practice areas for public website - matches Practice Portal services
export const PRACTICE_AREAS = [
  {
    id: "personal-injury",
    title: "Personal Injury Claims",
    description: "Accidents happen every day. If your accident and resulting injuries were caused by the negligence of another person, you may be entitled to compensation.",
    icon: "Car",
    caseTypes: [CaseType.PERSONAL_INJURY],
    services: [
      "Auto Accidents",
      "Medical Mistakes",
      "Work Injury or Occupational Disease",
      "Slip and Fall",
      "Product Liability",
      "Assault Claims",
    ],
  },
  {
    id: "immigration",
    title: "Immigration",
    description: "Our practice provides immigration services ranging from preparing petitions or applications to defending those who are in deportation proceedings.",
    icon: "Globe",
    caseTypes: [CaseType.GREEN_CARD, CaseType.ASYLUM, CaseType.OTHER_IMMIGRATION],
    services: [
      "Family based immigration: child, son, daughter, spouse, fiancé, parents & siblings",
      "Employment based immigration",
      "Immigration through adoption: The Hague process, the orphan process",
      "Asylum applicants: helping in organizing applications",
      "Change of status: Green Card to Citizenship, Asylee/Refugee to Green Card",
      "Investment based immigration: Immigrant visa program",
      "Replacement requests for lost or stolen immigration documents",
    ],
  },
  {
    id: "family",
    title: "Family Laws",
    description: "We provide family law services in the areas of divorce, paternity, custody and child support issues.",
    icon: "Users",
    caseTypes: [CaseType.FAMILY_PETITION],
    services: [
      "Divorce proceedings",
      "Paternity cases",
      "Child custody",
      "Child support issues",
    ],
  },
];

// FAQ Items
export const FAQ_ITEMS = [
  {
    category: "General",
    question: "How do I schedule a consultation?",
    answer: "You can schedule a consultation by clicking the 'Book Consultation' button on our website or by calling our office at (206) 953-2098. We serve clients in Washington and New York State.",
  },
  {
    category: "General",
    question: "What areas do you practice in?",
    answer: "We provide full-fledged Practice Portalon car accidents, personal injury, medical mistakes, immigration, and family laws. Our offices are located in Seattle, and we serve clients throughout Washington and New York State.",
  },
  {
    category: "Personal Injury",
    question: "What rights do I have after a car accident?",
    answer: "If your accident and resulting injuries were caused by the negligence of another person, you may be entitled to compensation for your pain, suffering, and losses including medical bills and lost wages.",
  },
  {
    category: "Personal Injury",
    question: "What if I was injured due to medical malpractice?",
    answer: "If you have been injured by medical malpractice, we can help you determine whether you have a valid claim, whether you are entitled to compensation, and what you can do to hold a negligent doctor, nurse, or hospital responsible.",
  },
  {
    category: "Personal Injury",
    question: "What if I got injured at work?",
    answer: "If you get injured while at work or acquired occupational disease because of the nature of your job, you are entitled for compensation no matter who is at fault. We make the process easier for you and let you focus on your recovery.",
  },
  {
    category: "Immigration",
    question: "What immigration services do you offer?",
    answer: "We offer family based immigration, employment based immigration, immigration through adoption, asylum applications, change of status (Green Card to Citizenship, Asylee/Refugee to Green Card), investment based immigration, and document replacement requests.",
  },
  {
    category: "Immigration",
    question: "Can you help with asylum applications?",
    answer: "Yes, we help asylum applicants with organizing their applications and provide full representation throughout the asylum process.",
  },
  {
    category: "Family Law",
    question: "What family law services do you provide?",
    answer: "We provide family law services in the areas of divorce, paternity, custody and child support issues.",
  },
  {
    category: "Documents",
    question: "How do I upload documents securely?",
    answer: "Log into your client portal and navigate to the Documents section. Select the document type from the dropdown and upload your files. All uploads are encrypted and secure.",
  },
];

// Legal disclaimers
export const DISCLAIMERS = {
  general: "This portal and its contents do not constitute legal advice. For legal advice specific to your situation, please consult directly with your attorney.",
  caseStatus: "Case status shown reflects firm progress and internal tracking, not official government decision systems. For official status, check USCIS Case Status online.",
  documents: "Do not upload unnecessary sensitive information unless specifically requested by our team. All documents are stored securely and encrypted.",
  noGuarantee: "Past results do not guarantee future outcomes. Every case is unique and results depend on the specific facts and applicable law.",
};

// Navigation structure
export const PUBLIC_NAV = [
  { label: "Home", path: "/" },
  { label: "About", path: "/about" },
  { label: "Services", path: "/practice-areas" },
  { label: "FAQ", path: "/faq" },
  { label: "Contact", path: "/contact" },
];

export const CLIENT_NAV = [
  { label: "Dashboard", path: "/client", icon: "LayoutDashboard" },
  { label: "Intake", path: "/client/intake", icon: "ClipboardList" },
  { label: "Documents", path: "/client/documents", icon: "FileText" },
  { label: "Appointments", path: "/client/appointments", icon: "Calendar" },
  { label: "Payments", path: "/client/payments", icon: "CreditCard" },
  { label: "Messages", path: "/client/messages", icon: "MessageSquare" },
  { label: "Case Status", path: "/client/status", icon: "Activity" },
];

export const STAFF_NAV = [
  { label: "Dashboard", path: "/app", icon: "LayoutDashboard" },
  { label: "Leads", path: "/app/leads", icon: "UserPlus" },
  { label: "Matters", path: "/app/matters", icon: "Briefcase" },
  { label: "Tasks", path: "/app/tasks", icon: "CheckSquare" },
  { label: "Documents", path: "/app/documents", icon: "FileText" },
  { label: "Calendar", path: "/app/calendar", icon: "Calendar" },
  { label: "Billing", path: "/app/billing", icon: "DollarSign" },
  { label: "USCIS Forms", path: "/app/uscis-forms", icon: "FileCheck" },
  { label: "Reports", path: "/app/reports", icon: "BarChart3" },
  { label: "Settings", path: "/app/settings", icon: "Settings" },
];

export const SUPER_ADMIN_NAV = [
  { label: "Dashboard", path: "/superadmin", icon: "LayoutDashboard" },
  { label: "Tenants", path: "/superadmin/tenants", icon: "Building" },
  { label: "Plans", path: "/superadmin/plans", icon: "Package" },
  { label: "Forms Library", path: "/superadmin/forms-library", icon: "FileCheck" },
  { label: "Audit Logs", path: "/superadmin/audit", icon: "ScrollText" },
  { label: "System Health", path: "/superadmin/system-health", icon: "Activity" },
];
