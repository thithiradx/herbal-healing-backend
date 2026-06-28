import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

// Helper: returns the actual selling price (discount price if active, otherwise regular price)
function getEffectivePrice(product: { price: number; discountPrice: number | null }) {
  const hasDiscount =
    product.discountPrice !== null &&
    product.discountPrice !== undefined &&
    product.discountPrice < product.price;
  return hasDiscount ? product.discountPrice! : product.price;
}

// GET - view current user's cart (SRS FR-17: show updated subtotal)
export async function GET(request: NextRequest) {
  try {
    const user = requireAuth(request);

    let cart = await prisma.cart.findUnique({
      where: { userId: user.userId },
      include: {
        items: {
          include: { product: true },
        },
      },
    });

    // Safety net: if a user somehow has no cart yet, create one
    if (!cart) {
      cart = await prisma.cart.create({
        data: { userId: user.userId },
        include: { items: { include: { product: true } } },
      });
    }

    const subtotal = cart.items.reduce(
      (sum, item) => sum + getEffectivePrice(item.product) * item.quantity,
      0
    );

    return NextResponse.json(
      { cart, subtotal: Math.round(subtotal * 100) / 100 },
      { status: 200 }
    );
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Get cart error:", error);
    return NextResponse.json(
      { error: "Failed to fetch cart." },
      { status: 500 }
    );
  }
}

// POST - add product to cart (SRS FR-13)
export async function POST(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const body = await request.json();
    const { productId, quantity } = body;

    if (!productId) {
      return NextResponse.json(
        { error: "Product ID is required." },
        { status: 400 }
      );
    }

    const qty = quantity ? parseInt(quantity) : 1;
    if (qty < 1) {
      return NextResponse.json(
        { error: "Quantity must be at least 1." },
        { status: 400 }
      );
    }

    // Verify product exists and check stock
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }
    if (product.stock < qty) {
      return NextResponse.json(
        { error: `Only ${product.stock} item(s) left in stock.` },
        { status: 400 }
      );
    }

    // Get or create the user's cart
    let cart = await prisma.cart.findUnique({
      where: { userId: user.userId },
    });
    if (!cart) {
      cart = await prisma.cart.create({ data: { userId: user.userId } });
    }

    // If product already in cart, increase quantity; else create new cart item
    const existingItem = await prisma.cartItem.findFirst({
      where: { cartId: cart.id, productId },
    });

    let cartItem;
    if (existingItem) {
      cartItem = await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: existingItem.quantity + qty },
        include: { product: true },
      });
    } else {
      cartItem = await prisma.cartItem.create({
        data: { cartId: cart.id, productId, quantity: qty },
        include: { product: true },
      });
    }

    return NextResponse.json({ cartItem }, { status: 201 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Add to cart error:", error);
    return NextResponse.json(
      { error: "Failed to add product to cart." },
      { status: 500 }
    );
  }
}