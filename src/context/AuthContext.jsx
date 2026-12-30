import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [logs, setLogs] = useState([]);
    const [authLoading, setAuthLoading] = useState(true);
    const [needsSetup, setNeedsSetup] = useState(false);

    // Check existing HttpOnly cookie session or first-run setup state
    useEffect(() => {
        let cancelled = false;
        const initAuth = async () => {
            try {
                // Clean up any legacy token previously saved in localStorage
                localStorage.removeItem('qms_token');
                localStorage.removeItem('qms_user');

                const setupRes = await fetch('/api/auth/setup-status', { credentials: 'same-origin' });
                if (setupRes.ok) {
                    const setupData = await setupRes.json();
                    if (!cancelled && setupData.needsSetup) {
                        setNeedsSetup(true);
                        setAuthLoading(false);
                        return;
                    }
                }

                const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' });
                if (!cancelled && meRes.ok) {
                    const meData = await meRes.json();
                    if (meData.user) {
                        setUser(meData.user);
                        setNeedsSetup(false);
                        fetchLogs();
                    }
                }
            } catch (error) {
                console.error('Error initializing session:', error);
            } finally {
                if (!cancelled) setAuthLoading(false);
            }
        };

        initAuth();
        return () => { cancelled = true; };
    }, []);

    const login = async (email, password) => {
        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (response.ok) {
                setUser(data.user);
                setNeedsSetup(false);
                fetchLogs();
                return { success: true };
            }
            if (data.needsSetup) {
                setNeedsSetup(true);
            }
            return { success: false, error: data.error };
        } catch (error) {
            console.error('Login error:', error);
            return { success: false, error: 'Error de conexión con el servidor' };
        }
    };

    const setupAdmin = async (name, email, password) => {
        try {
            const response = await fetch('/api/auth/setup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ name, email, password })
            });

            const data = await response.json();

            if (response.ok) {
                setUser(data.user);
                setNeedsSetup(false);
                fetchLogs();
                return { success: true };
            }
            return { success: false, error: data.error };
        } catch (error) {
            console.error('Setup error:', error);
            return { success: false, error: 'Error de conexión con el servidor' };
        }
    };

    const logout = async () => {
        try {
            await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
        } catch {
            // Proceed clearing client state
        }
        setUser(null);
        setLogs([]);
        localStorage.removeItem('qms_user');
        localStorage.removeItem('qms_token');
    };

    const fetchLogs = async () => {
        try {
            const response = await fetch('/api/logs', { credentials: 'same-origin' });
            if (response.ok) {
                const data = await response.json();
                setLogs(data);
            }
        } catch (error) {
            console.error('Error fetching logs:', error);
        }
    };

    const logAction = async (module, action, details) => {
        try {
            const response = await fetch('/api/logs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ module, action, details })
            });

            if (response.ok) {
                const newLog = await response.json();
                setLogs(prev => [newLog, ...prev]);
            }
        } catch (error) {
            console.error('Error logging action:', error);
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            login,
            setupAdmin,
            logout,
            logAction,
            logs,
            fetchLogs,
            authLoading,
            needsSetup,
            isAdmin: user?.role === 'admin'
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
