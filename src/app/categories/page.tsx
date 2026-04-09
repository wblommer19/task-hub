"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Category } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [taskCounts, setTaskCounts] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("◆");
  const [color, setColor] = useState("#6366F1");

  const fetchData = useCallback(async () => {
    const [{ data: cats }, { data: tasks }] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("tasks").select("category_id, done"),
    ]);
    if (cats) setCategories(cats);
    if (tasks) {
      const counts: Record<string, number> = {};
      tasks
        .filter((t) => !t.done)
        .forEach((t) => {
          if (t.category_id) counts[t.category_id] = (counts[t.category_id] || 0) + 1;
        });
      setTaskCounts(counts);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const addCategory = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const maxOrder = categories.reduce((max, c) => Math.max(max, c.sort_order), -1);
    const { error } = await supabase.from("categories").insert({
      name: trimmed,
      icon,
      color,
      sort_order: maxOrder + 1,
    });
    if (error) { toast.error("Failed to add category"); return; }
    setName("");
    setIcon("◆");
    setColor("#6366F1");
    fetchData();
  };

  const deleteCategory = async (id: string) => {
    await supabase.from("categories").delete().eq("id", id);
    fetchData();
    toast.success("Category deleted");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">Categories</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Define how your tasks get organized. Claude uses these when auto-categorizing.
        </p>
      </div>

      {/* Add category form */}
      <div className="flex items-center gap-2">
        <Input
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
          className="w-10 text-center bg-zinc-100 border-zinc-200 px-1"
          maxLength={2}
        />
        <Input
          placeholder="Category name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCategory()}
          className="flex-1 bg-zinc-100 border-zinc-200"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-8 w-8 cursor-pointer rounded-full border border-zinc-200 p-0.5"
        />
        <Button onClick={addCategory} className="bg-zinc-900 text-white hover:bg-zinc-800">
          Add
        </Button>
      </div>

      {/* Category list */}
      <div className="space-y-2">
        <AnimatePresence mode="popLayout">
          {categories.map((cat) => (
            <motion.div
              key={cat.id}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.15 }}
              className="group flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-4"
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-lg text-sm"
                style={{
                  backgroundColor: cat.color + "26",
                  color: cat.color,
                }}
              >
                {cat.icon}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-zinc-900">{cat.name}</p>
                <p className="text-xs text-zinc-400 font-mono">
                  {taskCounts[cat.id] || 0} active tasks
                </p>
              </div>
              <button
                onClick={() => deleteCategory(cat.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-zinc-400 hover:text-red-500"
              >
                <Trash2 size={16} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
