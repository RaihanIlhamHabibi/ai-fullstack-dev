import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth, HR_EMAIL } from '../../../api/src/lib/hr-auth';

export async function requireHrSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.email !== HR_EMAIL) redirect('/hr/login');
  return session;
}
