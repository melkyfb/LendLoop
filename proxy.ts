import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
const live =
  process.env.NEXT_PUBLIC_DEMO !== "true" &&
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
  process.env.NEXT_PUBLIC_CONVEX_URL;
export default live
  ? clerkMiddleware()
  : function proxy() {
      return NextResponse.next();
    };
export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|webmanifest)).*)",
  ],
};
