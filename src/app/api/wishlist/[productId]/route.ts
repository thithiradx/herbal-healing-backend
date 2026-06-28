import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

// DELETE - remove a product from the wishlist
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const user = requireAuth(request);
    const { productId } = await params;

    const wishlistItem = await prisma.wishlistItem.findFirst({
      where: { userId: user.userId, productId },
    });

    if (!wishlistItem) {
      return NextResponse.json(
        { error: "Item not found in wishlist." },
        { status: 404 }
      );
    }

    await prisma.wishlistItem.delete({ where: { id: wishlistItem.id } });

    return NextResponse.json(
      { message: "Removed from wishlist." },
      { status: 200 }
    );
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Remove from wishlist error:", error);
    return NextResponse.json(
      { error: "Failed to remove from wishlist." },
      { status: 500 }
    );
  }
}