import { cookies } from "next/headers";
import { getDb } from "@/lib/db/client";

const COOKIE_NAME = "wc_user_id";
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,20}$/;

export interface SessionUser {
  id: string;
  username: string;
  timezone: string;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(username: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return "Username must be 3–20 characters (letters, numbers, _ or -)";
  }
  return null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(COOKIE_NAME)?.value;
  if (!userId) return null;

  const sql = getDb();
  const rows = await sql<{ id: string; username: string; timezone: string }[]>`
    SELECT id, username, timezone
    FROM users
    WHERE id = ${userId}::uuid
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    username: row.username,
    timezone: row.timezone,
  };
}

export async function getOrCreateUser(
  rawUsername: string,
  timezone = "UTC"
): Promise<SessionUser> {
  const username = normalizeUsername(rawUsername);
  const validationError = validateUsername(username);
  if (validationError) {
    throw new Error(validationError);
  }

  const sql = getDb();
  const existing = await sql<{ id: string; username: string; timezone: string }[]>`
    SELECT id, username, timezone
    FROM users
    WHERE lower(username) = ${username}
    LIMIT 1
  `;

  if (existing[0]) {
    const user = existing[0];
    await setSessionCookie(user.id);
    return {
      id: user.id,
      username: user.username,
      timezone: user.timezone,
    };
  }

  try {
    const inserted = await sql<{ id: string; username: string; timezone: string }[]>`
      INSERT INTO users (username, display_name, timezone)
      VALUES (${username}, ${username}, ${timezone})
      RETURNING id, username, timezone
    `;

    const user = inserted[0];
    await setSessionCookie(user.id);
    return {
      id: user.id,
      username: user.username,
      timezone: user.timezone,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("unique") || message.includes("duplicate")) {
      throw new Error("Username is already taken");
    }
    throw err;
  }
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
