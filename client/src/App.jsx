import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { Layout, Loading } from './components';
import Login from './pages/Login';
import Register from './pages/Register';
import OwnerJobs from './pages/OwnerJobs';
import PostJob from './pages/PostJob';
import OwnerJobDetail from './pages/OwnerJobDetail';
import NearbyJobs from './pages/NearbyJobs';
import WorkerJobDetail from './pages/WorkerJobDetail';
import MyApplications from './pages/MyApplications';

function homePath(user) {
  return user.role === 'owner' ? '/owner/jobs' : '/worker/jobs';
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <Layout>
        <Loading />
      </Layout>
    );
  }
  if (!user) return <LandingPage />;
  return <Navigate to={homePath(user)} replace />;
}

function LandingPage() {
  const categories = [
    { icon: '🛍️', name: 'Retail shifts', detail: 'A few extra hands on the shop floor', tone: 'mint' },
    { icon: '🥐', name: 'Bakery shifts', detail: 'Prep, packing, and a busy counter', tone: 'peach' },
    { icon: '📦', name: 'Stock & pack', detail: 'Get orders ready and shelves set', tone: 'blue' },
    { icon: '🎪', name: 'One-off help', detail: 'Short shifts for a busy day', tone: 'yellow' },
  ];

  return (
    <Layout>
      <div className="landing">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> LOCAL WORK, CLOSE TO HOME</p>
            <h1>Extra hands for the hours that matter.</h1>
            <p className="hero-lede">
              Find a short shift nearby, or find the right person to help your shop through a busy day.
            </p>
            <div className="hero-actions">
              <Link className="btn hero-primary" to="/register?role=worker">Find a shift <span aria-hidden="true">→</span></Link>
              <Link className="btn hero-secondary" to="/register?role=owner">Post a job</Link>
            </div>
            <p className="hero-note">Flexible local work. Clear pay. Simple applications.</p>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="art-sun" />
            <div className="art-spark art-spark-one">✦</div>
            <div className="art-spark art-spark-two">✳</div>
            <div className="art-orbit"><span>EH</span></div>
            <div className="art-person art-person-one"><span /></div>
            <div className="art-person art-person-two"><span /></div>
            <div className="shift-card">
              <span className="shift-card-kicker"><span /> EXAMPLE SHORT SHIFT</span>
              <strong>Weekend shop helper</strong>
              <span className="shift-card-meta">Flexible hours · Pay shown upfront</span>
              <div className="shift-card-footer"><span className="mini-avatars">● ● ●</span><span>Good work, nearby</span></div>
            </div>
            <div className="art-location">⌖ &nbsp; Around your neighbourhood</div>
          </div>
        </section>

        <section className="category-section" aria-labelledby="category-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A GOOD PLACE TO START</p>
              <h2 id="category-heading">What kind of shift are you looking for?</h2>
            </div>
            <p>Explore the kinds of local work EXTRA HANDS is made for.</p>
          </div>
          <div className="category-grid">
            {categories.map((category) => (
              <Link className="category-card" to="/register?role=worker" key={category.name}>
                <span className={`category-icon ${category.tone}`} aria-hidden="true">{category.icon}</span>
                <span className="category-name">{category.name}</span>
                <span className="category-detail">{category.detail}</span>
                <span className="category-arrow" aria-hidden="true">↗</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="promise-section">
          <div className="promise-copy">
            <p className="eyebrow">MADE FOR REAL NEIGHBOURHOODS</p>
            <h2>Good work should feel straightforward.</h2>
            <p className="section-copy">Short shifts work best when everyone knows what to expect.</p>
            <ul className="promise-list">
              <li><span className="promise-check">✓</span><span><strong>See the pay first</strong><small>Know the amount before you apply.</small></span></li>
              <li><span className="promise-check">✓</span><span><strong>Find work close by</strong><small>Browse open shifts around your area.</small></span></li>
              <li><span className="promise-check">✓</span><span><strong>Keep it simple</strong><small>Apply to a shift in just a few steps.</small></span></li>
            </ul>
          </div>
          <aside className="promo-card">
            <span className="promo-kicker">FOR SHOPS & WORKERS</span>
            <div className="promo-decoration promo-decoration-one" />
            <div className="promo-decoration promo-decoration-two" />
            <div className="promo-content">
              <span className="promo-mark">EH</span>
              <h2>When a little help makes a big day.</h2>
              <p>Meet the people and neighbourhood shops that make your community go.</p>
              <Link className="promo-link" to="/register">Get started <span aria-hidden="true">→</span></Link>
            </div>
          </aside>
        </section>

        <section className="spotlight-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">SMALL SHIFTS, REAL IMPACT</p>
              <h2>There’s room for an extra hand.</h2>
            </div>
            <p>Whether you’re picking up hours or sharing the workload, start right here.</p>
          </div>
          <div className="spotlight-grid">
            <article className="spotlight-card spotlight-green"><span className="spotlight-number">01</span><div><h3>For workers</h3><p>Choose a nearby shift that fits your day.</p><Link to="/register?role=worker">Find your next shift <span aria-hidden="true">→</span></Link></div></article>
            <article className="spotlight-card spotlight-coral"><span className="spotlight-number">02</span><div><h3>For local shops</h3><p>Get help when a busy day needs it.</p><Link to="/register?role=owner">Post a short job <span aria-hidden="true">→</span></Link></div></article>
            <article className="spotlight-card spotlight-lilac"><span className="spotlight-number">03</span><div><h3>For the community</h3><p>Keep good work and good people close.</p><Link to="/register">Join EXTRA HANDS <span aria-hidden="true">→</span></Link></div></article>
          </div>
        </section>
      </div>
    </Layout>
  );
}

function RequireAuth({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <Layout>
        <Loading />
      </Layout>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={homePath(user)} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/owner/jobs" element={<RequireAuth role="owner"><OwnerJobs /></RequireAuth>} />
      <Route path="/owner/jobs/new" element={<RequireAuth role="owner"><PostJob /></RequireAuth>} />
      <Route path="/owner/jobs/:id" element={<RequireAuth role="owner"><OwnerJobDetail /></RequireAuth>} />
      <Route path="/worker/jobs" element={<RequireAuth role="worker"><NearbyJobs /></RequireAuth>} />
      <Route path="/worker/jobs/:id" element={<RequireAuth role="worker"><WorkerJobDetail /></RequireAuth>} />
      <Route path="/worker/applications" element={<RequireAuth role="worker"><MyApplications /></RequireAuth>} />
      <Route path="*" element={<Layout><p className="status-line">Page not found.</p></Layout>} />
    </Routes>
  );
}
