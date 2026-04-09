"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Category, Task } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Sparkles, Trash2, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

type Filter = "all" | "uncategorized" | "completed" | string;

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newTask, setNewTask] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [categorizing, setCategorizing] = useState(false);

  const fetchData = useCallback(async () => {
    const [{ data: t }, { data: c }] = await Promise.all([
      supabase.from("tasks").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("sort_order"),
    ]);
    if (t) setTasks(t);
    if (c) setCategories(c);
  }, []);

  useEffect(() => {
    fetchData();
    const channel = supabase
      .channel("tasks-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, fetchData)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchData]);

  const addTask = async () => {
    const title = newTask.trim();
    if (!title) return;
    const { error } = await supabase.from("tasks").insert({ title, source: "Manual" });
    if (error) { toast.error("Failed to add task"); return; }
    setNewTask("");
    fetchData();
  };

  const toggleDone = async (task: Task) => {
    await supabase.from("tasks").update({ done: !task.done }).eq("id", task.id);
    fetchData();
  };

  const deleteTask = async (id: string) => {
    await supabase.from("tasks").delete().eq("id", id);
    fetchData();
  };

  const updateCategory = async (taskId: string, categoryId: string) => {
    const value = categoryId === "none" ? null : categoryId;
    await supabase.from("tasks").update({ category_id: value }).eq("id", taskId);
    fetchData();
  };

  const autoCategorize = async () => {
    const uncategorized = tasks.filter((t) => !t.category_id && !t.done);
    if (uncategorized.length === 0) { toast("No uncategorized tasks"); return; }
    setCategorizing(true);
    try {
      const res = await fetch("/api/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: uncategorized.map((t) => ({ id: t.id, title: t.title, source: t.source })),
          categories: categories.map((c) => ({ id: c.id, name: c.name })),
        }),
      });
      const data = await res.json();
      if (data.assignments) {
        for (const a of data.assignments) {
          if (a.category_id) {
            await supabase.from("tasks").update({ category_id: a.category_id }).eq("id", a.task_id);
          }
        }
        toast.success(`Categorized ${data.assignments.filter((a: { category_id: string }) => a.category_id).length} tasks`);
        fetchData();
      }
    } catch {
      toast.error("Auto-categorize failed");
    } finally {
      setCategorizing(false);
    }
  };

  const uncategorizedCount = tasks.filter((t) => !t.category_id && !t.done).length;

  const filteredTasks = tasks.filter((t) => {
    if (filter === "all") return !t.done;
    if (filter === "uncategorized") return !t.category_id && !t.done;
    if (filter === "completed") return t.done;
    return t.category_id === filter && !t.done;
  });

  const getCategoryById = (id: string | null) => categories.find((c) => c.id === id);

  const getFilterCounts = (): Record<string, number> => {
    const active = tasks.filter((t) => !t.done);
    return {
      all: active.length,
      uncategorized: active.filter((t) => !t.category_id).length,
      completed: tasks.filter((t) => t.done).length,
      ...Object.fromEntries(
        categories.map((c) => [c.id, active.filter((t) => t.category_id === c.id).length])
      ),
    };
  };

  const counts = getFilterCounts();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Tasks</h1>

      {/* Add task bar */}
      <div className="flex gap-2">
        <Input
          placeholder="Add a task..."
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
          className="flex-1 bg-zinc-100 border-zinc-200 focus:ring-zinc-400"
        />
        <Button onClick={addTask} className="bg-zinc-900 text-white hover:bg-zinc-800">
          <Plus size={16} />
        </Button>
      </div>

      {/* Action row */}
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={autoCategorize}
          disabled={categorizing || uncategorizedCount === 0}
          className="gap-2"
        >
          {categorizing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          Auto-categorize
          {uncategorizedCount > 0 && (
            <span className="ml-1 rounded-full bg-orange-100 text-orange-600 px-2 py-0.5 text-xs font-mono font-semibold">
              {uncategorizedCount}
            </span>
          )}
        </Button>
        <span className="text-xs text-zinc-400">
          Claude will sort uncategorized tasks into your categories
        </span>
      </div>

      {/* Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <FilterPill
          label="All"
          count={counts.all}
          active={filter === "all"}
          onClick={() => setFilter("all")}
        />
        <FilterPill
          label="Uncategorized"
          count={counts.uncategorized}
          active={filter === "uncategorized"}
          onClick={() => setFilter("uncategorized")}
          showDot={counts.uncategorized > 0}
        />
        {categories.map((cat) => (
          <FilterPill
            key={cat.id}
            label={`${cat.icon} ${cat.name}`}
            count={counts[cat.id] || 0}
            active={filter === cat.id}
            onClick={() => setFilter(cat.id)}
            color={cat.color}
          />
        ))}
        <FilterPill
          label="Completed"
          count={counts.completed}
          active={filter === "completed"}
          onClick={() => setFilter("completed")}
        />
      </div>

      {/* Task list */}
      <div className="space-y-2">
        <AnimatePresence mode="popLayout">
          {filteredTasks.map((task) => {
            const cat = getCategoryById(task.category_id);
            return (
              <motion.div
                key={task.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.15 }}
                className="group flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition-shadow hover:shadow-sm"
              >
                {/* Checkbox */}
                <button
                  onClick={() => toggleDone(task)}
                  className="flex-shrink-0"
                >
                  <motion.div
                    whileTap={{ scale: 0.85 }}
                    className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors duration-150 ${
                      task.done
                        ? "border-transparent"
                        : cat
                        ? ""
                        : "border-zinc-300"
                    }`}
                    style={{
                      borderColor: task.done ? "transparent" : cat?.color ?? undefined,
                      backgroundColor: task.done ? (cat?.color ?? "#a1a1aa") : "transparent",
                    }}
                  >
                    {task.done && (
                      <motion.svg
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                      >
                        <path d="M2 6L5 9L10 3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </motion.svg>
                    )}
                  </motion.div>
                </button>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${task.done ? "line-through opacity-50" : "text-zinc-900"}`}>
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <SourceBadge source={task.source} />
                    {task.source_account && (
                      <span className="text-xs text-zinc-400">{task.source_account}</span>
                    )}
                    <span className="text-xs text-zinc-400">{task.date}</span>
                  </div>
                </div>

                {/* Category selector */}
                <Select
                  value={task.category_id ?? "none"}
                  onValueChange={(v) => updateCategory(task.id, v)}
                >
                  <SelectTrigger className="w-auto min-w-[140px] h-8 text-xs border-zinc-200">
                    <SelectValue>
                      {cat ? (
                        <span className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </span>
                      ) : (
                        <span className="text-zinc-400">Uncategorized</span>
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Uncategorized</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: c.color }}
                          />
                          {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Delete */}
                <button
                  onClick={() => deleteTask(task.id)}
                  className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-zinc-400 hover:text-red-500"
                >
                  <Trash2 size={16} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {filteredTasks.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-zinc-400 text-sm">No tasks yet</p>
            <p className="text-zinc-300 text-xs mt-1">
              Add one above or connect your accounts to sync.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function FilterPill({
  label,
  count,
  active,
  onClick,
  color,
  showDot,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  color?: string;
  showDot?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
        active
          ? "text-white"
          : "text-zinc-600 bg-zinc-100 hover:bg-zinc-200"
      }`}
      style={
        active
          ? { backgroundColor: color ?? "#18181b" }
          : {}
      }
    >
      {showDot && !active && (
        <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
      )}
      {label}
      <span className={`font-mono ${active ? "text-white/70" : "text-zinc-400"}`}>
        {count}
      </span>
    </button>
  );
}

function SourceBadge({ source }: { source: string }) {
  const styles: Record<string, string> = {
    Gmail: "bg-red-50 text-red-600",
    Outlook: "bg-blue-50 text-blue-600",
    Slack: "bg-purple-50 text-purple-600",
    Notion: "bg-zinc-100 text-zinc-700",
    Manual: "bg-zinc-50 text-zinc-500",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${styles[source] ?? styles.Manual}`}>
      {source}
    </span>
  );
}
