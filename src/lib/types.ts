export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  source: string;
  source_account: string | null;
  category_id: string | null;
  done: boolean;
  date: string;
  source_ref: string | null;
  created_at: string;
}

export interface ConnectedAccount {
  id: string;
  provider: string;
  email: string | null;
  label: string | null;
  access_token: string;
  refresh_token: string | null;
  token_expires_at: string | null;
  scopes: string | null;
  created_at: string;
}

export interface SyncLogEntry {
  id: string;
  source: string;
  account_id: string | null;
  status: string;
  tasks_found: number;
  tasks_added: number;
  error_message: string | null;
  synced_at: string;
}
