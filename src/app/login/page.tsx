import Brand from "@/components/Brand";
import LoginForm from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="card w-full max-w-sm space-y-4 shadow-sm">
        <Brand />
        <h1 className="text-lg font-black text-navy">Sign in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
