import "server-only";
import { Pool } from "pg";

/**
 * Danh bạ tài khoản công ty dùng chung (rvsc_acc_db, quản lý ở app rvsc-account-manager) — cùng nguồn với hệ thống kho
 * (kujiraa lib/account-db.ts). Chỉ đọc. Bảng "Account": username (unique), displayName, email, group, status ("active" | khác).
 * Dùng cho trang Tạo đề nghị: danh sách người duyệt = mọi tài khoản đang hoạt động (nhóm ADMIN_GROUP xếp trước).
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

/**
 * Bảng "Account" có cột "createdAt" chưa (thời điểm tạo tài khoản, timestamptz, mặc định now()). Cột mới thêm (03/12/2026),
 * DB ở máy chủ có thể chưa có → tra information_schema; chỉ nhớ khi ĐÃ có cột, chưa có thì lần sau tra lại
 * (thêm cột trên máy chủ không cần khởi động lại app).
 */
let hasCreatedAt = false;
async function checkCreatedAt(): Promise<boolean> {
  if (hasCreatedAt) return true;
  const { rows } = await pool.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'Account' AND table_schema = current_schema() AND column_name = 'createdAt'",
  );
  hasCreatedAt = rows.length > 0;
  return hasCreatedAt;
}

/**
 * Mọi tài khoản đang hoạt động, theo thứ tự hiện trong ô chọn người duyệt: nhóm ADMIN_GROUP trước, còn lại không xét nhóm;
 * rồi người vào lâu nhất trước ("createdAt", khi bảng đã có cột này), rồi theo tên hiển thị, cuối cùng theo tên tài khoản.
 */
export async function listAllActiveAccounts(): Promise<AccountInfo[]> {
  try {
    const byCreated = (await checkCreatedAt()) ? '"createdAt" ASC, ' : "";
    const { rows } = await pool.query<AccountRow>(
      `SELECT ${COLUMNS} FROM "Account" WHERE status = $1
       ORDER BY ("group" = $2) DESC, ${byCreated}COALESCE(NULLIF("displayName", ''), username), username`,
      ["active", ADMIN_GROUP],
    );
    return rows.map(toAccountInfo);
  } catch (e) {
    console.error("[account-db] listAllActiveAccounts failed", e);
    return [];
  }
}
