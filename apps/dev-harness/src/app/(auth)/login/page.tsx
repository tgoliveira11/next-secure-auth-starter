import { LoginPage } from "@tgoliveira/secure-auth/react";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function Page(props: Props) {
  return process.env.AUTH_TEST_AUTOSUBMIT === "true" ? <SavedLogin {...props} /> : <LoginPage />;
}

async function SavedLogin({ searchParams }: Props) {
  const params = await searchParams;
  return <LoginPage twoStep autoSubmitSavedLogin initialPasswordStep={params.step === "password"} />;
}
