import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth";

// GET - return the currently logged-in user's info
export async function GET(request: NextRequest) {
  try {
    const tokenUser = getUserFromRequest(request);

    if (!tokenUser) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    // Fetch fresh data from DB (in case name/role/isActive changed since login)
    const user = await prisma.user.findUnique({
      where: { id: tokenUser.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error("Get current user error:", error);
    return NextResponse.json({ user: null }, { status: 200 });
  }
}
