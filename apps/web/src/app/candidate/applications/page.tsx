import { CandidateApplications } from '@/components/CandidateApplications';
import { PageHeading } from '@/components/ui';

export default function CandidateApplicationsPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeading
        title="Status lamaran"
        description="Lihat keputusan HR untuk lamaran yang dikirim dengan akun ini."
      />
      <CandidateApplications />
    </div>
  );
}
