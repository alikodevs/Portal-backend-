import { Link, useNavigate } from "react-router-dom";
import { Scale, LogOut, Activity, CheckCircle2, Circle, Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientMatters } from "@/hooks/useClientData";
import { matterStageLabels, caseTypeLabels } from "@/lib/types";
import { DISCLAIMERS } from "@/lib/constants";

// Define the progression order
const stageOrder = [
  "INTAKE",
  "CONSULT_DONE",
  "RETAINED",
  "DOCS_PENDING",
  "DOCS_COMPLETE",
  "PREP",
  "REVIEW",
  "FILED",
  "DECISION",
  "CLOSED",
];

const stageDescriptions: Record<string, string> = {
  INTAKE: "We're gathering your initial information",
  CONSULT_DONE: "Consultation completed, reviewing your case",
  RETAINED: "You've retained our services, case initiated",
  DOCS_PENDING: "Waiting for required documents",
  DOCS_COMPLETE: "All documents received and verified",
  PREP: "Preparing your application package",
  REVIEW: "Final review of your application",
  FILED: "Application submitted to USCIS",
  DECISION: "Waiting for USCIS decision",
  CLOSED: "Case closed",
};

const ClientStatusPage = () => {
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: matters, isLoading: mattersLoading } = useClientMatters();

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    navigate("/login");
    return null;
  }

  const currentMatter = matters?.[0];
  const currentStageIndex = currentMatter?.stage 
    ? stageOrder.indexOf(currentMatter.stage) 
    : -1;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/client" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Case Status</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {profile?.full_name}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container max-w-3xl py-8">
        <Button variant="ghost" className="mb-4" onClick={() => navigate("/client")}>
          <ArrowLeft className="h-4 w-4 mr-2" />Back to Dashboard
        </Button>

        {mattersLoading ? (
          <div className="text-center py-12">
            <Loader2 className="h-8 w-8 animate-spin mx-auto" />
          </div>
        ) : !currentMatter ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <h2 className="text-xl font-semibold mb-2">No Active Case</h2>
              <p className="text-muted-foreground mb-6">
                You don't have an active case yet. Schedule a consultation to get started.
              </p>
              <Button variant="hero" onClick={() => navigate("/book")}>
                Schedule Consultation
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Case Summary */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>{currentMatter.title}</span>
                  <Badge variant="default">
                    {caseTypeLabels[currentMatter.case_type as keyof typeof caseTypeLabels]}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-4">
                  Current Status: <strong className="text-accent">
                    {matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels]}
                  </strong>
                </p>
                {currentMatter.stage && stageDescriptions[currentMatter.stage] && (
                  <p className="text-sm bg-accent/10 p-3 rounded-lg border border-accent/20">
                    {stageDescriptions[currentMatter.stage]}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Progress Timeline */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Case Progress
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="relative">
                  {stageOrder.map((stage, index) => {
                    const isCompleted = index < currentStageIndex;
                    const isCurrent = index === currentStageIndex;
                    const isPending = index > currentStageIndex;

                    return (
                      <div key={stage} className="flex gap-4 pb-8 last:pb-0">
                        {/* Timeline line and dot */}
                        <div className="flex flex-col items-center">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            isCompleted ? "bg-success text-success-foreground" :
                            isCurrent ? "bg-accent text-accent-foreground animate-pulse" :
                            "bg-muted text-muted-foreground"
                          }`}>
                            {isCompleted ? (
                              <CheckCircle2 className="h-5 w-5" />
                            ) : (
                              <Circle className="h-5 w-5" />
                            )}
                          </div>
                          {index < stageOrder.length - 1 && (
                            <div className={`w-0.5 flex-1 mt-2 ${
                              isCompleted ? "bg-success" : "bg-muted"
                            }`} />
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 pt-1">
                          <div className={`font-semibold ${
                            isCurrent ? "text-accent" :
                            isPending ? "text-muted-foreground" :
                            "text-foreground"
                          }`}>
                            {matterStageLabels[stage as keyof typeof matterStageLabels]}
                          </div>
                          <div className="text-sm text-muted-foreground mt-1">
                            {stageDescriptions[stage]}
                          </div>
                          {isCurrent && (
                            <Badge variant="default" className="mt-2">Current Stage</Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground mt-6 text-center">
              {DISCLAIMERS.caseStatus}
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default ClientStatusPage;
