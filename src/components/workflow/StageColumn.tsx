import { useDroppable } from "@dnd-kit/core";
import { BoardMatter, MatterCard } from "./MatterCard";
import { StageDef } from "@/lib/workflowStages";
import { cn } from "@/lib/utils";

interface Props {
  stage: StageDef;
  matters: BoardMatter[];
  isWrapped?: boolean;
  allStages?: StageDef[];
  onMove?: (matterId: string, newStage: string, fromStage: string | null) => void;
}

export function StageColumn({ stage, matters, isWrapped = true, allStages, onMove }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col flex-1 w-full min-w-0 rounded-2xl bg-slate-100/90 dark:bg-[#131b35] border border-slate-200/90 dark:border-white/[0.08] shadow-xs transition-all duration-200",
        stage.topBorder,
        isWrapped
          ? "min-h-[280px]"
          : "min-h-[calc(100vh-215px)] h-[calc(100vh-215px)]",
        isOver && "ring-2 ring-amber-500/50 bg-amber-500/5 dark:bg-[#162040]"
      )}
    >
      <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-slate-200/70 dark:border-white/[0.04]">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("size-2 rounded-full shrink-0 shadow-xs", stage.color)} />
          <span
            className="text-xs font-bold tracking-tight text-slate-900 dark:text-white truncate"
            title={stage.label}
          >
            {stage.label}
          </span>
        </div>
        <span
          className={cn(
            "size-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 shadow-xs border",
            stage.pillColor
          )}
        >
          {matters.length}
        </span>
      </div>
      <div
        className={cn(
          "flex-1 p-2 space-y-2 overflow-y-auto scrollbar-thin min-h-0",
          isWrapped ? "max-h-[300px]" : ""
        )}
      >
        {matters.length === 0 ? (
          <div
            className="text-[11px] text-slate-500 dark:text-slate-400/50 text-center border border-dashed border-slate-300 dark:border-slate-700/60 rounded-xl my-0.5 select-none font-medium flex items-center justify-center h-28"
          >
            Drop matters here
          </div>
        ) : (
          matters.map((m) => (
            <MatterCard
              key={m.id}
              matter={m}
              stageDef={stage}
              allStages={allStages}
              onMoveStage={(newStage) => onMove?.(m.id, newStage, m.stage)}
            />
          ))
        )}
      </div>
    </div>
  );
}
