import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { sendPasswordResetEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

// POST - request a password reset link
export async function POST(request: NextRequest) {
  try {
    // Rate limit: max 3 forgot-password attempts per 60 minutes per IP
    const ip = getClientIp(request);
    const { allowed, remaining } = checkRateLimit(`forgot-password:${ip}`, {
      windowMs: 60 * 60 * 1000, // 60 minutes
      maxRequests: 3, // prevent email flooding
    });

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Too many password reset requests. Please wait 1 hour before trying again.",
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json(
        { error: "Email is required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });

    // Always return a generic success message, even if the email doesn't exist.
    // This prevents leaking which emails are registered (security best practice).
    if (!user) {
      return NextResponse.json(
        {
          message:
            "If an account exists with that email, a reset link has been sent.",
        },
        { status: 200 }
      );
    }

    // Generate a secure random token
    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiry },
    });

    const resetUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/reset-password?token=${resetToken}`;

    sendPasswordResetEmail({
      to: user.email,
      customerName: user.name,
      resetUrl,
    });

    return NextResponse.json(
      {
        message:
          "If an account exists with that email, a reset link has been sent.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}