import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";

interface Props {
  stepKey: string;
  formData: Record<string, any>;
  updateField: (field: string, value: any) => void;
}

export const GENERAL_LEGAL_CATEGORIES = [
  { value: "family_law", label: "Family Law & Domestic Relations" },
  { value: "business_contract", label: "Business, Corporate & Contracts" },
  { value: "civil_litigation", label: "Civil Litigation & Disputes" },
  { value: "real_estate", label: "Real Estate & Property" },
  { value: "employment_labor", label: "Employment & Labor Matters" },
  { value: "criminal_traffic", label: "Criminal Defense & Traffic" },
  { value: "estate_planning", label: "Estate Planning, Wills & Probate" },
  { value: "other_general", label: "Other General Legal Inquiry" },
];

const DOCUMENT_CHECKLIST_OPTIONS = [
  { id: "contracts", label: "Signed Contracts or Agreements" },
  { id: "notices", label: "Court Summons, Letters, or Legal Notices" },
  { id: "communications", label: "Emails, Letters, or Text Messages" },
  { id: "financial", label: "Invoices, Receipts, or Financial Statements" },
  { id: "official_reports", label: "Police or Official Incident Reports" },
  { id: "evidence_media", label: "Photos, Videos, or Recordings" },
  { id: "other_docs", label: "Other Supporting Documents" },
];

