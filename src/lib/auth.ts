import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

interface JWTPayload {
  userId: string;
  email: string;
  role: "USER" | "ADMIN";
}

export function getUserFromRequest(request: NextRequest): JWTPayload | null {
  try {
    const token = request.cookies.get("token")?.value;

    if (!token) {
      return null;
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET as string
    ) as JWTPayload;

    return decoded;
  } catch (error) {
    return null;
  }
}

export function requireAuth(request: NextRequest): JWTPayload {
  const user = getUserFromRequest(request);
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export function requireAdmin(request: NextRequest): JWTPayload {
  const user = requireAuth(request);
  if (user.role !== "ADMIN") {
    throw new Error("FORBIDDEN");
  }
  return user;
}