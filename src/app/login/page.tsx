import LoginForm from "./login-form";

type Props = {
  searchParams: Promise<{ mode?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <LoginForm
      initialMode={params.mode === "signup" ? "signup" : "login"}
      initialError={
        params.error === "oauth"
          ? "Google sign-in was not completed. Check the Google provider setup in Supabase, then try again."
          : params.error === "signout"
            ? "Sign-out could not be completed. Please try again."
            : ""
      }
    />
  );
}
