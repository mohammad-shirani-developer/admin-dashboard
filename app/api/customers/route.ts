import { NextResponse } from "next/server";
import { listCustomers } from "@/app/lib/queries";
import { errorResponse, unauthorizedResponse } from "@/app/lib/api-route-helpers";

/**
 * GET /api/customers — store customers with their DERIVED sales stats
 * (order count and total spent come from a live groupBy, never drift).
 */
export async function GET() {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    return NextResponse.json({ customers: await listCustomers() });
  } catch (cause) {
    return errorResponse(cause);
  }
}
