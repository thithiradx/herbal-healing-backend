import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

// POST - submit a rating and review (SRS FR-28: only if user purchased the product)
export async function POST(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const body = await request.json();
    const { productId, rating, comment } = body;

    if (!productId || rating === undefined) {
      return NextResponse.json(
        { error: "Product ID and rating are required." },
        { status: 400 }
      );
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Rating must be between 1 and 5." },
        { status: 400 }
      );
    }

    // FR-28: verify the user has actually purchased this product
    // (i.e. has an order item for this product, regardless of order status)
    const purchase = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: { userId: user.userId },
      },
    });

    if (!purchase) {
      return NextResponse.json(
        { error: "You can only review products you have purchased." },
        { status: 403 }
      );
    }

    // Prevent duplicate reviews for the same product by the same user
    const existingReview = await prisma.review.findFirst({
      where: { userId: user.userId, productId },
    });

    if (existingReview) {
      return NextResponse.json(
        { error: "You have already reviewed this product." },
        { status: 409 }
      );
    }

    const review = await prisma.review.create({
      data: {
        userId: user.userId,
        productId,
        rating: parseInt(rating),
        comment: comment || null,
      },
      include: { user: { select: { id: true, name: true } } },
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Create review error:", error);
    return NextResponse.json(
      { error: "Failed to submit review." },
      { status: 500 }
    );
  }
}