import { useState } from "react";
import { DndContext, DragEndEvent, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { StageDef, resolveStageColumnIndex } from "@/lib/workflowStages";
import { StageColumn } from "./StageColumn";
import { BoardMatter } from "./MatterCard";
import { cn } from "@/lib/utils";
import { WrapText, ArrowRightLeft } from "lucide-react";

interface Props {
  stages: StageDef[];
  matters: BoardMatter[];
  onMove: (matterId: string, newStage: string, fromStage: string | null) => void;
}

export function StageBoard({ stages, matters, onMove }: Props) {
  // M2: Default to single row (scroll sideways); on phones show one stage at a time
  const [wrapColumns, setWrapColumns] = useState(false);
  const [mobileStageIdx, setMobileStageIdx] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const grouped = stages.map((s, idx) => ({
    stage: s,
    items: matters.filter(
      (m) => resolveStageColumnIndex(stages, m.stage, (m as any).current_stage_key) === idx
    ),
  }));

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over) return;
    const matter = matters.find((m) => m.id === active.id);
    if (!matter) return;
    const newStage = String(over.id);
    if ((matter.stage ?? "INTAKE") === newStage) return;
    onMove(matter.id, newStage, matter.stage);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="space-y-2.5 w-full min-w-0">
        {/* Layout control: Wrap rows (overflowed columns at bottom) vs single row horizontal scroll */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-card border border-border/70 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setWrapColumns(true)}
              className={cn(
                "px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition text-[11px]",
                wrapColumns
                  ? "bg-amber-500/15 text-amber-900 dark:text-amber-300 font-bold border border-amber-500/30 shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <WrapText className="size-3" />
              Wrap Columns (Rest at Bottom)
            </button>
            <button
              type="button"
              onClick={() => setWrapColumns(false)}
              className={cn(
                "px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition text-[11px]",
                !wrapColumns
                  ? "bg-amber-500/15 text-amber-900 dark:text-amber-300 font-bold border border-amber-500/30 shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowRightLeft className="size-3" />
              Single Row (Scroll Sideways)
            </button>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {stages.length} stages total
          </span>
        </div>

        {/* Mobile (< sm): one stage at a time */}
        <div className="sm:hidden space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {grouped.map(({ stage, items }, idx) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => setMobileStageIdx(idx)}
                className={cn(
                  "min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition shrink-0",
                  mobileStageIdx === idx
                    ? "bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/40 font-bold"
                    : "bg-card text-muted-foreground border-border/70"
                )}
              >
                {stage.label} ({items.length})
              </button>
            ))}
          </div>
          {grouped[mobileStageIdx] && (
            <StageColumn
              stage={grouped[mobileStageIdx].stage}
              matters={grouped[mobileStageIdx].items}
              allStages={stages}
              onMove={onMove}
              isWrapped={true}
            />
          )}
        </div>

        {/* Tablet/Desktop: Columns Grid / Flex */}
        <div className="hidden sm:block">
        {wrapColumns ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 w-full pb-6">
            {grouped.map(({ stage, items }) => (
              <div key={stage.key} className="min-w-0 flex flex-col">
                <StageColumn
                  stage={stage}
                  matters={items}
                  allStages={stages}
                  onMove={onMove}
                  isWrapped={true}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-nowrap gap-3 w-full min-w-0 overflow-x-auto pb-3 scrollbar-thin scrollbar-thumb-muted-foreground/30 scrollbar-track-transparent">
            {grouped.map(({ stage, items }) => (
              <div key={stage.key} className="w-[280px] sm:w-[300px] shrink-0 flex flex-col">
                <StageColumn
                  stage={stage}
                  matters={items}
                  allStages={stages}
                  onMove={onMove}
                  isWrapped={false}
                />
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    </DndContext>
  );
}
