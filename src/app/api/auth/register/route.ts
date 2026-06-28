import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  try {
    // Rate limit: max 3 registration attempts per 60 minutes per IP
    const ip = getClientIp(request);
    const { allowed, remaining } = checkRateLimit(`register:${ip}`, {
      windowMs: 60 * 60 * 1000, // 60 minutes
      maxRequests: 3, // strict limit for registration
    });

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Too many registration attempts. Please wait 1 hour before trying again.",
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { name, email, password } = body;

    // ===== Validation (SRS FR-4) =====
    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required." },
        { status: 400 },
      );
    }

    // Basic email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 },
      );
    }

    // Basic password strength check
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 },
      );
    }

    // ===== Email uniqueness check (SRS FR-2) =====
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }, // Conflict
      );
    }

    // ===== Hash password (SRS FR-3 / NFR-3) =====
    const hashedPassword = await bcrypt.hash(password, 10);

    // ===== Create user =====
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: "USER",
      },
    });

    // ===== Create an empty cart for the new user (so Cart always exists) =====
    await prisma.cart.create({
      data: {
        userId: user.id,
      },
    });

    // Never return the password back to the client
    const { password: _password, ...userWithoutPassword } = user;

    return NextResponse.json(
      {
        message: "Account created successfully.",
        user: userWithoutPassword,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}