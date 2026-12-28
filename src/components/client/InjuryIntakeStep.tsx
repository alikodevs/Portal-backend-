import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  INJURY_CATEGORIES,
  INJURY_CATEGORY_LIST,
  InjuryCategoryKey,
  IntakeQuestion,
} from "@/lib/injuryCategories";

interface InjuryIntakeStepProps {
  formData: Record<string, any>;
  updateField: (field: string, value: any) => void;
}

/**
 * Injury-specific intake step. The category selector at the top swaps out
 * the dynamic question list below.
 */
export const InjuryIntakeStep = ({ formData, updateField }: InjuryIntakeStepProps) => {
  const categoryKey: InjuryCategoryKey = formData.injuryCategory || "AUTO_ACCIDENT";
  const category = INJURY_CATEGORIES[categoryKey];

  const renderQuestion = (q: IntakeQuestion) => {
    const fieldKey = `injury_${categoryKey}_${q.key}`;
    const value = formData[fieldKey] ?? "";
    switch (q.type) {
      case "text":
        return (
          <Input
            value={value}
            onChange={(e) => updateField(fieldKey, e.target.value)}
            placeholder={q.placeholder}
          />
        );
      case "textarea":
        return (
          <Textarea
            value={value}
            onChange={(e) => updateField(fieldKey, e.target.value)}
            placeholder={q.placeholder}
            rows={q.rows ?? 3}
          />
        );
      case "date":
        return (
          <Input
            type="date"
            value={value}
            onChange={(e) => updateField(fieldKey, e.target.value)}
          />
        );
      case "yesno":
        return (
          <RadioGroup
            value={value}
            onValueChange={(v) => updateField(fieldKey, v)}
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="yes" id={`${fieldKey}-yes`} />
              <Label htmlFor={`${fieldKey}-yes`}>Yes</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="no" id={`${fieldKey}-no`} />
              <Label htmlFor={`${fieldKey}-no`}>No</Label>
            </div>
          </RadioGroup>
        );
    }
  };

  return (
    <>
      <div className="space-y-2">
        <Label>Injury Category *</Label>
        <Select
          value={categoryKey}
          onValueChange={(v) => updateField("injuryCategory", v)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-popover">
            {INJURY_CATEGORY_LIST.map((c) => (
              <SelectItem key={c.key} value={c.key}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{category.description}</p>
      </div>

      <div className="space-y-4 pt-2 border-t">
        {category.intakeQuestions.map((q) => (
          <div key={q.key} className="space-y-2">
            <Label>{q.label}</Label>
            {renderQuestion(q)}
          </div>
        ))}
      </div>
    </>
  );
};
