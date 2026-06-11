import { cookies } from "next/headers";
import { getDb } from "@/lib/db/client";

const COOKIE_NAME = "wc_user_id";

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(COOKIE_NAME)?.value;
  if (!userId) return null;

  const sql = getDb();
  const rows = await sql<
    { id: string; email: string; display_name: string; timezone: string }[]
  >`
    SELECT id, email, display_name, timezone
    FROM users
    WHERE id = ${userId}::uuid
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    timezone: row.timezone,
  };
}

export async function getOrCreateUser(
  email: string,
  displayName: string,
  timezone = "UTC"
): Promise<SessionUser> {
  const sql = getDb();
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await sql<
    { id: string; email: string; display_name: string; timezone: string }[]
  >`
    SELECT id, email, display_name, timezone
    FROM users
    WHERE email = ${normalizedEmail}
    LIMIT 1
  `;

  if (existing[0]) {
    const user = existing[0];
    await setSessionCookie(user.id);
    return {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      timezone: user.timezone,
    };
  }

  const inserted = await sql<
    { id: string; email: string; display_name: string; timezone: string }[]
  >`
    INSERT INTO users (email, display_name, timezone)
    VALUES (${normalizedEmail}, ${displayName.trim()}, ${timezone})
    RETURNING id, email, display_name, timezone
  `;

  const user = inserted[0];
  await setSessionCookie(user.id);
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    timezone: user.timezone,
  };
}

async function setSessionCookie(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
