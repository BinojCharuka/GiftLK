import "dotenv/config";
import { prisma } from "../src/lib/prisma";

interface SupabaseAdminUser {
  id: string;
  email?: string;
  phone?: string;
  user_metadata?: {
    full_name?: string;
    name?: string;
  };
}

function parseArg(flag: string): string | undefined {
  const prefix = `${flag}=`;
  const direct = process.argv.find((a) => a.startsWith(prefix));
  if (direct) return direct.slice(prefix.length).trim();
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return undefined;
}

/**
 * Idempotent one-time / CLI bootstrap script to promote an existing
 * Supabase Auth user to ADMIN in Neon PostgreSQL.
 *
 * Usage:
 *   npm run bootstrap:admin -- --email=admin@giftlk.lk
 *   # or set ADMIN_EMAIL / ADMIN_SUPABASE_ID env var
 */
async function main() {
  const targetEmail = (parseArg("--email") || process.env.ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();
  const targetSupabaseId = (
    parseArg("--supabase-id") ||
    process.env.ADMIN_SUPABASE_ID ||
    ""
  ).trim();
  const overrideName = parseArg("--name");

  if (!targetEmail && !targetSupabaseId) {
    console.error(
      "Error: Provide --email=<existing-supabase-email> or --supabase-id=<uuid> (or ADMIN_EMAIL env var)."
    );
    process.exit(1);
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !supabaseSecretKey) {
    console.error(
      "Error: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in backend/.env."
    );
    process.exit(1);
  }

  let matchedUser: SupabaseAdminUser | undefined;

  if (targetSupabaseId) {
    const resp = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/admin/users/${encodeURIComponent(
        targetSupabaseId
      )}`,
      {
        headers: {
          apikey: supabaseSecretKey,
          Authorization: `Bearer ${supabaseSecretKey}`,
        },
      }
    );
    if (!resp.ok) {
      console.error(
        `Failed to fetch Supabase user ${targetSupabaseId}: HTTP ${resp.status}`
      );
      process.exit(1);
    }
    matchedUser = (await resp.json()) as SupabaseAdminUser;
  } else {
    const resp = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/admin/users?page=1&per_page=200`,
      {
        headers: {
          apikey: supabaseSecretKey,
          Authorization: `Bearer ${supabaseSecretKey}`,
        },
      }
    );
    if (!resp.ok) {
      console.error(
        `Failed to query Supabase Auth admin users: HTTP ${resp.status}`
      );
      process.exit(1);
    }
    const payload = (await resp.json()) as { users?: SupabaseAdminUser[] };
    matchedUser = payload.users?.find(
      (u) => u.email?.toLowerCase() === targetEmail
    );
  }

  if (!matchedUser?.id) {
    console.error(
      `No existing Supabase Auth user found for ${
        targetSupabaseId || targetEmail
      }. Sign up or create that user in Supabase Auth first, then re-run this script.`
    );
    process.exit(1);
  }

  const cleanEmail = matchedUser.email?.trim().toLowerCase() || null;
  const cleanName =
    overrideName?.trim() ||
    matchedUser.user_metadata?.full_name?.trim() ||
    matchedUser.user_metadata?.name?.trim() ||
    (cleanEmail ? cleanEmail.split("@")[0] : "GiftLK Admin");
  const initials =
    cleanName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "AD";

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { supabaseId: matchedUser.id },
        ...(cleanEmail ? [{ email: cleanEmail }] : []),
      ],
    },
  });

  const adminUser = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          supabaseId: matchedUser.id,
          email: cleanEmail ?? existing.email,
          name: overrideName ? cleanName : existing.name,
          initials: overrideName ? initials : existing.initials,
          role: "ADMIN",
          status: "ACTIVE",
        },
      })
    : await prisma.user.create({
        data: {
          supabaseId: matchedUser.id,
          email: cleanEmail,
          name: cleanName,
          initials,
          role: "ADMIN",
          status: "ACTIVE",
          avatarBg: "#D6DEF3",
          language: "English",
        },
      });

  console.log(
    `Admin account ready: id=${adminUser.id}, email=${adminUser.email}, role=${adminUser.role}, status=${adminUser.status}, supabaseId=${adminUser.supabaseId}`
  );
}

main()
  .catch((err) => {
    console.error("Admin bootstrap failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
