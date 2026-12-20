import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { Banner, Field, Layout, Loading } from '../components';

export default function Register() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState(() => searchParams.get('role') === 'owner' ? 'owner' : 'worker');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    password: '',
    shopName: '',
    shopType: 'retail',
    shopAddress: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <Layout><Loading /></Layout>;
  if (user) return <Navigate to={user.role === 'owner' ? '/owner/jobs' : '/worker/jobs'} replace />;

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const body = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      password: form.password,
      role,
    };
    if (role === 'owner') {
      body.shopName = form.shopName.trim();
      body.shopType = form.shopType;
      body.shopAddress = form.shopAddress.trim();
    }
    try {
      const account = await register(body);
      navigate(account.role === 'owner' ? '/owner/jobs' : '/worker/jobs');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout>
      <div className="auth-layout register-layout">
        <section className="auth-story">
          <p className="eyebrow">GOOD PEOPLE, GOOD WORK</p>
          <h2>Start with one good connection.</h2>
          <p>EXTRA HANDS brings nearby workers and neighbourhood shops together for short, useful shifts.</p>
          <ul className="auth-points">
            <li><span>✓</span> Pick the account that suits you</li>
            <li><span>✓</span> Share only the details you need</li>
            <li><span>✓</span> Get started in a few minutes</li>
          </ul>
          <div className="auth-story-note"><span>✳</span><p>A little help can make a busy day feel lighter.</p></div>
          <div className="auth-story-shape auth-story-shape-one" />
          <div className="auth-story-shape auth-story-shape-two" />
        </section>
        <section className="auth-card">
          <div className="auth-heading">
            <p className="eyebrow">LET’S GET YOU STARTED</p>
            <h1>Create your account</h1>
            <p>Choose how you’d like to use EXTRA HANDS.</p>
          </div>
          <Banner message={error} />
          <form className="form" onSubmit={onSubmit}>
            <div className="role-pick" aria-label="Account type">
              <label className={role === 'worker' ? 'picked' : ''}>
                <input type="radio" name="role" value="worker" checked={role === 'worker'} onChange={() => setRole('worker')} />
                <span className="role-icon" aria-hidden="true">✦</span>
                <span><strong>Find work</strong><small>I’m looking for a shift</small></span>
              </label>
              <label className={role === 'owner' ? 'picked' : ''}>
                <input type="radio" name="role" value="owner" checked={role === 'owner'} onChange={() => setRole('owner')} />
                <span className="role-icon" aria-hidden="true">⌂</span>
                <span><strong>Hire help</strong><small>I have a shop or business</small></span>
              </label>
            </div>
            <Field label="Name">
              <input autoComplete="name" placeholder="Your name" value={form.name} onChange={(e) => setField('name', e.target.value)} required />
            </Field>
            <Field label="Phone number">
              <input inputMode="numeric" autoComplete="tel" pattern="\d{10}" maxLength={10} placeholder="10-digit phone number" value={form.phone} onChange={(e) => setField('phone', e.target.value)} required />
            </Field>
            <Field label="Password">
              <input type="password" autoComplete="new-password" minLength={6} placeholder="At least 6 characters" value={form.password} onChange={(e) => setField('password', e.target.value)} required />
            </Field>
            {role === 'owner' && (
              <div className="shop-fields">
                <Field label="Shop name">
                  <input placeholder="Your shop or business" value={form.shopName} onChange={(e) => setField('shopName', e.target.value)} required />
                </Field>
                <Field label="Shop type">
                  <select value={form.shopType} onChange={(e) => setField('shopType', e.target.value)}>
                    <option value="retail">Retail</option>
                    <option value="bakery">Bakery</option>
                  </select>
                </Field>
                <Field label="Shop address">
                  <input placeholder="Street, area, city" value={form.shopAddress} onChange={(e) => setField('shopAddress', e.target.value)} required />
                </Field>
              </div>
            )}
            <button className="btn auth-submit" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'} <span aria-hidden="true">→</span></button>
          </form>
          <p className="switch">Already registered? <Link to="/login">Log in</Link></p>
        </section>
      </div>
    </Layout>
  );
}
