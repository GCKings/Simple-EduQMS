import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  User,
  Calendar,
  ChevronDown,
  LogOut,
  Shield,
  Settings,
  Share2,
  Menu
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Navbar = ({ onToggleSidebar, sidebarOpen }) => {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareText, setShareText] = useState('Compartir (Público/Local)');
  const menuRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
  };

  const navigateToShareSettings = () => {
    setMenuOpen(false);
    navigate('/settings', { state: { openShare: true } });
  };

  const initials = user?.initials || user?.name?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U';

  return (
    <header className="navbar glass">
      <div className="navbar-left">
        <button className="menu-toggle-btn" onClick={onToggleSidebar}>
          <Menu size={24} />
        </button>
        <div className="navbar-search">
          <Search size={18} className="search-icon" />
          <input type="text" placeholder="Buscar procesos, riesgos o documentos..." />
        </div>
      </div>

      <div className="navbar-actions">
        <button className="nav-action-btn">
          <Calendar size={20} />
        </button>
        <button className="nav-action-btn notification">
          <Bell size={20} />
          <span className="dot"></span>
        </button>

        <div className="user-profile-wrap" ref={menuRef}>
          <div className="user-profile" onClick={() => setMenuOpen(v => !v)}>
            <div className="user-avatar">
              <span className="avatar-initials">{initials}</span>
            </div>
            <div className="user-info">
              <span className="user-name">{user?.name || 'Usuario'}</span>
              <span className="user-role">{isAdmin ? 'Administrador' : user?.type || 'Usuario'}</span>
            </div>
            <ChevronDown size={14} className={`chevron ${menuOpen ? 'open' : ''}`} />
          </div>

          {menuOpen && (
            <div className="user-dropdown">
              <div className="dropdown-header">
                <div className="dh-avatar">{initials}</div>
                <div>
                  <div className="dh-name">{user?.name}</div>
                  <div className="dh-email">{user?.email}</div>
                </div>
              </div>
              <div className="dropdown-divider" />
              <button
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings', { state: { editProfile: true, userId: user.id } });
                }}
              >
                <User size={15} />
                <span>{isAdmin ? 'Administrador del Sistema' : 'Editar Perfil'}</span>
              </button>
              <div className="dropdown-divider" />
              {isAdmin && (
                <button 
                  className="dropdown-item" 
                  onClick={navigateToShareSettings}
                >
                  <Share2 size={15} />
                  <span>Compartir Acceso</span>
                </button>
              )}
              <button className="dropdown-item danger" onClick={handleLogout}>
                <LogOut size={15} />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        .navbar {
          height: 70px;
          width: 100%;
          position: fixed;
          top: 0;
          right: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 2rem;
          z-index: 90;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          transition: padding-left 0.3s ease;
        }

        @media (min-width: 1025px) {
          .navbar {
            padding-left: ${sidebarOpen ? 'calc(260px + 2rem)' : '2rem'};
          }
        }

        .navbar-left {
          display: flex;
          align-items: center;
          gap: 1.5rem;
        }

        .menu-toggle-btn {
          background: transparent;
          border: none;
          color: var(--color-text);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0.5rem;
          border-radius: var(--radius-sm);
          transition: var(--transition);
        }

        .menu-toggle-btn:hover {
          background: rgba(255, 255, 255, 0.05);
          color: #007AFF;
        }

        .navbar-search {
          display: flex;
          align-items: center;
          background: rgba(255, 255, 255, 0.05);
          padding: 0.6rem 1rem;
          border-radius: var(--radius-sm);
          width: 350px;
          gap: 0.8rem;
          border: 1px solid rgba(255, 255, 255, 0.1);
          transition: var(--transition);
        }

        @media (max-width: 768px) {
          .navbar-search {
            display: none;
          }
          .navbar {
            padding: 0 1rem;
          }
        }

        .navbar-search:focus-within {
          border-color: #007AFF;
          background: rgba(255, 255, 255, 0.1);
        }

        .search-icon { color: var(--color-text-dim); }

        .navbar-search input {
          background: transparent;
          border: none;
          outline: none;
          color: var(--color-text);
          width: 100%;
          font-family: inherit;
        }

        .navbar-actions {
          display: flex;
          align-items: center;
          gap: 1.5rem;
        }

        .nav-action-btn {
          background: transparent;
          border: none;
          color: var(--color-text-dim);
          cursor: pointer;
          transition: var(--transition);
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0.5rem;
          border-radius: 50%;
        }

        .nav-action-btn:hover {
          color: #007AFF;
          background: rgba(255, 255, 255, 0.05);
        }

        .dot {
          position: absolute;
          top: 5px; right: 5px;
          width: 8px; height: 8px;
          background: #007AFF;
          border-radius: 50%;
          border: 2px solid var(--color-surface);
        }

        /* User profile area */
        .user-profile-wrap { position: relative; }

        .user-profile {
          display: flex;
          align-items: center;
          gap: 0.8rem;
          padding: 0.4rem 0.8rem;
          border-radius: var(--radius-md);
          cursor: pointer;
          transition: var(--transition);
          border: 1px solid transparent;
          user-select: none;
        }

        .user-profile:hover {
          background: rgba(255, 255, 255, 0.05);
          border-color: rgba(255, 255, 255, 0.1);
        }

        .user-avatar {
          width: 35px; height: 35px;
          background: linear-gradient(135deg, #007AFF 0%, #0051FF 100%);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .avatar-initials {
          font-size: 0.72rem;
          font-weight: 800;
          color: white;
          letter-spacing: 0.5px;
        }

        .user-info { display: flex; flex-direction: column; }
        .user-name { font-size: 0.85rem; font-weight: 600; }
        .user-role { font-size: 0.75rem; color: var(--color-text-dim); }

        .chevron { color: var(--color-text-dim); transition: transform 0.2s; }
        .chevron.open { transform: rotate(180deg); }

        /* Dropdown */
        .user-dropdown {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          background: var(--color-surface);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 14px;
          padding: 0.5rem;
          min-width: 240px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.25);
          z-index: 200;
          animation: dropIn 0.15s ease;
        }

        @keyframes dropIn {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        .dropdown-header {
          display: flex;
          align-items: center;
          gap: 0.8rem;
          padding: 0.8rem 0.8rem 0.6rem;
        }

        .dh-avatar {
          width: 40px; height: 40px;
          background: linear-gradient(135deg, #007AFF 0%, #0051FF 100%);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.8rem;
          font-weight: 800;
          color: white;
          flex-shrink: 0;
        }

        .dh-name { font-size: 0.88rem; font-weight: 700; color: var(--color-text); }
        .dh-email { font-size: 0.72rem; color: var(--color-text-dim); margin-top: 0.1rem; }

        .dropdown-divider { height: 1px; background: rgba(255,255,255,0.07); margin: 0.3rem 0; }

        .dropdown-item {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          padding: 0.65rem 0.8rem;
          border-radius: 8px;
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--color-text-dim);
          cursor: default;
          width: 100%;
          background: transparent;
          border: none;
          text-align: left;
          cursor: pointer;
          transition: all 0.15s;
        }

        .dropdown-item:hover {
          background: rgba(255, 255, 255, 0.05);
          color: #007AFF;
        }

        .dropdown-item.danger {
          cursor: pointer;
          transition: all 0.15s;
        }

        .dropdown-item.danger:hover {
          background: rgba(220, 38, 38, 0.12);
          color: #ef4444;
        }
      `}</style>
    </header>
  );
};

export default Navbar;
