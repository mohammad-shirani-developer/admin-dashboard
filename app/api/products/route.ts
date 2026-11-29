import { NextResponse, type NextRequest } from "next/server";
import { listProducts, createProduct } from "@/app/lib/queries";
import {
  errorResponse,
  parseJsonBody,
  productWriteSchema,
  unauthorizedResponse,
} from "@/app/lib/api-route-helpers";

/**
 * GET  /api/products — full catalog (status is derived from stock, not stored).
 * POST /api/products — create one (validated, session required).
 */
export async function GET() {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  try {
    return NextResponse.json({ products: await listProducts() });
  } catch (cause) {
    return errorResponse(cause);
  }
}

export async function POST(request: NextRequest) {
  const unauthorized = await unauthorizedResponse();
  if (unauthorized) {
    return unauthorized;
  }

  const body = await parseJsonBody(request, productWriteSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    return NextResponse.json({ product: await createProduct(body.data) });
  } catch (cause) {
    return errorResponse(cause);
  }
}
