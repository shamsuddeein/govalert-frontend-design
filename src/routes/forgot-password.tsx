import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <Nav />
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-md rounded border border-border bg-card p-8 shadow-sm relative">
          <div className="mb-4">
            <BackButton to="/sign-in" label="Back to Sign In" />
          </div>
          <div className="text-center mb-8">
            <div className="mx-auto grid size-10 place-items-center rounded border border-border bg-muted text-primary">
              <ShieldCheck className="size-5" />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-primary">Reset password</h1>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Resetting your password by email is not switched on yet.
            </p>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            No email has been sent — this service is not running yet. If you are locked out of your account, email talktoshamsuddeen@gmail.com from the address you registered with, and we will help you get back in.
          </p>

          <div className="mt-8 border-t border-border pt-6 text-center text-xs">
            <Link
              to="/sign-in"
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" /> Back to Sign In
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
