import { HrLoginForm } from '@/components/HrLoginForm';
import { PageHeading } from '@/components/ui';

export default function HrLoginPage() {
  return (
    <div className="mx-auto max-w-lg">
      <PageHeading title="Login HR" description="Masuk dengan akun HR untuk mengelola lowongan dan meninjau kandidat." />
      <HrLoginForm />
    </div>
  );
}
