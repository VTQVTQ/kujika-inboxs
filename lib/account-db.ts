import "server-only";
import { Pool } from "pg";

/**
 * Danh bạ tài khoản công ty dùng chung (rvsc_acc_db, quản lý ở app rvsc-account-manager) — cùng nguồn với hệ thống kho
 * (kujiraa lib/account-db.ts). Chỉ đọc. Bảng "Account": username (unique), displayName, email, group, status ("active" | khác).
 * Dùng cho trang Tạo đề nghị: danh sách người duyệt = tài khoản đang hoạt động thuộc nhóm ADMIN_GROUP (giống tuyến phê duyệt của kho).
 */

const globalForAccountDb = globalThis as unknown as { accountDbPool?: Pool };
const pool = globalForAccountDb.accountDbPool ?? new Pool({ connectionString: process.env.ACCOUNT_DATABASE_URL });
if (process.env.NODE_ENV !== "production") globalForAccountDb.accountDbPool = pool;

export const ADMIN_GROUP = "group-admin";

export type AccountInfo = {
  /** Tên tài khoản, chữ thường, không kèm domain */
  account: string;
  name: string;
  group: string;
  isActive: boolean;
};

type AccountRow = { username: string; displayName: string | null; group: string; status: string };

const COLUMNS = 'username, "displayName", "group", status';

function toAccountInfo(row: AccountRow): AccountInfo {
  return { account: row.username.toLowerCase(), name: row.displayName || row.username, group: row.group, isActive: row.status === "active" };
}

/** Nhiều tài khoản cùng lúc, map theo tên tài khoản (chữ thường). Tài khoản không tra được không có trong map */
export async function getAccountsByUsernames(accounts: string[]): Promise<Map<string, AccountInfo>> {
  const unique = [...new Set(accounts.map((a) => a.toLowerCase()))];
  if (!unique.length) return new Map();
  try {
    const { rows } = await pool.query<AccountRow>(`SELECT ${COLUMNS} FROM "Account" WHERE LOWER(username) = ANY($1)`, [unique]);
    return new Map(rows.map((r) => [r.username.toLowerCase(), toAccountInfo(r)]));
  } catch (e) {
    console.error("[account-db] getAccountsByUsernames failed", e);
    return new Map();
  }
}

/** Tài khoản đang hoạt động thuộc một nhóm, theo tên tài khoản */
export async function listActiveAccounts(group: string): Promise<AccountInfo[]> {
  try {
    const { rows } = await pool.query<AccountRow>(`SELECT ${COLUMNS} FROM "Account" WHERE "group" = $1 AND status = $2 ORDER BY username`, [group, "active"]);
    return rows.map(toAccountInfo);
  } catch (e) {
    console.error("[account-db] listActiveAccounts failed", e);
    return [];
  }
}
