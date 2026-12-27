import type { Config, Context } from "@netlify/functions";
import { clearSessionCookie, getAuthUser, revokeSession } from "./_lib/auth.mts";
import { logAudit } from "./_lib/audit.mts";
import { getClientIp, jsonError, jsonResponse } from "./_lib/http.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonError("Method not allowed", 405);
  }

  try {
    const authUser = await getAuthUser(req, context);
    if (authUser) {
      await revokeSession(authUser.sessionId);
      await logAudit({
        propertyId: authUser.propertyId,
        actor: authUser,
        action: "auth.logout",
        entityType: "session",
        entityId: authUser.sessionId,
        ipAddress: getClientIp(req, context),
      });
    }
    clearSessionCookie(context);
    return jsonResponse({ loggedOut: true });
  } catch (err) {
    if (err instanceof Response) return err;
    clearSessionCookie(context);
    console.error("Logout error:", err);
    return jsonResponse({ loggedOut: true });
  }
};

export const config: Config = {
  path: "/api/auth/logout",
};
