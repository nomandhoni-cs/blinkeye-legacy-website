// app/api/user-info/route.ts

import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not set");
}
const sql = neon(process.env.DATABASE_URL);

const HANDSHAKE_PASSWORD = process.env.HANDSHAKE_PASSWORD;

type UserInfoSubmitted = {
  userID: string;
  userDevice: string;
  userLocale: string;
  email?: string | null;
  installedTime: string;
  appVersion: string;
  handshakePassword: string;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as UserInfoSubmitted;

    // Handshake check
    const envPassword = (HANDSHAKE_PASSWORD || "").trim();
    const reqPassword = (body.handshakePassword || "").trim();

    if (reqPassword !== envPassword) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { userID, userDevice, userLocale, email, installedTime, appVersion } =
      body;

    if (
      !userID ||
      !userDevice ||
      !userLocale ||
      !installedTime ||
      !appVersion
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Create table if it doesn't exist (with email column)
    await sql`
      CREATE TABLE IF NOT EXISTS user_info (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) UNIQUE NOT NULL,
        user_device VARCHAR(255) NOT NULL,
        user_locale VARCHAR(50) NOT NULL,
        email VARCHAR(255),
        installed_time TIMESTAMP NOT NULL,
        app_version VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Check if user already exists
    const existing = await sql`
      SELECT id FROM user_info WHERE user_id = ${userID}
    `;

    if (existing.length === 0) {
      // Insert new user
      await sql`
        INSERT INTO user_info (user_id, user_device, user_locale, email, installed_time, app_version)
        VALUES (${userID}, ${userDevice}, ${userLocale}, ${email ?? null}, ${installedTime}, ${appVersion})
      `;
    } else {
      // Update existing user
      // Only update email if it's provided (not undefined/null)
      if (email !== undefined && email !== null) {
        await sql`
          UPDATE user_info SET
            user_device = ${userDevice},
            user_locale = ${userLocale},
            email = ${email},
            installed_time = ${installedTime},
            app_version = ${appVersion},
            updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ${userID}
        `;
      } else {
        await sql`
          UPDATE user_info SET
            user_device = ${userDevice},
            user_locale = ${userLocale},
            installed_time = ${installedTime},
            app_version = ${appVersion},
            updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ${userID}
        `;
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error saving user info:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}