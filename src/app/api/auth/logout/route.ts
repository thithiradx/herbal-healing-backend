import { NextResponse } from "next/server";

// POST - logout: clear the JWT cookie
export async function POST() {
  const response = NextResponse.json(
    { message: "Logged out successfully." },
    { status: 200 }
  );

  // Clear the cookie by setting it expired
  response.cookies.set("token", "", {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: 0,
    path: "/",
  });

  return response;
}