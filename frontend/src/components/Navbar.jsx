import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isLoginPage = location.pathname === '/' || location.pathname === '/login';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true, state: { message: 'Logged out successfully.' } });
  };

  const getDashboardPath = () => {
    if (hasRole('other_beneficiary')) return '/my-profile';
    if (hasRole('supervisor')) return '/supervisor-dashboard';
    if (hasRole('parent')) return '/parent-dashboard';
    return '/worker-dashboard';
  };

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <h1>Poshan<span>AI</span></h1>
      </div>
      {user && !isLoginPage && <div className="navbar-menu">
        <a href={getDashboardPath()}>Dashboard</a>
        {hasRole('worker') && <a href="/beneficiaries">Beneficiaries</a>}
        {hasRole(['worker', 'supervisor']) && <a href="/reports">Reports</a>}
        {hasRole(['worker', 'parent']) && <a href="/chatbot">Chatbot</a>}
        {hasRole('supervisor') && <a href="/map">GIS Map</a>}
        <span className="user-info">{hasRole('other_beneficiary') ? 'Other Beneficiary' : 'Welcome, ' + (user?.name || 'User')}</span>
        <button onClick={handleLogout} className="logout-btn">Logout</button>
      </div>}
    </nav>
  );
};

export default Navbar;
