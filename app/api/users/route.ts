import { NextResponse, type NextRequest } from "next/server";
import { listUsers, createUser } from "@/app/lib/queries";
import {
  errorResponse,
  parseJsonBody,
  unauthorizedResponse,
  userWriteSchema,
} from "@/app/lib/api-route-helpers";

/**
 * GET  /api/users — all panel accounts.
 * POST /api/users — create one (validated, session required).
 */
export async function GET() {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    return NextResponse.json({ users: await listUsers() });
  } catch (cause) {
    return errorResponse(cause);
  }
}

export async function POST(request: NextRequest) {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  const body = await parseJsonBody(request, userWriteSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    return NextResponse.json({ user: await createUser(body.data) });
  } catch (cause) {
    return errorResponse(cause);
  }
}
