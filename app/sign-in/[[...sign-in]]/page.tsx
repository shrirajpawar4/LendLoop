import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/auth/AuthShell";

export default function Page() {
  return (
    <AuthShell title="Welcome back to the shelf." subtitle="Sign in to request tools, answer neighbors and keep track of loans.">
      <SignIn />
    </AuthShell>
  );
}
