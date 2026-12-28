import { useState } from "react";
import { motion } from "framer-motion";
import { 
  CheckSquare, Search, Filter, MoreHorizontal, Calendar,
  Plus, Eye, Edit, AlertCircle, Clock, Check, SlidersHorizontal, AlertTriangle, CheckCircle2
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useTasks, useCreateTask, useUpdateTask, useMatters } from "@/hooks/useStaffData";
import { useEmployees, employeeRoleLabels } from "@/hooks/useEmployees";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { taskPriorityLabels, TaskPriority, TaskStatus } from "@/lib/types";

const TasksPage = () => {
  const { user } = useAuth();
  const myId = (user as any)?.employee_id || (user as any)?.id;
  const { data: tasks = [], isLoading } = useTasks();
  const { data: matters = [] } = useMatters();
  const { data: employees = [] } = useEmployees();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  
  const [assigneeFilter, setAssigneeFilter] = useState<"me" | "all">("all");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editTask, setEditTask] = useState<any>(null);
  const { toast } = useToast();

  const handleEditTaskSave = async () => {
    if (!editTask) return;
    try {
      await updateTask.mutateAsync({
        id: editTask.id,
        title: editTask.title,
        description: editTask.description || null,
        priority: editTask.priority,
        due_date: editTask.due_date || null,
      });
      setEditTask(null);
      toast({ title: "Task updated successfully" });
    } catch (err: any) {
      toast({ title: "Failed to update task", description: err.message, variant: "destructive" });
    }
  };

  const [newTask, setNewTask] = useState<{
    title: string;
    description: string;
    priority: "LOW" | "MED" | "HIGH";
    matter_id: string;
    due_date: string;
    assigned_employee_id: string;
    client_visible: boolean;
  }>({
    title: "",
    description: "",
    priority: "MED",
    matter_id: "",
    due_date: "",
    assigned_employee_id: "",
    client_visible: false,
  });

  const activeEmployees = employees.filter((e) => e.status === "active");

  const handleCreateTask = async () => {
    if (!newTask.title.trim()) return;
    await createTask.mutateAsync({
      ...newTask,
      matter_id: newTask.matter_id || null,
      due_date: newTask.due_date || null,
      assigned_employee_id: newTask.assigned_employee_id || null,
    } as any);
    setIsCreateDialogOpen(false);
    setNewTask({
      title: "",
      description: "",
      priority: "MED",
      matter_id: "",
      due_date: "",
      assigned_employee_id: "",
      client_visible: false,
    });
    toast({ title: "Task Created" });
  };

  const handleMarkComplete = async (id: string) => {
    await updateTask.mutateAsync({ id, status: "DONE" });
    toast({ title: "Task completed ✓" });
  };

  // Date boundaries for categorizing
  const now = new Date();
  const in7Days = new Date();
  in7Days.setDate(now.getDate() + 7);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const visibleTasks =
    assigneeFilter === "me" && myId
      ? tasks.filter((t: any) => t.assigned_employee_id === myId || t.assigned_to === myId)
      : tasks;

  const isTaskDone = (t: any) => t.status === "DONE" || t.status === "COMPLETED";
  const openTasks = visibleTasks.filter((t) => !isTaskDone(t));
  const completed30Days = visibleTasks.filter(
    (t: any) => isTaskDone(t) && new Date(t.updated_at || t.created_at) >= thirtyDaysAgo
  );

  const overdueTasks = openTasks.filter((t) => t.due_date && new Date(t.due_date) < now);
  const thisWeekTasks = openTasks.filter((t) => {
    if (!t.due_date) return false;
    const d = new Date(t.due_date);
    return d >= now && d <= in7Days;
  });
  const laterTasks = openTasks.filter((t) => {
    if (!t.due_date) return true;
    return new Date(t.due_date) > in7Days;
  });

  const renderTaskCard = (task: any, defaultDotColor = "text-amber-500 dark:text-amber-400") => {
    const matter = matters.find((m) => m.id === task.matter_id);
    const client = (matter as any)?.client || (matter as any)?.clients;
    const matterSubtitle = matter
      ? `${matter.case_type || "Case"} · ${client?.full_name || matter.title}`
      : "General Firm Task";

    const assigned = employees.find((e) => e.id === task.assigned_employee_id);
    const initials = assigned?.full_name
      ? assigned.full_name.split(" ").filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase()
      : "SA";

    const priorityLabel = task.priority === "HIGH" ? "Urgent" : task.priority === "MED" ? "Normal" : "Low";
    const priorityClass = task.priority === "HIGH"
      ? "bg-rose-500/15 text-rose-800 dark:text-rose-400 border-rose-500/30"
      : task.priority === "MED"
      ? "bg-sky-500/15 text-sky-800 dark:text-sky-400 border-sky-500/30"
      : "bg-slate-500/15 text-slate-800 dark:text-slate-400 border-slate-500/30";

    const dateStr = task.due_date ? format(new Date(task.due_date), "MMM d") : "No due date";

    return (
      <div
        key={task.id}
        className="group rounded-xl border border-border/60 bg-raised/40 p-3.5 shadow-2xs hover:bg-raised transition-all"
      >
        <div className="flex items-start gap-3">
          <button
            onClick={() => handleMarkComplete(task.id)}
            title="Mark as completed"
            className="size-4 rounded-full border-2 border-slate-500 hover:border-amber-400 mt-0.5 shrink-0 transition"
          />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-xs sm:text-sm text-foreground group-hover:text-amber-400 transition-colors">
              {task.title}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {matterSubtitle}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium", defaultDotColor)}>
                <span>●</span> {dateStr}
              </span>
              <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-2xs", priorityClass)}>
                {priorityLabel}
              </span>
            </div>
          </div>
          <div className="inline-flex size-6 rounded-full bg-[#f59e0b] text-slate-950 font-extrabold text-[10px] items-center justify-center shrink-0 shadow-xs">
            {initials}
          </div>
        </div>
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Header matching Screenshot 5 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#f43f5e] text-white flex items-center justify-center shadow-sm shrink-0">
            <SlidersHorizontal className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Tasks &amp; Deadlines
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Track and complete work across every matter
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* My / All toggle */}
          <div className="flex items-center p-1 rounded-xl bg-card border border-border shadow-xs">
            <button
              onClick={() => setAssigneeFilter("me")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition",
                assigneeFilter === "me"
                  ? "bg-raised text-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              My tasks
            </button>
            <button
              onClick={() => setAssigneeFilter("all")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition",
                assigneeFilter === "all"
                  ? "bg-raised text-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              All tasks
            </button>
          </div>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Add Task
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Create New Task</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Task Title *</Label>
                  <Input
                    value={newTask.title}
                    onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                    placeholder="Review client documents"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    value={newTask.description}
                    onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                    placeholder="Task details..."
                  />
                </div>
                <div className="space-y-2">
                  <Label>Priority</Label>
                  <Select
                    value={newTask.priority}
                    onValueChange={(v) => setNewTask({ ...newTask, priority: v as typeof newTask.priority })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(taskPriorityLabels).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Related Matter</Label>
                  <Select
                    value={newTask.matter_id}
                    onValueChange={(v) => setNewTask({ ...newTask, matter_id: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a matter" />
                    </SelectTrigger>
                    <SelectContent>
                      {matters.map((matter) => (
                        <SelectItem key={matter.id} value={matter.id}>{matter.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Assign To Employee</Label>
                  <Select
                    value={newTask.assigned_employee_id}
                    onValueChange={(v) => setNewTask({ ...newTask, assigned_employee_id: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select an employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeEmployees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.full_name} — {employeeRoleLabels[emp.role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Due Date</Label>
                  <Input
                    type="date"
                    value={newTask.due_date}
                    onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })}
                  />
                </div>
                <Button
                  onClick={handleCreateTask}
                  className="w-full btn-gold font-bold"
                  disabled={createTask.isPending || !newTask.title.trim()}
                >
                  {createTask.isPending ? "Creating..." : "Create Task"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Dynamic KPI Cards matching Screenshot 5 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#f43f5e] text-white flex items-center justify-center shrink-0 shadow-sm">
              <AlertTriangle className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{overdueTasks.length}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Overdue</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#f59e0b] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Clock className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{thisWeekTasks.length}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Due this week</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#6366f1] text-white flex items-center justify-center shrink-0 shadow-sm">
              <CheckSquare className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{openTasks.length}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Open tasks</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#10b981] text-white flex items-center justify-center shrink-0 shadow-sm">
              <CheckCircle2 className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{completed30Days.length}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Completed (30 days)</p>
            </div>
          </div>
        </Card>
      </div>

      {/* 3 Group Columns matching Screenshot 5 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Column 1: Overdue */}
        <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm flex flex-col">
          <div className="bg-gradient-to-r from-[#f43f5e] to-[#e11d48] text-white p-3.5 px-4 flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">Overdue</h3>
            <span className="text-xs font-bold text-white bg-white/20 rounded-full px-2.5 py-0.5">
              {overdueTasks.length}
            </span>
          </div>

          <div className="p-3 space-y-2.5 flex-1 max-h-[600px] overflow-y-auto">
            {overdueTasks.length > 0 ? (
              overdueTasks.map((t) => renderTaskCard(t, "text-rose-400"))
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No overdue tasks
              </div>
            )}
          </div>
        </div>

        {/* Column 2: This week */}
        <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm flex flex-col">
          <div className="bg-gradient-to-r from-[#f59e0b] to-[#ea580c] text-white p-3.5 px-4 flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">This week</h3>
            <span className="text-xs font-bold text-white bg-white/20 rounded-full px-2.5 py-0.5">
              {thisWeekTasks.length}
            </span>
          </div>

          <div className="p-3 space-y-2.5 flex-1 max-h-[600px] overflow-y-auto">
            {thisWeekTasks.length > 0 ? (
              thisWeekTasks.map((t) => renderTaskCard(t, "text-amber-400"))
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No tasks due this week
              </div>
            )}
          </div>
        </div>

        {/* Column 3: Later */}
        <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm flex flex-col">
          <div className="bg-gradient-to-r from-[#8b5cf6] to-[#6366f1] text-white p-3.5 px-4 flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">Later</h3>
            <span className="text-xs font-bold text-white bg-white/20 rounded-full px-2.5 py-0.5">
              {laterTasks.length}
            </span>
          </div>

          <div className="p-3 space-y-2.5 flex-1 max-h-[600px] overflow-y-auto">
            {laterTasks.length > 0 ? (
              laterTasks.map((t) => renderTaskCard(t, "text-sky-400"))
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No later tasks
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Task Dialog */}
      <Dialog open={!!editTask} onOpenChange={(o) => !o && setEditTask(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
          </DialogHeader>
          {editTask && (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Title *</Label>
                <Input 
                  value={editTask.title} 
                  onChange={(e) => setEditTask({ ...editTask, title: e.target.value })} 
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea 
                  value={editTask.description || ""} 
                  onChange={(e) => setEditTask({ ...editTask, description: e.target.value })}
                  rows={3} 
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Priority</Label>
                  <Select 
                    value={editTask.priority || "MED"} 
                    onValueChange={(v) => setEditTask({ ...editTask, priority: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(taskPriorityLabels).map(([k, label]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Due Date</Label>
                  <Input 
                    type="date"
                    value={editTask.due_date ? format(new Date(editTask.due_date), 'yyyy-MM-dd') : ""} 
                    onChange={(e) => setEditTask({ ...editTask, due_date: e.target.value })} 
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditTask(null)}>Cancel</Button>
                <Button onClick={handleEditTaskSave} disabled={updateTask.isPending} className="btn-gold font-bold">
                  {updateTask.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

export default TasksPage;
