import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { BackButton } from "../components/BackButton";
import { SeoHead } from "../components/SeoHead";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <SeoHead
        title="Reset Password — RecruitmentAlert"
        description="How to get back into your RecruitmentAlert account if you are locked out."
        canonicalUrl="/forgot-password"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center px-6 py-16 outline-none">
        <div className="w-full max-w-md rounded-[18px] bg-muted/50 p-8 relative">
          <div className="mb-4">
            <BackButton to="/sign-in" label="Back to Sign In" />
          </div>
          <div className="text-center mb-8">
            <div className="mx-auto grid size-10 place-items-center rounded-[10px] bg-muted/50 text-primary">
              <ShieldCheck className="size-5" />
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground">Reset password</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Resetting your password by email is not switched on yet.
            </p>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">
            No email has been sent — this service is not running yet. If you are locked out of your account, email us from the address you registered with, and we will help you get back in.
          </p>
          <a href="mailto:contact@recruitmentalert.com.ng" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38] mt-5">
            <span>Email us</span>
            <span aria-hidden="true">›</span>
          </a>
          <p className="mt-2 text-center text-[13px] text-muted-foreground">contact@recruitmentalert.com.ng</p>

          <div className="mt-8 border-t border-border pt-6 text-center text-sm">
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
