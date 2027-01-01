import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import { Category } from './OtherBeneficiary';

function PasswordInput({ name, ...props }) {
  const [visible, setVisible] = useState(false);
  const action = visible ? 'Hide' : 'Show';
  return (
    <>
      <input {...props} id={name} name={name} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={action + (name === 'password' ? ' password' : ' password confirmation')}
        onClick={() => setVisible(current => !current)}
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M2 12Q12 -4 22 12Q12 28 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M3 3L21 21" />}
        </svg>
      </button>
    </>
  );
}

const Login = () => {
  const [formData, setFormData] = useState({
    identifier: '',
    password: '',
    role: 'worker', name: '', email: '', phone: '', confirmPassword: '', workerId: '', centreId: '', beneficiaryId: ''
  });
  const [mode, setMode] = useState('login');
  const [notice, setNotice] = useState('');
  const recovery = mode === 'forgot' || mode === 'reset';
  function changeMode(next) {
    setMode(next);
    setError('');
    setNotice('');
    setFormData(prev => ({ ...prev, password: '', confirmPassword: '', code: '',
      email: next === 'forgot' && mode === 'login' ? (prev.identifier.includes('@') ? prev.identifier : '') : prev.email }));
  }

  async function recover(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const { email, password, confirmPassword, code } = formData;
    try {
      if (mode === 'forgot') {
        const result = await authAPI.forgotPassword(email);
        changeMode('reset');
        setNotice(result.message);
      } else {
        const result = await authAPI.resetPassword({ email, password, confirmPassword, code });
        changeMode('login');
        setFormData(prev => ({ ...prev, identifier: email }));
        setNotice(result.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    let result;
    try {
      if (mode === 'register') {
        const registration = await authAPI.register(formData);
        if (registration.approvalStatus === 'pending') {
          changeMode('login');
          setFormData(prev => ({ ...prev, identifier: prev.email }));
          setNotice(registration.message);
          setLoading(false);
          return;
        }
      }
      result = await login(mode === 'login'
        ? { identifier: formData.identifier, password: formData.password }
        : { identifier: formData.email, password: formData.password });
    } catch (err) {
      result = { success: false, message: err.message };
    }
    
    if (result.success) {
      // Redirect based on role
      const roleDashboard = {
        other_beneficiary: '/my-profile',
        worker: '/worker-dashboard',
        supervisor: '/supervisor-dashboard',
        parent: '/parent-dashboard'
      };
      
      // Use the user role from login response
      const userRole = result.user?.role || formData.role;
      navigate(roleDashboard[userRole] || '/worker-dashboard');
    } else {
      setError(result.message || 'Login failed. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <Navbar />
      <div className="login-container">
        <div className="login-box">
          <h2>{{ login: 'PoshanAI Login', register: 'Create Account', forgot: 'Forgot password?', reset: 'Reset password' }[mode]}</h2>
          {notice && <p role="status" className="success-message login-status-message">{notice}</p>}
          {recovery ? <form onSubmit={recover}>
            <div className="form-group">
              <label htmlFor="resetEmail">Registered email</label>
              <input id="resetEmail" name="email" type="email" autoComplete="email" required
                value={formData.email} readOnly={loading || mode === 'reset'} onChange={handleChange} />
            </div>
            {mode === 'reset' && <>
              <div className="form-group">
                <label htmlFor="code">Verification code</label>
                <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
                  maxLength={6} placeholder="6-digit code" required value={formData.code} onChange={handleChange} />
              </div>
              {['password', 'confirmPassword'].map(name => <div key={name} className="form-group">
                <label htmlFor={name}>{name === 'password' ? 'New password' : 'Confirm new password'}</label>
                <div className="login-input-wrap">
                  <PasswordInput name={name} autoComplete="new-password" placeholder="At least 8 characters"
                    minLength={8} required value={formData[name]} onChange={handleChange} />
                </div>
              </div>)}
            </>}
            {error && <div role="alert" className="error-message">{error}</div>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? 'Please wait...' : mode === 'forgot' ? 'Send verification code' : 'Reset password'}
            </button>
            {mode === 'reset' && <p className="auth-mode-prompt"><button type="button" disabled={loading}
              className="auth-mode-toggle" onClick={() => changeMode('forgot')}>Change email or resend after 60 seconds</button></p>}
            <p className="auth-mode-prompt"><button type="button" disabled={loading} className="auth-mode-toggle"
              onClick={() => changeMode('login')}>Back to login</button></p>
          </form> : <>
          {location.state?.message && <div className="success-message login-status-message" role="status">{location.state.message}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              {mode === 'register' && <>
                <div className="form-group"><label htmlFor="role">Account type</label><select id="role" name="role" value={formData.role} onChange={handleChange}><option value="supervisor">Supervisor</option><option value="worker">Anganwadi Worker</option><option value="parent">Parent</option><option value="other_beneficiary">Other Beneficiary</option></select></div>
                {formData.role === 'other_beneficiary' && <>
                  <p>Your Anganwadi worker must approve your application before you can sign in.</p>
                  <div className="form-group"><label htmlFor="centreId">Centre ID</label><input id="centreId" name="centreId" placeholder="Ask your Anganwadi worker" value={formData.centreId} onChange={handleChange} required /></div>
                  <Category value={formData.category} onChange={handleChange} />
                </>}
                <div className="form-group"><label>Full Name</label><input name="name" value={formData.name} onChange={handleChange} autoComplete="name" required /></div>
                <div className="form-group"><label>Email</label><input type="email" name="email" value={formData.email} onChange={handleChange} autoComplete="email" required /></div>
                <div className="form-group"><label>Phone Number</label><input type="tel" name="phone" value={formData.phone} onChange={handleChange} autoComplete="tel" required /></div>
                {formData.role === 'worker' && <><div className="form-group"><label>Anganwadi Worker ID</label><input name="workerId" value={formData.workerId} onChange={handleChange} required /></div><div className="form-group"><label>Centre ID</label><input name="centreId" value={formData.centreId} onChange={handleChange} required /></div></>}
                {formData.role === 'parent' && <div className="form-group"><label>Beneficiary ID</label><input name="beneficiaryId" value={formData.beneficiaryId} onChange={handleChange} required /></div>}
              </>}
              {mode === 'login' && <label>Email or Phone Number</label>}
              {mode === 'login' && <>
              <div className="login-input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24 11.4 11.4 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17.97 17.97 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.57 1 1 0 0 1-.25 1z" /></svg>
                <input
                  type="text"
                  name="identifier"
                  value={formData.identifier}
                  onChange={handleChange}
                  placeholder="Enter your phone number or email"
                  autoComplete="username"
                  required
                />
              </div>
              </>}
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="login-input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2ZM10 7a2 2 0 1 1 4 0v2h-4Zm7 13H7v-9h10Zm-5-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /></svg>
                <PasswordInput key={mode}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'register' ? 8 : undefined}
                  required
                />
              </div>
            </div>
            {mode === 'register' && (
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <div className="login-input-wrap">
                  <PasswordInput
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    autoComplete="new-password"
                    required
                  />
                </div>
              </div>
            )}
            {mode === 'login' && <div style={{ textAlign: 'right', marginBottom: 14 }}>
              <button type="button" disabled={loading} className="auth-mode-toggle" onClick={() => changeMode('forgot')}>Forgot password?</button>
            </div>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? (mode === 'login' ? 'Logging in...' : 'Creating account...') : mode === 'login' ? 'Login' : 'Create Account'}
            </button>
            {error && <div className="error-message">{error}</div>}
          </form>
          <p className="auth-mode-prompt">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button type="button" disabled={loading} className="auth-mode-toggle" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Sign up' : 'Back to login'}
            </button>
          </p>
          </>}
        </div>
      </div>
    </div>
  );
};

export default Login;