export function GeneralIntakeStep({ stepKey, formData, updateField }: Props) {
  const toggleDoc = (docId: string) => {
    const current: string[] = Array.isArray(formData.availableDocuments)
      ? formData.availableDocuments
      : [];
    if (current.includes(docId)) {
      updateField("availableDocuments", current.filter((id) => id !== docId));
    } else {
      updateField("availableDocuments", [...current, docId]);
    }
  };

  if (stepKey === "general_matter") {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Label className="font-medium text-foreground">Legal Matter Category *</Label>
          <Select
            value={formData.generalCategory || ""}
            onValueChange={(v) => updateField("generalCategory", v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select primary practice/issue area" />
            </SelectTrigger>
            <SelectContent className="bg-popover">
              {GENERAL_LEGAL_CATEGORIES.map((cat) => (
                <SelectItem key={cat.value} value={cat.value}>
                  {cat.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label className="font-medium text-foreground">Description of Your Legal Issue *</Label>
          <Textarea
            value={formData.generalDescription || ""}
            onChange={(e) => updateField("generalDescription", e.target.value)}
            placeholder="Please describe what happened, the nature of the dispute or legal assistance you need, and any key background facts..."
            rows={5}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label className="font-medium text-foreground">Jurisdiction / Location (City, State)</Label>
            <Input
              value={formData.issueLocation || ""}
              onChange={(e) => updateField("issueLocation", e.target.value)}
              placeholder="e.g. Dallas, TX or Arlington, VA"
            />
          </div>
          <div className="space-y-2">
            <Label className="font-medium text-foreground">Date When the Issue/Event Occurred</Label>
            <Input
              type="date"
              value={formData.incidentDate || ""}
              onChange={(e) => updateField("incidentDate", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="font-medium text-foreground">Are there any urgent deadlines or court dates?</Label>
          <RadioGroup
            value={formData.hasUrgentDeadline || "no"}
            onValueChange={(v) => updateField("hasUrgentDeadline", v)}
            className="flex gap-6 mt-1"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="no" id="deadline-no" />
              <Label htmlFor="deadline-no">No urgent deadlines</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="yes" id="deadline-yes" />
              <Label htmlFor="deadline-yes">Yes, upcoming deadline/hearing</Label>
            </div>
          </RadioGroup>
        </div>

        {formData.hasUrgentDeadline === "yes" && (
          <div className="grid gap-4 sm:grid-cols-2 p-3.5 bg-muted/40 border border-border rounded-lg">
            <div className="space-y-2">
              <Label className="font-medium text-foreground">Deadline / Hearing Date</Label>
              <Input
                type="date"
                value={formData.deadlineDate || ""}
                onChange={(e) => updateField("deadlineDate", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="font-medium text-foreground">Deadline Details</Label>
              <Input
                value={formData.deadlineDetails || ""}
                onChange={(e) => updateField("deadlineDetails", e.target.value)}
                placeholder="e.g. 30-day response window, hearing date"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (stepKey === "parties") {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Label className="font-medium text-foreground">Other Parties Involved</Label>
          <Textarea
            value={formData.involvedParties || ""}
            onChange={(e) => updateField("involvedParties", e.target.value)}
            placeholder="Names of other individuals, companies, landlords, employers, or opposing parties..."
            rows={3}
          />
        </div>

        <div className="space-y-2">
          <Label className="font-medium text-foreground">Have you previously worked with an attorney on this issue?</Label>
          <RadioGroup
            value={formData.hasPriorAttorney || "no"}
            onValueChange={(v) => updateField("hasPriorAttorney", v)}
            className="flex gap-6 mt-1"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="no" id="prior-attorney-no" />
              <Label htmlFor="prior-attorney-no">No</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="yes" id="prior-attorney-yes" />
              <Label htmlFor="prior-attorney-yes">Yes</Label>
            </div>
          </RadioGroup>
        </div>

        {formData.hasPriorAttorney === "yes" && (
          <div className="space-y-2 p-3.5 bg-muted/40 border border-border rounded-lg">
            <Label className="font-medium text-foreground">Prior Attorney / Firm Name & Status</Label>
            <Input
              value={formData.priorAttorneyDetails || ""}
              onChange={(e) => updateField("priorAttorneyDetails", e.target.value)}
              placeholder="e.g. Attorney John Smith, representation ended last month"
            />
          </div>
        )}

        <div className="space-y-2">
          <Label className="font-medium text-foreground">Has a lawsuit or formal legal notice already been filed?</Label>
          <RadioGroup
            value={formData.hasFormalFiling || "no"}
            onValueChange={(v) => updateField("hasFormalFiling", v)}
            className="flex gap-6 mt-1"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="no" id="filing-no" />
              <Label htmlFor="filing-no">No formal action filed yet</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="yes" id="filing-yes" />
              <Label htmlFor="filing-yes">Yes, court case or notice filed</Label>
            </div>
          </RadioGroup>
        </div>

        {formData.hasFormalFiling === "yes" && (
          <div className="grid gap-4 sm:grid-cols-2 p-3.5 bg-muted/40 border border-border rounded-lg">
            <div className="space-y-2">
              <Label className="font-medium text-foreground">Court / Agency Name</Label>
              <Input
                value={formData.courtName || ""}
                onChange={(e) => updateField("courtName", e.target.value)}
                placeholder="e.g. Miami-Dade County Circuit Court"
              />
            </div>
            <div className="space-y-2">
              <Label className="font-medium text-foreground">Case / Docket Number (if known)</Label>
              <Input
                value={formData.caseNumber || ""}
                onChange={(e) => updateField("caseNumber", e.target.value)}
                placeholder="e.g. 2026-CA-001234"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (stepKey === "documents_goals") {
    const selectedDocs: string[] = Array.isArray(formData.availableDocuments)
      ? formData.availableDocuments
      : [];

    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Label className="font-medium text-foreground">What outcome or resolution are you seeking? *</Label>
          <Textarea
            value={formData.desiredOutcome || ""}
            onChange={(e) => updateField("desiredOutcome", e.target.value)}
            placeholder="Tell us what you hope to achieve (e.g. Negotiate a settlement, review contract, defend against claim, seek financial recovery, obtain legal counsel)..."
            rows={3}
          />
        </div>

        <div className="space-y-3">
          <Label className="font-medium text-foreground">Relevant Documents You Possess</Label>
          <p className="text-xs text-muted-foreground">Select any documents you currently have available for the attorney to review:</p>
          <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
            {DOCUMENT_CHECKLIST_OPTIONS.map((item) => (
              <label
                key={item.id}
                className="flex items-center space-x-2.5 p-2.5 rounded-md border border-border/70 hover:bg-muted/40 cursor-pointer transition text-sm"
              >
                <Checkbox
                  checked={selectedDocs.includes(item.id)}
                  onCheckedChange={() => toggleDoc(item.id)}
                />
                <span className="text-foreground text-xs font-medium">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <Label className="font-medium text-foreground">Any additional information or questions for your legal team?</Label>
          <Textarea
            value={formData.additionalInfo || ""}
            onChange={(e) => updateField("additionalInfo", e.target.value)}
            placeholder="Any specific questions, scheduling preferences, or other facts..."
            rows={3}
          />
        </div>
      </div>
    );
  }

  return null;
}

