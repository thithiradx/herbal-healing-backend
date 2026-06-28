import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { sendOrderConfirmationEmail } from "@/lib/email";

// Helper: returns the actual selling price (discount price if active, otherwise regular price)
function getEffectivePrice(product: { price: number; discountPrice: number | null }) {
  const hasDiscount =
    product.discountPrice !== null &&
    product.discountPrice !== undefined &&
    product.discountPrice < product.price;
  return hasDiscount ? product.discountPrice! : product.price;
}

// GET - view order history (SRS FR-20)
export async function GET(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const orders = await prisma.order.findMany({
      where: { userId: user.userId },
      include: {
        items: {
          include: { product: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ orders }, { status: 200 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Get orders error:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders." },
      { status: 500 }
    );
  }
}

// POST - place an order from the cart (SRS FR-18, FR-19, FR-21: COD)
export async function POST(request: NextRequest) {
  try {
    const user = requireAuth(request);

    const body = await request.json();
    const { deliveryAddress, contactNumber } = body;

    // FR-19: require delivery address & contact number
    if (!deliveryAddress || !contactNumber) {
      return NextResponse.json(
        { error: "Delivery address and contact number are required." },
        { status: 400 }
      );
    }

    // Get the user's cart with items
    const cart = await prisma.cart.findUnique({
      where: { userId: user.userId },
      include: { items: { include: { product: true } } },
    });

    if (!cart || cart.items.length === 0) {
      return NextResponse.json(
        { error: "Your cart is empty." },
        { status: 400 }
      );
    }

    // Verify stock availability for every item before placing the order
    for (const item of cart.items) {
      if (item.product.stock < item.quantity) {
        return NextResponse.json(
          {
            error: `"${item.product.name}" only has ${item.product.stock} in stock.`,
          },
          { status: 400 }
        );
      }
    }

    // Calculate total using the effective (discounted, if applicable) price
    const totalAmount = cart.items.reduce(
      (sum, item) => sum + getEffectivePrice(item.product) * item.quantity,
      0
    );

    // Create order + order items, reduce stock, and clear the cart
    // (all in a single transaction so it's all-or-nothing)
    const order = await prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          userId: user.userId,
          totalAmount: Math.round(totalAmount * 100) / 100,
          deliveryAddress,
          contactNumber,
          paymentMethod: "COD", // SRS FR-21
          status: "PENDING",
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: getEffectivePrice(item.product), // discounted price at time of order
            })),
          },
        },
        include: { items: { include: { product: true } } },
      });

      // Reduce stock for each product
      for (const item of cart.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }

      // Clear the cart after successful order
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return newOrder;
    });

    // Send order confirmation email (don't block response if it fails)
    const userRecord = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { name: true, email: true },
    });

    if (userRecord) {
      sendOrderConfirmationEmail({
        to: userRecord.email,
        customerName: userRecord.name,
        orderId: order.id,
        items: order.items.map((item) => ({
          name: item.product.name,
          quantity: item.quantity,
          price: item.price,
        })),
        totalAmount: order.totalAmount,
        deliveryAddress: order.deliveryAddress,
      });
    }

    return NextResponse.json(
      { message: "Order placed successfully.", order },
      { status: 201 }
    );
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    console.error("Place order error:", error);
    return NextResponse.json(
      { error: "Failed to place order." },
      { status: 500 }
    );
  }
}