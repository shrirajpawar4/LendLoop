import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Defense in depth only: real authorization is enforced in Convex functions.
const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/tools/new(.*)",
  "/tools/(.*)/edit(.*)",
  "/my-listings(.*)",
  "/my-requests(.*)",
  "/incoming-requests(.*)",
  "/loans(.*)",
  "/admin(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
