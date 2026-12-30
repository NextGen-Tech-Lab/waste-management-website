import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import CitizenContact from '../components/CitizenContact.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../utils/useAuth.js';
import './Login.css';

const help = {
  'Privacy Policy': 'This student demo stores profile details, reports, uploads and comments in MongoDB Atlas. Reports may include coordinates. Comments are visible to other users. Drafts stay on this device. Maps and embedded videos connect to third-party services. Use fictional data only.',
  'Terms of Service': 'This is a student simulation. Reports stay in the demo and do not request a municipal pickup. For real issues, use Contact Us to reach the city directly.',
  Accessibility: 'Use Tab and Shift+Tab to move between controls, Enter to activate links and Escape to dismiss dialogs. You can search by place name without sharing your location.',
  Sitemap: <nav aria-label="Sitemap">{[['Register','/register'],['Schemes','/schemes'],['Impact','/impact'],['Resources','/resources'],['Calculators','/resources/tools-calculators']].map(([label, path]) => <p key={path}><a href={path}>{label}</a></p>)}</nav>,
};

const Login = () => {
  const [topic, setTopic] = useState(null);
  const navigate = useNavigate();
  const { login, logout } = useAuth();

  const [activeForm, setActiveForm] = useState('citizen');
  const [citizenData, setCitizenData] = useState({ email: '', password: '' });
  const [adminData, setAdminData] = useState({ email: '', password: '' });
  const [citizenError, setCitizenError] = useState('');
  const [adminError, setAdminError] = useState('');
  const [loadingRole, setLoadingRole] = useState('');

  const setLoading = (role, value) => {
    setLoadingRole(value ? role : '');
  };

  const handleCitizenChange = (e) => {
    const { name, value } = e.target;
    setCitizenData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAdminChange = (e) => {
    const { name, value } = e.target;
    setAdminData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCitizenLogin = async (e) => {
    e.preventDefault();
    setCitizenError('');
    setAdminError('');
    setLoading('citizen', true);

    try {
      const email = citizenData.email.trim().toLowerCase();
      const password = citizenData.password.trim();
      const authResult = await login(email, password);

      // Check if the authenticated account is actually an admin.
      // The login response always includes the user role.
      const role = authResult?.user?.role;
      if (role === 'admin') {
        // Log the session out immediately so the admin token isn't left active.
        logout();
        setCitizenError(
          '⚠️ These are admin credentials. Please click the "Admin" tab above to log in as an administrator.'
        );
        return;
      }

      navigate('/user/dashboard');
    } catch (err) {
      setCitizenError(err.response?.data?.message || err.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading('citizen', false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setCitizenError('');
    setAdminError('');
    setLoading('admin', true);

    try {
      const email = adminData.email.trim().toLowerCase();
      const password = adminData.password.trim();
      const authResult = await login(email, password);
      const isAdmin = authResult?.user?.role === 'admin';
      if (!isAdmin) {
        // Log the session out immediately so the citizen token isn't left active.
        logout();
        setAdminError(
          '⚠️ These are citizen credentials. Please click the "Citizen" tab above to log in as a regular user.'
        );
        return;
      }
      navigate('/admin/dashboard');
    } catch (err) {
      setAdminError(err.response?.data?.message || err.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading('admin', false);
    }
  };

  const loginError = activeForm === 'citizen' ? citizenError : adminError;
  const isLoading = loadingRole === activeForm;
  // Amber style for "wrong tab" messages, red for actual invalid-credentials
  const isRoleMismatch = loginError.startsWith('⚠️');

  return (
    <div className="login-page">
      <header className="login-header">
        <div className="brand">
          <span className="material-symbols-outlined" style={{ color: '#1b5e20', fontSize: '30px' }}>
            public
          </span>
          <div>
            <div className="brand-title">EcoManage India</div>
            <div className="brand-subtitle">Public Waste Management Portal</div>
          </div>
        </div>
        <nav className="top-nav-links">
          <a href="#" onClick={(e) => { e.preventDefault(); navigate('/schemes'); }}>Schemes</a>
          <a href="#" onClick={(e) => { e.preventDefault(); navigate('/impact'); }}>Impact</a>
          <a href="#" onClick={(e) => { e.preventDefault(); navigate('/resources'); }}>Resources</a>
          <button type="button" onClick={() => navigate('/register')}>Sign Up</button>
        </nav>
      </header>

      <main className="login-main">
        <section className="hero">
          <h1>
            Cleaner Cities, <br />
            <span>Sustainable Tomorrow.</span>
          </h1>
          <p>
            Supporting local bodies and citizens for cleaner cities through technology-driven waste monitoring and
            policy frameworks.
          </p>
        </section>

        <section className="single-login-shell">
          <div className="toggle-bar">
            <button
              type="button"
              className={activeForm === 'citizen' ? 'toggle-btn active' : 'toggle-btn'}
              onClick={() => {
                setActiveForm('citizen');
                setCitizenError('');
                setAdminError('');
              }}
            >
              Citizen
            </button>
            <button
              type="button"
              className={activeForm === 'admin' ? 'toggle-btn active' : 'toggle-btn'}
              onClick={() => {
                setActiveForm('admin');
                setCitizenError('');
                setAdminError('');
              }}
            >
              Admin
            </button>
          </div>

          {activeForm === 'citizen' ? (
            <form className="single-form" onSubmit={handleCitizenLogin}>
              <h2>Citizen sign-in</h2>
              <div className="form-group">
                <label htmlFor="citizenEmail">Email Address</label>
                <input
                  id="citizenEmail"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={citizenData.email}
                  onChange={handleCitizenChange}
                  placeholder="Your email"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="citizenPass">Password</label>
                <input
                  id="citizenPass"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={citizenData.password}
                  onChange={handleCitizenChange}
                  placeholder="Password"
                  required
                />
              </div>

              {import.meta.env.DEV && <div className="inline-action-row">
                <span className="register-link muted">Demo citizen login: arjun.krishnan@ecocity.in / 123456</span>
              </div>}

              {loginError && (
                <div className={`error-box${isRoleMismatch ? ' error-box--warn' : ''}`}>{loginError}</div>
              )}

              <button className="login-btn citizen" type="submit" disabled={isLoading}>
                {isLoading ? 'Authenticating...' : 'Sign In'}
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  arrow_forward
                </span>
              </button>

              <div className="inline-action-row">
                <a
                  className="register-link"
                  href="/register"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/register');
                  }}
                >
                  New citizen? Register here
                </a>
              </div>
            </form>
          ) : (
            <form className="single-form" onSubmit={handleAdminLogin}>
              <h2>Administrator sign-in</h2>
              <div className="form-group">
                <label htmlFor="adminEmail">Official Email</label>
                <input
                  id="adminEmail"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={adminData.email}
                  onChange={handleAdminChange}
                  placeholder="Your work email"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="adminPass">Password</label>
                <input
                  id="adminPass"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={adminData.password}
                  onChange={handleAdminChange}
                  placeholder="••••"
                  required
                />
              </div>

              {loginError && (
                <div className={`error-box${isRoleMismatch ? ' error-box--warn' : ''}`}>{loginError}</div>
              )}

              <button className="login-btn admin" type="submit" disabled={isLoading}>
                {isLoading ? 'Authenticating...' : 'Secure Access'}
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  lock
                </span>
              </button>

              {import.meta.env.DEV && <div className="inline-action-row">
                <a className="register-link muted" href="#" onClick={(e) => e.preventDefault()}>
                  Demo admin login: meera.iyer@ecocity.in / 123456
                </a>
              </div>}
            </form>
          )}
        </section>
      </main>

      <footer className="login-footer">
        <div className="footer-inner">
          <div>
            <div className="footer-brand">EcoManage India</div>
            <p className="footer-copy">
              © 2026 EcoManage India. Student demonstration · Use sample data only.
            </p>
          </div>
          <div className="footer-links">
            {Object.keys(help).map(key => <button key={key} onClick={() => setTopic(key)}>{key}</button>)}
            <CitizenContact publicLink />
            <Dialog open={Boolean(topic)} onClose={() => setTopic(null)} fullWidth maxWidth="sm">
              <DialogTitle>{topic}</DialogTitle>
              <DialogContent dividers>{help[topic]}</DialogContent>
              <DialogActions><Button onClick={() => setTopic(null)}>Close</Button></DialogActions>
            </Dialog>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Login;
