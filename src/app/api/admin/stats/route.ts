import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

// GET - admin dashboard summary stats
export async function GET(request: NextRequest) {
  try {
    requireAdmin(request);

    const LOW_STOCK_THRESHOLD = 10;

    const [
      totalUsers,
      totalProducts,
      totalOrders,
      pendingOrders,
      lowStockProducts,
      allOrders,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "USER" } }),
      prisma.product.count(),
      prisma.order.count(),
      prisma.order.count({ where: { status: "PENDING" } }),
      prisma.product.findMany({
        where: { stock: { lte: LOW_STOCK_THRESHOLD } },
        select: { id: true, name: true, stock: true },
        orderBy: { stock: "asc" },
      }),
      // Only count revenue from orders that are not cancelled
      prisma.order.findMany({
        where: { status: { not: "CANCELLED" } },
        select: { totalAmount: true },
      }),
    ]);

    const totalRevenue = allOrders.reduce(
      (sum, order) => sum + order.totalAmount,
      0
    );

    return NextResponse.json(
      {
        stats: {
          totalUsers,
          totalProducts,
          totalOrders,
          pendingOrders,
          totalRevenue: Math.round(totalRevenue * 100) / 100,
          lowStockProducts, // list of products at/under threshold
          lowStockThreshold: LOW_STOCK_THRESHOLD,
        },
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
    console.error("Get stats error:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard stats." },
      { status: 500 }
    );
  }
}