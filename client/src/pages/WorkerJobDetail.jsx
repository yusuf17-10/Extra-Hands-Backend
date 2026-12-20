import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { Banner, JobSummary, Layout, Loading, ErrorNote, Status } from '../components';

export default function WorkerJobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load(silent) {
      if (!silent) setLoading(true);
      try {
        const [nextJob, mine] = await Promise.all([
          api(`/api/jobs/${id}`),
          api('/api/applications/mine'),
        ]);
        if (!cancelled) {
          setJob(nextJob);
          setApplication(mine.find((item) => String(item.jobId) === String(id)) || null);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load(tick > 0);
    const timer = setInterval(() => setTick((n) => n + 1), 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, tick]);

  async function act(path, method) {
    setBusy(true);
    setActionError('');
    try {
      await api(path, { method });
      setTick((n) => n + 1);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const openForApply = job && job.status === 'open' && new Date(job.startTime) > new Date() && !application;

  return (
    <Layout>
      {loading && <Loading />}
      {!loading && error && <ErrorNote message={error} onRetry={() => setTick((n) => n + 1)} />}
      {job && !error && (
        <>
          <JobSummary job={job} />
          <Banner message={actionError} />
          {application && (
            <p className="meta">Your application is <Status value={application.status} />.</p>
          )}
          {job.owner?.phone && (
            <p className="contact">Owner {job.owner.name} · {job.owner.phone}</p>
          )}
          {openForApply && (
            <button className="btn" type="button" disabled={busy} onClick={() => act(`/api/jobs/${id}/apply`, 'POST')}>
              {busy ? 'Applying…' : 'Apply'}
            </button>
          )}
          {application?.status === 'pending' && (
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => act(`/api/applications/${application._id}/withdraw`, 'PATCH')}>
              Withdraw
            </button>
          )}
          {application && application.status !== 'pending' && job.status === 'open' && (
            <p className="meta">You cannot apply to this job again.</p>
          )}
        </>
      )}
    </Layout>
  );
}
