import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/auth/AuthShell";

export default function Page() {
  return (
    <AuthShell title="Join your neighborhood." subtitle="Make an account to borrow tools or share the ones gathering dust.">
      <SignUp />
    </AuthShell>
  );
}
