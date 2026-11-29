import { NextResponse, type NextRequest } from "next/server";
import { updateProduct, deleteProduct } from "@/app/lib/queries";
import {
  errorResponse,
  parseJsonBody,
  productWriteSchema,
  unauthorizedResponse,
} from "@/app/lib/api-route-helpers";

/**
 * PUT    /api/products/:id — update a product (validated, session required).
 * DELETE /api/products/:id — remove one; products referenced by order history
 *                            are rejected with 409 (order records stay truthful).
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
    return NextResponse.json({ message: "Invalid product id" }, { status: 400 });
  }

  const body = await parseJsonBody(request, productWriteSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    return NextResponse.json({ product: await updateProduct(id, body.data) });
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
    return NextResponse.json({ message: "Invalid product id" }, { status: 400 });
  }

  try {
    await deleteProduct(id);
    return NextResponse.json({ ok: true });
  } catch (cause) {
    return errorResponse(cause);
  }
}
