import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Award, AlertCircle, ShieldCheck } from 'lucide-react';
import '../styles/Login.css';

const Login = () => {
    const { login, setupAdmin, needsSetup } = useAuth();
    const [name, setName] = useState(null);
    const [email, setEmail] = useState(null);
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const effectiveName = name ?? (needsSetup ? 'Administrador' : '');
    const effectiveEmail = email ?? (needsSetup ? 'admin@institucion.edu' : '');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (needsSetup) {
            if (password.length < 8) {
                setError('La contraseña debe tener al menos 8 caracteres');
                setLoading(false);
                return;
            }
            if (password !== confirmPassword) {
                setError('Las contraseñas no coinciden');
                setLoading(false);
                return;
            }
            const result = await setupAdmin(effectiveName, effectiveEmail, password);
            if (!result.success) {
                setError(result.error || 'No se pudo completar la configuración inicial');
            }
        } else {
            const result = await login(effectiveEmail, password);
            if (!result.success) {
                setError(result.error || 'Autenticación fallida');
            }
        }

        setLoading(false);
    };

    return (
        <div className="login-page">
            <div className={`login-card animate-fade${needsSetup ? ' login-card--setup' : ''}`}>
                <div className="login-header">
                    <div className="login-icon-badge">
                        {needsSetup ? <ShieldCheck size={22} /> : <Award size={22} />}
                    </div>
                    <h1 className="brand-gradient">Simple Edu-QMS</h1>
                    <p className="subtext">
                        {needsSetup
                            ? 'Configuración inicial de Administrador'
                            : 'Gestión de la Calidad ISO 9001 + CAF'}
                    </p>
                    {needsSetup && (
                        <p className="login-setup-hint">
                            Defina su contraseña (mínimo 8 caracteres) para iniciar sesión.
                        </p>
                    )}
                </div>

                <form className="login-form" onSubmit={handleSubmit}>
                    {error && (
                        <div className="login-alert">
                            <AlertCircle size={15} style={{ flexShrink: 0 }} />
                            <span>{error}</span>
                        </div>
                    )}

                    {needsSetup && (
                        <div className="login-field">
                            <label htmlFor="login-name">Nombre completo</label>
                            <input
                                id="login-name"
                                type="text"
                                required
                                value={effectiveName}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Administrador"
                            />
                        </div>
                    )}

                    <div className="login-field">
                        <label htmlFor="login-email">Correo institucional</label>
                        <input
                            id="login-email"
                            type="email"
                            required
                            autoComplete="username"
                            value={effectiveEmail}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="admin@institucion.edu"
                        />
                    </div>

                    {needsSetup ? (
                        <div className="login-row">
                            <div className="login-field">
                                <label htmlFor="login-password">Contraseña</label>
                                <input
                                    id="login-password"
                                    type="password"
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Mín. 8 caract."
                                />
                            </div>
                            <div className="login-field">
                                <label htmlFor="login-confirm">Confirmar</label>
                                <input
                                    id="login-confirm"
                                    type="password"
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Repite clave"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="login-field">
                            <label htmlFor="login-password">Contraseña</label>
                            <input
                                id="login-password"
                                type="password"
                                required
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                            />
                        </div>
                    )}

                    <button
                        type="submit"
                        className="btn btn-primary login-submit"
                        disabled={loading}
                    >
                        {loading
                            ? (needsSetup ? 'Configurando...' : 'Iniciando sesión...')
                            : (needsSetup ? 'Crear Administrador' : 'Acceder al Sistema')}
                    </button>
                </form>

                <div className="login-footer">
                    <p>© 2026 Simple Edu-QMS · GCKings</p>
                </div>
            </div>
        </div>
    );
};

export default Login;
