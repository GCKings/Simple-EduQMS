import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Map,
  CheckSquare,
  FileText,
  Target,
  Settings as SettingsIcon,
  X,
  ClipboardList,
  GraduationCap,
  Command
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Sidebar = ({ isOpen, setIsOpen }) => {
  const { isAdmin } = useAuth();
  const menuItems = [
    { icon: <BarChart3 size={20} color="#0071E3" />, label: 'Dashboard', path: '/' },
    { icon: <Target size={20} color="#5E5CE6" />, label: 'Estrategia', path: '/estrategia' },
    { icon: <Map size={20} color="#FF9500" />, label: 'Procesos', path: '/procesos' },
    { icon: <FileText size={20} color="#FFCC00" />, label: 'Documentación', path: '/docs' },
    { icon: <GraduationCap size={20} color="#32ADE6" />, label: 'Formación', path: '/formacion' },
    { icon: <CheckSquare size={20} color="#FF2D55" />, label: 'Mejora Continua', path: '/mejora' },
    { icon: <ClipboardList size={20} color="#34C759" />, label: 'Evaluación', path: '/evaluacion' },
    { icon: <SettingsIcon size={20} color="#8E8E93" />, label: 'Configuración', path: '/settings' },
  ].filter(Boolean);

  const handleLinkClick = () => {
    if (window.innerWidth <= 1024) {
      setIsOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside className={`sidebar glass ${isOpen ? 'open' : ''}`}>
        <div className="main-sidebar-header">
          <div className="sidebar-logo">
            <div className="brand-icon-wrapper">
              <Command size={22} strokeWidth={2.5} className="brand-icon-svg" />
            </div>
            <div className="logo-text-wrapper">
              <span className="logo-title">Simple</span>
              <span className="logo-subtitle">EDU-QMS</span>
            </div>
          </div>
          <button className="mobile-close-btn" onClick={() => setIsOpen(false)}>
            <X size={24} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={handleLinkClick}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="version-tag">© SIMPLE EDU-QMS <br /> Desarrollado por GCKings</div>
        </div>

        <style jsx>{`
          .sidebar {
            width: 260px;
            height: 100vh;
            position: fixed;
            left: 0;
            top: 0;
            display: flex;
            flex-direction: column;
            border-right: 1px solid rgba(0, 0, 0, 0.05);
            z-index: 1000;
            transform: translateX(-100%);
            transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          }

          .sidebar.open {
            transform: translateX(0);
          }

          .main-sidebar-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-right: 1rem;
          }

          .mobile-close-btn {
            display: none;
            background: transparent;
            border: none;
            color: var(--color-text-dim);
            cursor: pointer;
            padding: 0.5rem;
          }

          @media (max-width: 1024px) {
            .mobile-close-btn {
              display: flex;
              align-items: center;
              justify-content: center;
            }
          }

          .sidebar-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(0, 0, 0, 0.5);
            backdrop-filter: blur(4px);
            z-index: 999;
            animation: fadeIn 0.2s ease;
          }

          @media (min-width: 1025px) {
            .sidebar-overlay {
              display: none;
            }
          }

          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }

          .sidebar-logo {
            padding: 1.5rem;
            display: flex;
            align-items: center;
            gap: 0.8rem;
          }

          .brand-icon-wrapper {
            background: linear-gradient(135deg, #0071E3 0%, #32ADE6 100%);
            width: 36px;
            height: 36px;
            border-radius: 10px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            box-shadow: 0 4px 12px rgba(0, 113, 227, 0.3);
            flex-shrink: 0;
          }

          .brand-icon-svg {
            color: white;
          }

          .logo-text-wrapper {
            display: flex;
            flex-direction: column;
            line-height: 1;
            padding-top: 2px;
          }

          .logo-title {
            font-weight: 800;
            font-size: 1.3rem;
            letter-spacing: -0.03em;
            color: var(--color-text);
          }

          .logo-subtitle {
            font-size: 0.65rem;
            font-weight: 700;
            color: var(--color-primary);
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-top: 0.2rem;
          }

          .sidebar-nav {
            flex: 1;
            display: flex;
            flex-direction: column;
            padding: 0 0.8rem;
            gap: 0.4rem;
            overflow-y: auto;
          }
          
          .sidebar-nav::-webkit-scrollbar {
            display: none;
          }

          .nav-item {
            display: flex;
            align-items: center;
            gap: 0.8rem;
            padding: 0.7rem 1rem;
            border-radius: var(--radius-sm);
            color: var(--color-text-dim);
            text-decoration: none;
            font-weight: 500;
            transition: var(--transition);
          }

          .nav-item:hover {
            background: rgba(0, 0, 0, 0.04);
            color: var(--color-text);
          }

          .nav-item.active {
            background: var(--color-panel-light);
            color: var(--color-primary);
            box-shadow: var(--shadow-sm);
          }

          .sidebar-footer {
            padding: 1.2rem;
            border-top: 1px solid rgba(0, 0, 0, 0.05);
            display: flex;
            flex-direction: column;
            gap: 1rem;
            margin-top: auto;
          }

          .version-tag {
            font-size: 0.7rem;
            color: var(--color-text-dim);
            background: rgba(0, 0, 0, 0.02);
            padding: 0.5rem 0.8rem;
            line-height: 1.4;
            border-radius: 8px;
            text-align: center;
          }
        `}</style>
      </aside>
    </>
  );
};

export default Sidebar;
