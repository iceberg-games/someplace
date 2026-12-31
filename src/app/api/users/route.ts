import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().toLowerCase().slice(0, 40) ?? "";
  const rows = q
    ? await sql<{ username: string; display_name: string; is_sample: boolean }>(
        `select username, display_name, is_sample from users
         where username like $1 or lower(display_name) like $1
         order by username limit 20`,
        [`%${q}%`],
      )
    : await sql<{ username: string; display_name: string; is_sample: boolean }>(
        "select username, display_name, is_sample from users order by created_at desc limit 12",
      );
  return json({
    users: rows.map((row) => ({ username: row.username, displayName: row.display_name, isSample: row.is_sample })),
  });
}
