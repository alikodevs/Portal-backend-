import { useMemo, useState } from "react";
import { Check, Upload, Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Tables } from "@/types/database";
import { documentService } from "@/services";
import {
  INJURY_CATEGORIES,
  INJURY_CATEGORY_LIST,
  InjuryCategoryKey,
  ChecklistItem,
} from "@/lib/injuryCategories";

interface InjuryDocumentChecklistProps {
  profile: Tables<"clients">;
  documents: Tables<"documents">[] | undefined;
  onUploaded: () => void;
}

/**
 * Category-specific document checklist for personal-injury clients.
 * Each row shows a required document and (when uploaded) its status.
 */
export const InjuryDocumentChecklist = ({
  profile,
  documents,
  onUploaded,
}: InjuryDocumentChecklistProps) => {
  const { toast } = useToast();
  const [activeCategory, setActiveCategory] = useState<InjuryCategoryKey>("AUTO_ACCIDENT");
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});

  const category = INJURY_CATEGORIES[activeCategory];

  // Map uploaded docs by their checklist tag (stored in document_type_other_text as `${categoryKey}:${itemKey}`)
  const uploadedByKey = useMemo(() => {
    const map: Record<string, Tables<"documents">> = {};
    (documents || []).forEach((d) => {
      const tag = d.document_type_other_text || "";
      const parts = tag.split("::");
      if (parts.length >= 2) {
        map[`${parts[0]}:${parts[1]}`] = d;
      }
    });
    return map;
  }, [documents]);

  const handleUpload = async (item: ChecklistItem, file: File) => {
    setUploadingKey(item.key);
    try {
      const fakeUrl = `/uploads/${profile.tenant_id}/${profile.id}/${Date.now()}_${file.name}`;
      const description = descriptions[item.key]?.trim();
      const otherText = `${category.key}::${item.key}${description ? `::${description}` : ""}`;

      await documentService.createDocument({
        client_id: profile.id,
        tenant_id: profile.tenant_id,
        file_name: file.name,
        file_url: fakeUrl,
        document_type: item.documentType as any,
        document_type_other_text: otherText,
        mime_type: file.type,
        uploaded_by: "CLIENT",
        status: "PENDING",
      });

      toast({ title: "Document uploaded", description: item.label });
      setDescriptions((d) => ({ ...d, [item.key]: "" }));
      onUploaded();
    } catch (err: any) {
      console.error("Upload error:", err);
      toast({
        title: "Upload failed",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setUploadingKey(null);
    }
  };

  const completedCount = category.checklist.filter(
    (i) => uploadedByKey[`${category.key}:${i.key}`],
  ).length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="text-xl">Personal Injury Document Checklist</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Select your injury type to view required evidence and upload documentation.
            </p>
          </div>
          <Badge variant="outline" className="self-start sm:self-auto">
            {completedCount} / {category.checklist.length} Uploaded
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <Tabs
          value={activeCategory}
          onValueChange={(v) => setActiveCategory(v as InjuryCategoryKey)}
        >
          <TabsList className="grid grid-cols-2 md:grid-cols-4 w-full">
            {INJURY_CATEGORY_LIST.map((c) => (
              <TabsTrigger key={c.key} value={c.key} className="text-xs sm:text-sm">
                {c.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {INJURY_CATEGORY_LIST.map((cat) => (
            <TabsContent key={cat.key} value={cat.key} className="space-y-4 pt-4">
              <p className="text-sm text-muted-foreground">{cat.description}</p>
              <div className="space-y-3">
                {cat.checklist.map((item) => {
                  const uploaded = uploadedByKey[`${cat.key}:${item.key}`];
                  const isUploading = uploadingKey === item.key;

                  return (
                    <div
                      key={item.key}
                      className="border rounded-lg p-4 bg-card hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            {uploaded ? (
                              <Check className="h-4 w-4 text-green-600 shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                            <span className="font-medium text-sm">{item.label}</span>
                            {item.required && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                Required
                              </Badge>
                            )}
                            {uploaded && (
                              <Badge
                                variant={
                                  uploaded.status === "APPROVED"
                                    ? "default"
                                    : uploaded.status === "NEEDS_REVISION"
                                      ? "destructive"
                                      : "outline"
                                }
                                className="text-[10px] px-1.5 py-0"
                              >
                                {uploaded.status}
                              </Badge>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-xs text-muted-foreground">{item.description}</p>
                          )}
                          {uploaded && (
                            <p className="text-xs text-muted-foreground pt-1">
                              Uploaded file: <span className="font-mono">{uploaded.file_name}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:shrink-0">
                          <Input
                            placeholder="Optional note / provider"
                            value={descriptions[item.key] || ""}
                            onChange={(e) =>
                              setDescriptions((d) => ({ ...d, [item.key]: e.target.value }))
                            }
                            className="h-8 text-xs sm:w-44"
                            disabled={isUploading}
                          />
                          <Label
                            htmlFor={`upload-${cat.key}-${item.key}`}
                            className="cursor-pointer"
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant={uploaded ? "outline" : "default"}
                              disabled={isUploading}
                              className="w-full sm:w-auto pointer-events-none"
                            >
                              {isUploading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                              ) : (
                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                              )}
                              {uploaded ? "Replace" : "Upload"}
                            </Button>
                          </Label>
                          <input
                            id={`upload-${cat.key}-${item.key}`}
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUpload(item, file);
                              e.target.value = "";
                            }}
                            disabled={isUploading}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
};

export default InjuryDocumentChecklist;
