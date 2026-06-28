import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

// GET - single product detail (SRS 3.2: FR-9)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        reviews: {
          include: { user: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    const avgRating =
      product.reviews.length > 0
        ? product.reviews.reduce((sum, r) => sum + r.rating, 0) /
          product.reviews.length
        : 0;

    const hasDiscount =
      product.discountPrice !== null &&
      product.discountPrice !== undefined &&
      product.discountPrice < product.price;

    return NextResponse.json(
      {
        product: {
          ...product,
          averageRating: Math.round(avgRating * 10) / 10,
          reviewCount: product.reviews.length,
          inStock: product.stock > 0,
          hasDiscount,
          effectivePrice: hasDiscount ? product.discountPrice : product.price,
          allImages: [product.imageUrl, ...product.images].filter(Boolean),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Get product error:", error);
    return NextResponse.json(
      { error: "Failed to fetch product." },
      { status: 500 }
    );
  }
}

// PUT - edit product (Admin only - SRS 3.6: FR-24)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireAdmin(request);
    const { id } = await params;

    const body = await request.json();
    const {
      name,
      description,
      price,
      discountPrice,
      stock,
      categoryId,
      imageUrl,
      images,
      isArchived,
    } = body;

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    if (price !== undefined && price < 0) {
      return NextResponse.json(
        { error: "Price cannot be negative." },
        { status: 400 }
      );
    }

    const effectiveRegularPrice = price !== undefined ? parseFloat(price) : existing.price;

    if (discountPrice !== undefined && discountPrice !== null) {
      if (discountPrice < 0) {
        return NextResponse.json(
          { error: "Discount price cannot be negative." },
          { status: 400 }
        );
      }
      if (discountPrice >= effectiveRegularPrice) {
        return NextResponse.json(
          { error: "Discount price must be lower than the regular price." },
          { status: 400 }
        );
      }
    }

    if (images !== undefined && (!Array.isArray(images) || images.length > 5)) {
      return NextResponse.json(
        { error: "Images must be an array of at most 5 URLs." },
        { status: 400 }
      );
    }

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description && { description }),
        ...(price !== undefined && { price: parseFloat(price) }),
        ...(discountPrice !== undefined && {
          discountPrice: discountPrice === null ? null : parseFloat(discountPrice),
        }),
        ...(stock !== undefined && { stock: parseInt(stock) }),
        ...(categoryId && { categoryId }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...(images !== undefined && { images }),
        ...(typeof isArchived === "boolean" && { isArchived }),
      },
      include: { category: true },
    });

    return NextResponse.json({ product }, { status: 200 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "Failed to update product." },
      { status: 500 }
    );
  }
}

// DELETE - archive (soft delete) by default, or permanently delete with ?permanent=true
// Soft delete preserves order history integrity (OrderItems still reference a valid Product).
// Permanent delete is only allowed for products that are already archived AND have no order history.
// SRS 3.6: FR-25
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireAdmin(request);
    const { id } = await params;

    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    if (permanent) {
      // Safety check 1: only archived products can be permanently deleted
      if (!existing.isArchived) {
        return NextResponse.json(
          { error: "Please archive this product before deleting it permanently." },
          { status: 400 }
        );
      }

      // Safety check 2: never delete a product that appears in any order history
      const orderItemCount = await prisma.orderItem.count({
        where: { productId: id },
      });
      if (orderItemCount > 0) {
        return NextResponse.json(
          {
            error:
              "This product cannot be permanently deleted because it appears in past orders. Keep it archived instead.",
          },
          { status: 400 }
        );
      }

      // Clean up any dangling references first (cart items, wishlist items, reviews)
      await prisma.$transaction([
        prisma.cartItem.deleteMany({ where: { productId: id } }),
        prisma.wishlistItem.deleteMany({ where: { productId: id } }),
        prisma.review.deleteMany({ where: { productId: id } }),
        prisma.product.delete({ where: { id } }),
      ]);

      return NextResponse.json(
        { message: "Product permanently deleted." },
        { status: 200 }
      );
    }

    // Default behavior: soft delete (archive)
    if (existing.isArchived) {
      return NextResponse.json(
        { error: "This product is already archived." },
        { status: 400 }
      );
    }

    const archivedProduct = await prisma.product.update({
      where: { id },
      data: { isArchived: true },
    });

    return NextResponse.json(
      {
        message: "Product archived successfully. It is now hidden from customers.",
        product: archivedProduct,
      },
      { status: 200 }
    );
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: "Failed to delete product." },
      { status: 500 }
    );
  }
}