import { NextResponse, type NextRequest } from "next/server";
import { updateUser, deleteUser } from "@/app/lib/queries";
import {
  errorResponse,
  parseJsonBody,
  unauthorizedResponse,
  userWriteSchema,
} from "@/app/lib/api-route-helpers";

/**
 * PUT    /api/users/:id — update a panel account (validated, session required).
 * DELETE /api/users/:id — remove one (the primary admin is protected server-side).
 */

const parseId = (raw: string): number | null => {
  const id = Number.parseInt(raw, 10);
  return Number.isNaN(id) || id < 1 ? null : id;
};

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, context: RouteContext) {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid user id" }, { status: 400 });
  }

  const body = await parseJsonBody(request, userWriteSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    return NextResponse.json({ user: await updateUser(id, body.data) });
  } catch (cause) {
    return errorResponse(cause);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid user id" }, { status: 400 });
  }

  try {
    await deleteUser(id);
    return NextResponse.json({ ok: true });
  } catch (cause) {
    return errorResponse(cause);
  }
}
