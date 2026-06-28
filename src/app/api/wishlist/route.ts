import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

// GET - view current user's wishlist
export async function GET(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const wishlistItems = await prisma.wishlistItem.findMany({
      where: { userId: user.userId },
      include: { product: { include: { category: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ wishlistItems }, { status: 200 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Get wishlist error:", error);
    return NextResponse.json(
      { error: "Failed to fetch wishlist." },
      { status: 500 }
    );
  }
}

// POST - add a product to the wishlist
export async function POST(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const body = await request.json();
    const { productId } = body;

    if (!productId) {
      return NextResponse.json(
        { error: "Product ID is required." },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    // Prevent duplicates
    const existing = await prisma.wishlistItem.findFirst({
      where: { userId: user.userId, productId },
    });
    if (existing) {
      return NextResponse.json(
        { error: "This product is already in your wishlist." },
        { status: 409 }
      );
    }

    const wishlistItem = await prisma.wishlistItem.create({
      data: { userId: user.userId, productId },
      include: { product: true },
    });

    return NextResponse.json({ wishlistItem }, { status: 201 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Add to wishlist error:", error);
    return NextResponse.json(
      { error: "Failed to add to wishlist." },
      { status: 500 }
    );
  }
}