import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';

const Layout = ({ children }) => {
    // Determine initial state from localStorage or screen width
    const [sidebarOpen, setSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('sidebar_open');
        if (saved !== null) return saved === 'true';
        return window.innerWidth > 1024;
    });

    // Handle window resize
    useEffect(() => {
        let lastWidth = window.innerWidth;
        const handleResize = () => {
            const currentWidth = window.innerWidth;
            // Only auto-toggle if crossing the 1024px threshold
            if (lastWidth > 1024 && currentWidth <= 1024) {
                setSidebarOpen(false);
            } else if (lastWidth <= 1024 && currentWidth > 1024) {
                // When moving to desktop, restore from localStorage if possible
                const saved = localStorage.getItem('sidebar_open');
                setSidebarOpen(saved !== null ? saved === 'true' : true);
            }
            lastWidth = currentWidth;
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Save choice to localStorage when manually toggled
    const toggleSidebar = () => {
        const newState = !sidebarOpen;
        setSidebarOpen(newState);
        // Only persist choice if we are in desktop mode (mobile is usually transient)
        if (window.innerWidth > 1024) {
            localStorage.setItem('sidebar_open', newState.toString());
        }
    };

    return (
        <div className="layout">
            <Sidebar isOpen={sidebarOpen} setIsOpen={(val) => {
                setSidebarOpen(val);
                if (window.innerWidth > 1024) localStorage.setItem('sidebar_open', val.toString());
            }} />
            <div className={`main-container ${sidebarOpen ? 'sidebar-open' : ''}`}>
                <Navbar onToggleSidebar={toggleSidebar} sidebarOpen={sidebarOpen} />
                <main className="content animate-fade">
                    {children}
                </main>
            </div>

            <style jsx>{`
        .layout {
          display: flex;
          min-height: 100vh;
          background-color: var(--color-bg);
          color: var(--color-text);
        }

        .main-container {
          flex: 1;
          margin-left: 0;
          display: flex;
          flex-direction: column;
          transition: margin-left 0.3s ease;
        }

        @media (min-width: 1025px) {
          .main-container.sidebar-open {
            margin-left: 260px;
          }
        }

        .content {
          margin-top: 70px;
          padding: 2rem;
          min-height: calc(100vh - 70px);
          height: calc(100vh - 70px); /* Asegura que ocupe la altura completa disponible */
          overflow-y: auto; /* Permite el scroll interno en el área de contenido */
          max-width: 1400px;
          width: 100%;
          margin-left: auto;
          margin-right: auto;
        }

        @media (max-width: 768px) {
          .content {
            padding: 1rem;
          }
        }
      `}</style>
        </div>
    );
};

export default Layout;
