import { NextResponse, type NextRequest } from "next/server";
/** Visitors without a session see the public home page at "/". Real access control stays in requireUser(). */
export function proxy(req: NextRequest) {
  return req.cookies.has("merch_session") ? NextResponse.next() : NextResponse.rewrite(new URL("/welcome", req.url));
}
export const config = { matcher: "/" };
