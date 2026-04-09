"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { ConnectedAccount } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Mail, Calendar, MessageSquare, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);

  const fetchAccounts = useCallback(async () => {
    const { data } = await supabase.from("connected_accounts").select("*").order("created_at");
    if (data) setAccounts(data);
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const gmailAccounts = accounts.filter((a) => a.provider === "gmail");
  const outlookAccounts = accounts.filter((a) => a.provider === "outlook");
  const slackAccount = accounts.find((a) => a.provider === "slack");
  const notionAccount = accounts.find((a) => a.provider === "notion");

  const connectGmail = () => {
    window.location.href = "/api/auth/gmail";
  };

  const connectOutlook = () => {
    window.location.href = "/api/auth/outlook";
  };

  const disconnect = async (id: string) => {
    const { error } = await supabase.from("connected_accounts").delete().eq("id", id);
    if (error) { toast.error("Failed to disconnect"); return; }
    toast.success("Account disconnected");
    fetchAccounts();
  };

  const toggleMCP = async (provider: "slack" | "notion") => {
    const existing = accounts.find((a) => a.provider === provider);
    if (existing) {
      await supabase.from("connected_accounts").delete().eq("id", existing.id);
      toast.success(`${provider} disconnected`);
    } else {
      await supabase.from("connected_accounts").insert({
        provider,
        access_token: "mcp-enabled",
        label: provider.charAt(0).toUpperCase() + provider.slice(1),
      });
      toast.success(`${provider} connected`);
    }
    fetchAccounts();
  };

  const updateLabel = async (id: string, label: string) => {
    await supabase.from("connected_accounts").update({ label }).eq("id", id);
    fetchAccounts();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">Accounts</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Connect your accounts to sync tasks automatically.
        </p>
      </div>

      {/* Gmail */}
      <AccountSection
        icon={<Mail size={18} className="text-red-500" />}
        title="Gmail"
        description="Sync action items from your Gmail inbox"
      >
        {gmailAccounts.map((acc) => (
          <AccountRow
            key={acc.id}
            account={acc}
            onDisconnect={() => disconnect(acc.id)}
            onLabelChange={(label) => updateLabel(acc.id, label)}
          />
        ))}
        <Button variant="outline" size="sm" onClick={connectGmail} className="mt-2">
          {gmailAccounts.length > 0 ? "Connect Another Gmail Account" : "Connect Gmail Account"}
        </Button>
      </AccountSection>

      {/* Outlook */}
      <AccountSection
        icon={<Calendar size={18} className="text-blue-500" />}
        title="Outlook"
        description="Sync emails and calendar events from Microsoft accounts"
      >
        {outlookAccounts.map((acc) => (
          <AccountRow
            key={acc.id}
            account={acc}
            onDisconnect={() => disconnect(acc.id)}
            onLabelChange={(label) => updateLabel(acc.id, label)}
          />
        ))}
        <Button variant="outline" size="sm" onClick={connectOutlook} className="mt-2">
          {outlookAccounts.length > 0 ? "Connect Another Outlook Account" : "Connect Outlook Account"}
        </Button>
      </AccountSection>

      {/* Slack */}
      <AccountSection
        icon={<MessageSquare size={18} className="text-purple-500" />}
        title="Slack"
        description="Scan Slack messages for tasks via Claude MCP"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-600">
            {slackAccount ? "Connected" : "Not connected"}
          </span>
          <Button
            variant={slackAccount ? "outline" : "default"}
            size="sm"
            onClick={() => toggleMCP("slack")}
            className={slackAccount ? "text-red-500 border-red-200 hover:bg-red-50" : "bg-zinc-900 text-white hover:bg-zinc-800"}
          >
            {slackAccount ? "Disconnect" : "Connect"}
          </Button>
        </div>
      </AccountSection>

      {/* Notion */}
      <AccountSection
        icon={<FileText size={18} className="text-zinc-700" />}
        title="Notion"
        description="Pull tasks from your Notion workspace via Claude MCP"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-600">
            {notionAccount ? "Connected" : "Not connected"}
          </span>
          <Button
            variant={notionAccount ? "outline" : "default"}
            size="sm"
            onClick={() => toggleMCP("notion")}
            className={notionAccount ? "text-red-500 border-red-200 hover:bg-red-50" : "bg-zinc-900 text-white hover:bg-zinc-800"}
          >
            {notionAccount ? "Disconnect" : "Connect"}
          </Button>
        </div>
      </AccountSection>
    </div>
  );
}

function AccountSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
      <div className="flex items-center gap-3">
        {icon}
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
          <p className="text-xs text-zinc-400">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function AccountRow({
  account,
  onDisconnect,
  onLabelChange,
}: {
  account: ConnectedAccount;
  onDisconnect: () => void;
  onLabelChange: (label: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(account.label || "");

  return (
    <div className="flex items-center gap-3 rounded-lg border border-zinc-100 bg-zinc-50 p-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 truncate">{account.email}</p>
        {editing ? (
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => {
              onLabelChange(label);
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onLabelChange(label);
                setEditing(false);
              }
            }}
            className="h-6 text-xs mt-1 w-40"
            autoFocus
          />
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="text-xs text-zinc-400 hover:text-zinc-600 mt-0.5"
          >
            {account.label || "Add label..."}
          </button>
        )}
      </div>
      <button
        onClick={onDisconnect}
        className="text-zinc-400 hover:text-red-500 transition-colors"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
