"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { ConnectedAccount } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function SyncPage() {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  const fetchAccounts = useCallback(async () => {
    const { data } = await supabase.from("connected_accounts").select("*");
    if (data) setAccounts(data);
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [log]);

  const appendLog = (line: string) => {
    setLog((prev) => [...prev, line]);
  };

  const syncAll = async () => {
    setSyncing(true);
    setLog([]);
    appendLog("Starting sync...");

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();

      if (data.results) {
        let totalFound = 0;
        let totalAdded = 0;

        for (const r of data.results) {
          const icon =
            r.source === "Gmail" ? "📨" :
            r.source === "Outlook" ? "📨" :
            r.source === "Notion" ? "📓" :
            r.source === "Slack" ? "💬" : "📋";

          if (r.error) {
            appendLog(`${icon} ${r.source}${r.email ? ` (${r.email})` : ""}... ✗ ${r.error}`);
          } else {
            appendLog(`${icon} Scanning ${r.email || r.source}...`);
            appendLog(`   ✓ Found ${r.found} action items`);
            totalFound += r.found;
            totalAdded += r.added;
          }
        }

        const dupes = totalFound - totalAdded;
        appendLog(
          `✅ Added ${totalAdded} new tasks${dupes > 0 ? ` (${dupes} duplicates skipped)` : ""}`
        );
      } else if (data.error) {
        appendLog(`✗ Error: ${data.error}`);
      } else {
        appendLog("No connected accounts. Go to Accounts to connect one.");
      }
    } catch {
      appendLog("✗ Sync failed — check your connection");
      toast.error("Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const syncAccount = async (accountId: string) => {
    setSyncing(true);
    setLog([]);
    appendLog("Starting sync...");

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account_ids: [accountId] }),
      });
      const data = await res.json();

      if (data.results) {
        for (const r of data.results) {
          if (r.error) {
            appendLog(`✗ ${r.source}: ${r.error}`);
          } else {
            appendLog(`✓ Found ${r.found} action items, added ${r.added} new tasks`);
          }
        }
      }
    } catch {
      appendLog("✗ Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">Sync Tasks</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Pull action items from your connected accounts. Claude scans for tasks, requests, and follow-ups.
        </p>
      </div>

      {/* Sync controls */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={syncAll}
          disabled={syncing}
          className="bg-zinc-900 text-white hover:bg-zinc-800 gap-2"
        >
          {syncing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Sync All
        </Button>

        {accounts.map((acc) => (
          <Button
            key={acc.id}
            variant="outline"
            size="sm"
            onClick={() => syncAccount(acc.id)}
            disabled={syncing}
          >
            {acc.label || acc.email || acc.provider}
          </Button>
        ))}
      </div>

      {/* Live sync log */}
      {log.length > 0 && (
        <div
          ref={logRef}
          className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 font-mono text-xs text-zinc-800 max-h-[400px] overflow-y-auto space-y-1"
        >
          {log.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      {/* Connected accounts summary */}
      {accounts.length === 0 && !syncing && log.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-zinc-400 text-sm">No accounts connected</p>
          <p className="text-zinc-300 text-xs mt-1">
            Go to Accounts to connect Gmail, Outlook, Slack, or Notion.
          </p>
        </div>
      )}
    </div>
  );
}
