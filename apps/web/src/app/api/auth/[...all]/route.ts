import { toNextJsHandler } from 'better-auth/next-js';
import { auth, ensureHrAccount } from '../../../../../../api/src/lib/hr-auth';

const handler = toNextJsHandler(auth);
export const GET = handler.GET;

export async function POST(request: Request) {
  if (new URL(request.url).pathname === '/api/auth/sign-in/email') {
    try {
      await ensureHrAccount();
    } catch (error) {
      console.error('HR account setup failed:', error);
      return Response.json({ message: 'Login sementara tidak tersedia.' }, { status: 503 });
    }
  }
  return handler.POST(request);
}
