import { createFileRoute, redirect } from "@tanstack/react-router";

// Alias staff expect (/admin/sign-in); canonical page is /admin/login.
export const Route = createFileRoute("/admin/sign-in")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/login", replace: true });
  },
  component: () => null,
});
