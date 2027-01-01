import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Sidebar = ({ role }) => {
  const { user } = useAuth();
  const location = useLocation();
  const menuItems = {
    worker: [
      { name: 'Dashboard', path: '/worker-dashboard' },
      { name: 'Beneficiaries', path: '/beneficiaries' },
      { name: 'Health & WHO Growth', path: '/health' },
      { name: 'Maternal Health', path: '/maternal' },
      { name: 'Nutrition', path: '/nutrition' },
      { name: 'Vaccination', path: '/vaccination' },
      { name: 'Attendance', path: '/attendance' },
      { name: 'OCR Upload', path: '/ocr' },
      { name: 'Alerts', path: '/alerts' },
      { name: 'Reports', path: '/reports' },
    ],
    supervisor: [
      { name: 'Dashboard', path: '/supervisor-dashboard' },
      { name: 'Beneficiaries', path: '/beneficiaries' },
      { name: 'Maternal Health', path: '/maternal' },
      { name: 'Centres', path: '/centres' },
      { name: 'Statistics', path: '/statistics' },
      { name: 'Reports', path: '/reports' },
      { name: 'Centre Map', path: '/map' },
      { name: 'Alerts', path: '/alerts' },
    ],
    parent: [
      { name: 'Dashboard', path: '/parent-dashboard' },
      { name: 'Child Profile', path: '/child-profile' },
      { name: 'Health Records', path: '/health' },
      { name: 'Nutrition', path: '/nutrition' },
      { name: 'Vaccination', path: '/vaccination' },
      { name: 'Attendance', path: '/attendance' },
      { name: 'Alerts & Recommendations', path: '/recommendations' },
    ]
  };

  const activeRole = user?.role || role || 'worker';
  const items = menuItems[activeRole] || menuItems.worker;

  return (
    <div className="sidebar">
      <ul className="sidebar-menu">
        {items.map((item) => (
          <li key={item.path}>
            <Link to={item.path} className={location.pathname === item.path ? 'active' : undefined}>{item.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Sidebar;
