"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  RefreshCw,
  Link as LinkIcon,
  Tag,
  FileText,
} from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const navItems = [
  { href: "/", label: "Tasks", icon: CheckSquare },
  { href: "/sync", label: "Sync", icon: RefreshCw },
  { href: "/accounts", label: "Accounts", icon: LinkIcon },
  { href: "/categories", label: "Categories", icon: Tag },
  { href: "/obsidian", label: "Obsidian", icon: FileText },
];

export function Sidebar() {
  const pathname = usePathname();
  const [stats, setStats] = useState({ active: 0, uncategorized: 0, done: 0 });

  useEffect(() => {
    async function fetchStats() {
      const { data: tasks } = await supabase.from("tasks").select("done, category_id");
      if (tasks) {
        setStats({
          active: tasks.filter((t) => !t.done).length,
          uncategorized: tasks.filter((t) => !t.done && !t.category_id).length,
          done: tasks.filter((t) => t.done).length,
        });
      }
    }
    fetchStats();

    const channel = supabase
      .channel("tasks-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, fetchStats)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen w-60 flex-col border-r border-zinc-200 bg-white z-30">
        <div className="p-6 pb-4">
          <h1 className="font-mono text-lg font-semibold text-zinc-900">Task Hub</h1>
          <p className="font-mono text-xs text-zinc-400">obsidian-ready</p>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${
                  active
                    ? "bg-zinc-100 text-zinc-900 font-medium"
                    : "text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <item.icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-zinc-200 p-4 space-y-2">
          <StatRow label="Active" value={stats.active} />
          <StatRow label="Uncategorized" value={stats.uncategorized} warn={stats.uncategorized > 0} />
          <StatRow label="Done" value={stats.done} />
        </div>
      </aside>

      {/* Mobile bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex border-t border-zinc-200 bg-white">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 py-3 text-xs transition-colors duration-150 ${
                active ? "text-zinc-900 font-medium" : "text-zinc-400"
              }`}
            >
              <item.icon size={16} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function StatRow({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className={warn ? "text-orange-500" : "text-zinc-500"}>{label}</span>
      <span className={`font-mono font-semibold ${warn ? "text-orange-500" : "text-zinc-900"}`}>
        {value}
      </span>
    </div>
  );
}
