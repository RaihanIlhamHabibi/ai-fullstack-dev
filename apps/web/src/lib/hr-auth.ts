import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, getHrAccount } from './api';

export async function requireHrSession(nextPath: string): Promise<string> {
  const token = (await cookies()).get('ats_hr_session')?.value;
  const loginUrl = `/hr/login?next=${encodeURIComponent(nextPath)}`;
  if (!token) redirect(loginUrl);

  try {
    await getHrAccount(token);
    return token;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect(loginUrl);
    throw error;
  }
}
