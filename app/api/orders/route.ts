import { NextResponse } from "next/server";
import { listOrders } from "@/app/lib/queries";
import { errorResponse, unauthorizedResponse } from "@/app/lib/api-route-helpers";

/**
 * GET /api/orders — real orders with their customer and line items.
 * Order creation/edits are a later phase; reads power the whole page.
 */
export async function GET() {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    return NextResponse.json({ orders: await listOrders() });
  } catch (cause) {
    return errorResponse(cause);
  }
}
