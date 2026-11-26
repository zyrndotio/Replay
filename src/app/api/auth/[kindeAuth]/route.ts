import { handleAuth } from "@kinde-oss/kinde-auth-nextjs/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ kindeAuth: string }> }
) {
  const { kindeAuth } = await params;
  const authHandler = handleAuth(request, kindeAuth) as unknown as Promise<Response>;
  return authHandler;
}
