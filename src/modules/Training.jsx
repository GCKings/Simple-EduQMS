import React, { useState, useEffect } from 'react';
import { 
  GraduationCap, 
  Users, 
  Calendar, 
  Clock, 
  Plus, 
  Search, 
  MapPin, 
  User, 
  ChevronRight, 
  CheckCircle2, 
  AlertCircle,
  TrendingUp,
  Award,
  Edit3,
  Archive,
  FileText
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { escapeHtml, getSafeCssColor } from '../utils/sanitize';
import '../styles/Settings.css';
import '../styles/Training.css';

const STATUS_STYLES = {
    'Planificada': 'sth-planned',
    'En Curso': 'sth-active',
    'Completada': 'sth-done',
    'Cancelada': 'sth-pending'
};

const Training = () => {
    const { isAdmin, logAction, user } = useAuth();
    const socket = useSocket();
    const [activeTab, setActiveTab] = useState('list');
    const [searchTerm, setSearchTerm] = useState('');
    const [settings, setSettings] = useState(null);
    
    // Training State
    const [trainings, setTrainings] = useState([]);
    const [personnelStats, setPersonnelStats] = useState([]);
    
    // Modal State
    const [isTrainingModalOpen, setIsTrainingModalOpen] = useState(false);
    const [isParticipantsModalOpen, setIsParticipantsModalOpen] = useState(false);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [selectedTraining, setSelectedTraining] = useState(null);
    const [selectedUser, setSelectedUser] = useState(null);
    const [selectedPersonnel, setSelectedPersonnel] = useState(null);
    const [isPersonnelModalOpen, setIsPersonnelModalOpen] = useState(false);
    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });

    // Form State
    const INITIAL_FORM = { title: '', date: '', hours: 0, facilitator: '', location: '', status: 'Planificada', description: '' };
    const [formData, setFormData] = useState(INITIAL_FORM);

    const INITIAL_USER_FORM = { name: '', role: '', type: 'Primaria', email: '', password: '' };
    const [userFormData, setUserFormData] = useState(INITIAL_USER_FORM);
    
    // Participants State
    const [availableUsers, setAvailableUsers] = useState([]);
    const [currentParticipants, setCurrentParticipants] = useState([]);

    useEffect(() => {
        fetchTrainings();
        fetchPersonnelStats();
        fetchUsers();
        fetchSettings();
        if (socket) {
            const onUpdate = (data) => {
                if (data.module === 'trainings' || data.module === 'Settings' || data.module === 'All') {
                    fetchTrainings();
                    fetchPersonnelStats();
                    if (data.module === 'Settings') fetchSettings();
                }
            };
            socket.on('DATA_UPDATED', onUpdate);
            return () => socket.off('DATA_UPDATED', onUpdate);
        }
    }, [socket]);

    const fetchSettings = async () => {
        try {
            const res = await fetch('/api/settings');
            if (res.ok) {
                const data = await res.json();
                setSettings(data);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const fetchTrainings = async () => {
        try {
            const res = await fetch('/api/trainings');
            if (res.ok) setTrainings(await res.json());
        } catch (err) { console.error(err); }
    };

    const fetchPersonnelStats = async () => {
        try {
            const res = await fetch('/api/personnel/training-stats');
            if (res.ok) setPersonnelStats(await res.json());
        } catch (err) { console.error(err); }
    };

    const fetchUsers = async () => {
        try {
            const res = await fetch('/api/users');
            if (res.ok) setAvailableUsers(await res.json());
        } catch (err) { console.error(err); }
    };

    const fetchParticipants = async (trainingId) => {
        try {
            const res = await fetch(`/api/trainings/${trainingId}/participants`);
            if (res.ok) setCurrentParticipants(await res.json());
        } catch (err) { console.error(err); }
    };

    const handleOpenTrainingModal = (training = null) => {
        if (training) {
            setFormData(training);
            setSelectedTraining(training);
        } else {
            setFormData(INITIAL_FORM);
            setSelectedTraining(null);
        }
        setIsTrainingModalOpen(true);
    };

    const handleSaveTraining = async () => {
        if (!formData.title || !formData.date) return;
        const method = selectedTraining ? 'PUT' : 'POST';
        const url = selectedTraining ? `/api/trainings/${selectedTraining.id}` : '/api/trainings';
        
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            if (res.ok) {
                logAction('Formación', selectedTraining ? 'Edición' : 'Creación', `Título: ${formData.title}`);
                setIsTrainingModalOpen(false);
                fetchTrainings();
            }
        } catch (err) { console.error(err); }
    };

    const archiveSession = (id, title) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar la formación "${title}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    const res = await fetch(`/api/trainings/${id}/archive`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ archived: 'Sí' })
                    });

                    if (!res.ok) {
                        const errorData = await res.json();
                        throw new Error(errorData.error || 'Error al archivar formación');
                    }

                    logAction('Formación', 'Archivado', `Título: ${title}`);
                    fetchTrainings();
                } catch (err) {
                    console.error(err);
                    alert(`Error al archivar formación: ${err.message}`);
                }
            }
        });
    };

    const handleManageParticipants = (training) => {
        setSelectedTraining(training);
        fetchParticipants(training.id);
        setIsParticipantsModalOpen(true);
    };

    const handleAddParticipant = async (userId) => {
        try {
            const res = await fetch(`/api/trainings/${selectedTraining.id}/participants`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: userId, attendance: 'Pendiente' })
            });
            if (res.ok) {
                const user = availableUsers.find(u => Number(u.id) === Number(userId));
                logAction('Formación', 'Creación', `Participante Añadido: ${user?.name} a "${selectedTraining?.title}"`);
                fetchParticipants(selectedTraining.id);
            }
        } catch (err) { console.error(err); }
    };

    const handleUpdateAttendance = async (userId, status) => {
        try {
            const res = await fetch(`/api/trainings/${selectedTraining.id}/participants`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: userId, attendance: status })
            });
            if (res.ok) {
                const participant = currentParticipants.find(p => p.id === userId);
                logAction('Formación (Asistencia)', 'Actualización', `Asistencia de ${participant?.name} cambiada a ${status} en "${selectedTraining?.title}"`);
                fetchParticipants(selectedTraining.id);
            }
        } catch (err) { console.error(err); }
    };

    const handleRemoveParticipant = async (userId) => {
        try {
            const res = await fetch(`/api/trainings/${selectedTraining.id}/participants/${userId}`, { method: 'DELETE' });
            if (res.ok) {
                const participant = currentParticipants.find(p => p.id === userId);
                logAction('Formación', 'Eliminación', `Participante Removido: ${participant?.name} de "${selectedTraining?.title}"`);
                fetchParticipants(selectedTraining.id);
            }
        } catch (err) { console.error(err); }
    };

    const handleOpenUserModal = (user = null) => {
        if (user) {
            // Buscamos los datos completos del usuario (incluyendo email)
            const fullUser = availableUsers.find(u => Number(u.id) === Number(user.id)) || user;
            setUserFormData({
                name: fullUser.name,
                role: fullUser.role,
                type: fullUser.type || 'Primaria',
                email: fullUser.email,
                password: '' 
            });
            setSelectedUser(fullUser);
        } else {
            setUserFormData(INITIAL_USER_FORM);
            setSelectedUser(null);
        }
        setIsUserModalOpen(true);
    };

    const handleSaveUser = async () => {
        if (!userFormData.name || !userFormData.role || !userFormData.email) return;
        const method = selectedUser ? 'PUT' : 'POST';
        const url = selectedUser ? `/api/users/${selectedUser.id}` : '/api/users';

        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...userFormData, initials: userFormData.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) })
            });
            if (res.ok) {
                logAction('Usuarios', selectedUser ? 'Edición' : 'Creación', `${selectedUser ? 'Personal actualizado' : 'Nuevo personal'}: ${userFormData.name}`);
                setIsUserModalOpen(false);
                setUserFormData(INITIAL_USER_FORM);
                setSelectedUser(null);
                fetchUsers();
                fetchPersonnelStats();
            }
        } catch (err) { console.error(err); }
    };

    const handleArchiveUser = (id, name) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar a "${name}"? El acceso será revocado pero los registros históricos de formación se conservarán en el sistema.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    const res = await fetch(`/api/users/${id}/archive`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ archived: 'Sí' })
                    });
                    if (res.ok) {
                        logAction('Usuarios', 'Archivado', `Personal: ${name}`);
                        fetchUsers();
                        fetchPersonnelStats();
                    }
                } catch (err) { console.error(err); }
            }
        });
    };

    const handleViewPersonnelHistory = async (person) => {
        try {
            const res = await fetch(`/api/personnel/${person.id}/history`);
            if (res.ok) {
                const history = await res.json();
                setSelectedPersonnel({ ...person, history });
                setIsPersonnelModalOpen(true);
            }
        } catch (err) { console.error(err); }
    };

    const filteredTrainings = trainings.filter(t => 
        t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (t.facilitator || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const filteredPersonnel = personnelStats.filter(p => 
        p.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const generateReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const primaryColor = getSafeCssColor(getComputedStyle(document.documentElement).getPropertyValue('--color-primary'), '#2563eb');
        const esc = escapeHtml;
        
        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Reporte de Formación Institucional</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
                :root { --color-primary: ${primaryColor}; }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Inter', sans-serif; color: #1e293b; background: white; font-size: 11px; padding: 30px 50px; }
                .report-header { 
                    background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
                    padding: 16px 24px; margin-bottom: 20px; display: flex; 
                    justify-content: space-between; align-items: center; position: relative; overflow: hidden;
                }
                .report-header::before {
                    content: ''; position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: var(--color-primary);
                }
                .school-info h1 { font-size: 1.3rem; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0; letter-spacing: -0.02em; }
                .school-info p { font-size: 0.75rem; color: #475569; font-weight: 600; margin: 2px 0; }
                .report-meta { text-align: right; background: white; padding: 8px 16px; border-radius: 8px; border: 1px solid #f1f5f9; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                .report-meta h2 { font-size: 0.95rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin: 0; }
                .report-meta p { font-size: 0.65rem; color: #64748b; font-weight: 700; margin: 1px 0; }
                .report-footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; gap: 12px; font-size: 0.65rem; color: #94a3b8; }
                
                .section-title { font-size: 1.1rem; color: var(--color-primary); font-weight: 800; text-transform: uppercase; margin: 25px 0 10px 0; border-bottom: 2px solid #f1f5f9; padding-bottom: 5px; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
                th { background: #f8fafc; color: #475569; padding: 10px; text-align: left; font-size: 0.75rem; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                td { padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 0.85rem; vertical-align: middle; }
                .status-badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-weight: 700; font-size: 0.75em; }
                .hour-badge { background: #e0f2fe; color: #0369a1; padding: 4px 8px; border-radius: 20px; font-weight: 700; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 4px; }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="school-info">
                    <h1>${esc(settings?.name || 'CENTRO EDUCATIVO')}</h1>
                    <p>${esc(settings?.address || 'Módulo de Formación y Capacitación')}</p>
                    <p>Tel: ${esc(settings?.phone || '---')} | Email: ${esc(settings?.email || '---')}</p>
                    <p>RNC: ${esc(settings?.rnc || '---')}</p>
                </div>
                <div class="report-meta">
                    <h2>${activeTab === 'list' ? 'Plan de Formación' : 'Registro de Competencia'}</h2>
                    <p>${esc(date)}</p>
                </div>
            </div>
    `;

        if (activeTab === 'list') {
            html += `<h2 class="section-title">Programación de Cursos y Talleres</h2>`;
            html += `<table>
                <thead>
                    <tr>
                        <th width="35%">ACTIVIDAD FORMATIVA</th>
                        <th width="15%">FECHA</th>
                        <th width="15%">HORAS</th>
                        <th width="20%">FACILITADOR</th>
                        <th width="15%">ESTADO</th>
                    </tr>
                </thead>
                <tbody>`;
            if (filteredTrainings.length === 0) {
                html += `<tr><td colspan="5" align="center" style="font-style:italic; color:#94a3b8">No hay formaciones registradas</td></tr>`;
            } else {
                filteredTrainings.forEach(t => {
                    html += `<tr>
                        <td><strong>${esc(t.title)}</strong><br/><span style="font-size:0.75em; color:#64748b">${esc(t.location || 'Sin ubicación específica')}</span></td>
                        <td>${esc(t.date)}</td>
                        <td><span class="hour-badge">${esc(t.hours)} h</span></td>
                        <td>${esc(t.facilitator || '-')}</td>
                        <td><span class="status-badge" style="background:#f1f5f9;color:#334155">${esc(t.status)}</span></td>
                    </tr>`;
                });
            }
            html += `</tbody></table>`;
        } else {
            html += `<h2 class="section-title">Personal y Horas Acumuladas</h2>`;
            html += `<table>
                <thead>
                    <tr>
                        <th width="30%">NOMBRE</th>
                        <th width="30%">ROL / ÁREA</th>
                        <th width="20%">CURSOS TOMADOS</th>
                        <th width="20%">TOTAL HORAS</th>
                    </tr>
                </thead>
                <tbody>`;
            if (filteredPersonnel.length === 0) {
                html += `<tr><td colspan="4" align="center" style="font-style:italic; color:#94a3b8">No hay personal registrado</td></tr>`;
            } else {
                filteredPersonnel.forEach(p => {
                    html += `<tr>
                        <td><strong>${esc(p.name)}</strong></td>
                        <td>${esc(p.role)}<br/><span style="font-size:0.75em; color:#64748b">${esc(p.type)}</span></td>
                        <td>${esc(p.total_courses || 0)} cursos</td>
                        <td><span class="hour-badge">${esc(p.total_hours || 0)} h</span></td>
                    </tr>`;
                });
            }
            html += `</tbody></table>`;
        }

        html += `
            <div class="report-footer">
                <span>Generado el: ${esc(date)}</span>
                <span>Propiedad del Sistema de Gestión de la Calidad - ${esc(settings?.name || 'Centro Educativo')}</span>
                <span>Generado por: ${esc(user?.name || 'Usuario')}</span>
            </div>
            <script>window.onload = () => { window.print(); }</script>
        </body></html>`;

        const printWindow = window.open('', '_blank', 'noopener,noreferrer');
        if (!printWindow) {
            return;
        }
        printWindow.document.write(html);
        printWindow.document.close();
        logAction('Formación', 'Reporte', `Se generó reporte de ${activeTab === 'list' ? 'Plan de Formación' : 'Registro de Competencia'}`);
    };

    /* --- RENDER LIST --- */
    const renderTrainingList = () => (
        <div className="module-content animate-fade">
            <div className="tr-grid">
                <div className="main-col">
                    <div className="as-card glass">
                        <div className="tr-toolbar glass">
                            <div className="as-search-modern">
                                <Search size={18} className="search-icon" />
                                <input placeholder="Buscar formaciones..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                            </div>
                            <div className="tr-main-actions">
                                <button className="btn btn-primary" onClick={() => handleOpenTrainingModal()}>
                                    <Plus size={18} /> <span>Nueva Formación</span>
                                </button>
                            </div>
                        </div>

                        <div className="tr-list">
                            {filteredTrainings.map(t => (
                                <div key={t.id} className="tr-row glass">
                                    <div className="tr-icon">
                                        <GraduationCap size={22} />
                                    </div>
                                    <div className="tr-body">
                                        <div className="tr-header-row">
                                            <h4>{t.title}</h4>
                                            <span className={`as-status ${STATUS_STYLES[t.status] || 'sth-pending'}`}>{t.status}</span>
                                        </div>
                                        <div className="as-audit-meta">
                                            <span><Calendar size={14} /> {t.date}</span>
                                            <span className="text-primary font-bold"><Clock size={14} /> {t.hours} Horas</span>
                                            <span><User size={14} /> {t.facilitator}</span>
                                            {t.location && <span><MapPin size={14} /> {t.location}</span>}
                                        </div>
                                    </div>
                                    <div className="tr-actions">
                                        <button className="icon-btn-sm" title="Participantes" onClick={() => handleManageParticipants(t)}>
                                            <Users size={16} />
                                        </button>
                                        <button className="icon-btn-sm" title="Editar" onClick={() => handleOpenTrainingModal(t)}>
                                            <FileText size={16} />
                                        </button>
                                        {isAdmin && (
                                            <button className="icon-btn-sm" title="Archivar" onClick={() => archiveSession(t.id, t.title)}>
                                                <Archive size={16} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="side-col">
                    <div className="tr-stats">
                        <div className="as-stat-card glass">
                            <Award size={28} className="text-primary" />
                            <div>
                                <span className="as-stat-val">{trainings.reduce((sum, t) => sum + (t.status === 'Completada' ? t.hours : 0), 0)}</span>
                                <span className="as-stat-lbl">Horas acumuladas</span>
                            </div>
                        </div>
                        <div className="as-stat-card glass mt-medium">
                            <TrendingUp size={28} className="text-success" />
                            <div>
                                <span className="as-stat-val">{trainings.filter(t => t.status === 'Planificada').length}</span>
                                <span className="as-stat-lbl">Planes en espera</span>
                            </div>
                        </div>
                    </div>
                    <div className="as-info-card glass mt-medium">
                        <AlertCircle size={20} className="as-info-icon" />
                        <p>El personal que realice trabajos bajo el control de la organización debe ser competente — ISO 9001 §7.2</p>
                    </div>
                </div>
            </div>
        </div>
    );

    /* --- RENDER PERSONNEL --- */
    const renderPersonnelTab = () => (
        <div className="module-content animate-fade">
            <div className="as-card glass">
                <div className="as-card-header" style={{ alignItems: 'center' }}>
                    <div>
                        <h3>Registro de Competencia</h3>
                        <p className="as-sub">Seguimiento de horas de formación por cada miembro del personal</p>
                    </div>
                </div>

                <div className="tr-toolbar glass mt-small">
                    <div className="as-search-modern flex-1">
                        <Search size={18} className="search-icon" />
                        <input placeholder="Buscar personal..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                    </div>
                    <button className="btn btn-primary" onClick={() => handleOpenUserModal()}>
                        <Plus size={16} /> Registrar Nuevo Personal
                    </button>
                </div>

                <div className="tr-table-wrapper">
                    <table className="tr-table">
                        <thead>
                            <tr>
                                <th>Nombre</th>
                                <th>Rol / Departamento</th>
                                <th className="text-center">Cursos</th>
                                <th className="text-center">Total Horas</th>
                                <th className="text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPersonnel.map(p => (
                                <tr key={p.id}>
                                    <td><span className="font-bold">{p.name}</span></td>
                                    <td>
                                        <div className="p-cell">
                                            <span className="p-role">{p.role}</span>
                                            <span className="p-type">{p.type}</span>
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <span className="as-chip">{p.total_courses} formaciones</span>
                                    </td>
                                    <td className="text-center">
                                        <div className="hour-badge">
                                            <Clock size={14} />
                                            <span>{p.total_hours || 0} h</span>
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <div className="flex-actions" style={{ justifyContent: 'flex-end', gap: '0.4rem' }}>
                                            <button className="icon-btn-sm" title="Historial" onClick={() => handleViewPersonnelHistory(p)}>
                                                <ChevronRight size={16} />
                                            </button>
                                            <button className="icon-btn-sm" title="Editar" onClick={() => handleOpenUserModal(p)}>
                                                <Edit3 size={16} />
                                            </button>
                                            <button className="icon-btn-sm" style={{ color: '#ef4444' }} title="Archivar" onClick={() => handleArchiveUser(p.id, p.name)}>
                                                <Archive size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    return (
        <div className="tr-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 className="module-header-title">Formación y Capacitación</h1>
                    <p className="module-header-subtitle">Plan de desarrollo profesional, gestión de competencias y acreditación de horas.</p>
                </div>
                <button className="btn btn-primary print-hide" onClick={generateReport}>
                    <FileText size={16} />
                    <span>Generar Reporte</span>
                </button>
            </header>

            <div className="tabs-container">
                <button className={`tab-btn ${activeTab === 'list' ? 'active' : ''}`} onClick={() => setActiveTab('list')}>
                    <GraduationCap size={17} /> Plan de Formación
                </button>
                <button className={`tab-btn ${activeTab === 'personnel' ? 'active' : ''}`} onClick={() => setActiveTab('personnel')}>
                    <Users size={17} /> Registro de Personal
                </button>
            </div>

            <div className="mt-large">
                {activeTab === 'list' ? renderTrainingList() : renderPersonnelTab()}
            </div>

            {/* Modal: Formación */}
            <Modal
                isOpen={isTrainingModalOpen}
                onClose={() => setIsTrainingModalOpen(false)}
                title={selectedTraining ? 'Editar Formación' : 'Nueva Formación'}
            >
                <div className="form-group">
                    <label>Título de la Formación*</label>
                    <input value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="Ej: Herramientas Digitales para Docentes" />
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Fecha*</label>
                        <input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
                    </div>
                    <div className="form-group">
                        <label>Horas de Formación*</label>
                        <input type="number" value={formData.hours} onChange={e => setFormData({...formData, hours: parseInt(e.target.value)})} />
                    </div>
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Facilitador / Instructor</label>
                        <input value={formData.facilitator} onChange={e => setFormData({...formData, facilitator: e.target.value})} placeholder="Nombre o Institución" />
                    </div>
                    <div className="form-group">
                        <label>Estado</label>
                        <select value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})}>
                            <option value="Planificada">Planificada</option>
                            <option value="En Curso">En Curso</option>
                            <option value="Completada">Completada</option>
                            <option value="Cancelada">Cancelada</option>
                        </select>
                    </div>
                </div>
                <div className="form-group">
                    <label>Ubicación / Plataforma</label>
                    <input value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} placeholder="Ej: Aula 202 / Zoom" />
                </div>
                <div className="form-group">
                    <label>Descripción</label>
                    <textarea rows="3" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} placeholder="Objetivos y contenidos de la sesión..." />
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setIsTrainingModalOpen(false)}>Cancelar</button>
                    <button className="btn btn-primary" onClick={handleSaveTraining}>Guardar Formación</button>
                </div>
            </Modal>

            {/* Modal: Participantes */}
            <Modal
                isOpen={isParticipantsModalOpen}
                onClose={() => setIsParticipantsModalOpen(false)}
                title={`Participantes: ${selectedTraining?.title}`}
                maxWidth="700px"
            >
                <div className="part-manager">
                    <div className="part-add">
                        <label>Añadir Participante</label>
                        <div className="tr-search-box">
                            <select onChange={(e) => e.target.value && handleAddParticipant(e.target.value)} value="">
                                <option value="">— Seleccionar personal —</option>
                                {availableUsers.filter(u => !currentParticipants.find(p => p.id === u.id)).map(u => (
                                    <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="part-list-compact mt-medium">
                        {currentParticipants.map(p => (
                            <div key={p.id} className="part-row">
                                <span className="part-name">{p.name} <small>({p.role})</small></span>
                                <div className="part-att-ctrl">
                                    <select value={p.attendance} onChange={(e) => handleUpdateAttendance(p.id, e.target.value)}>
                                        <option value="Pendiente">Pendiente</option>
                                        <option value="Asistió">Asistió</option>
                                        <option value="Ausente">Ausente</option>
                                        <option value="Justificado">Justificado</option>
                                    </select>
                                    <button className="icon-btn-sm" title="Archivar" onClick={() => handleRemoveParticipant(p.id)}>
                                        <Archive size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {currentParticipants.length === 0 && (
                            <div className="as-empty">No hay participantes registrados.</div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* Modal: Nuevo Usuario */}
            <Modal
                isOpen={isUserModalOpen}
                onClose={() => setIsUserModalOpen(false)}
                title={selectedUser ? 'Editar Información de Personal' : 'Registrar Nuevo Personal'}
            >
                {selectedUser && (
                    <div className="as-info-card glass mb-medium" style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: 'var(--color-primary)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <AlertCircle size={16} />
                        <span>El nombre y correo no pueden modificarse para preservar la integridad del registro de identidad.</span>
                    </div>
                )}
                <div className="form-group">
                    <label>Nombre Completo*</label>
                    <input value={userFormData.name} onChange={e => setUserFormData({...userFormData, name: e.target.value})} placeholder="Ej: Dr. Alejandro Peralta" disabled={!!selectedUser} className={selectedUser ? 'input-read' : ''} />
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Email*</label>
                        <input type="email" value={userFormData.email} onChange={e => setUserFormData({...userFormData, email: e.target.value})} placeholder="email@ejemplo.com" disabled={!!selectedUser} className={selectedUser ? 'input-read' : ''} />
                    </div>
                    <div className="form-group">
                        <label>Puesto / Rol*</label>
                        <input value={userFormData.role} onChange={e => setUserFormData({...userFormData, role: e.target.value})} placeholder="Ej: Docente Matemáticas" />
                    </div>
                </div>
                <div className="form-group">
                    <label>Nivel / Tipo</label>
                    <select value={userFormData.type} onChange={e => setUserFormData({...userFormData, type: e.target.value})}>
                        <option value="Primaria">Primaria</option>
                        <option value="Secundaria">Secundaria</option>
                        <option value="Administrativo">Administrativo</option>
                        <option value="Apoyo">Apoyo</option>
                    </select>
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setIsUserModalOpen(false)}>Cancelar</button>
                    <button className="btn btn-primary" onClick={handleSaveUser}>{selectedUser ? 'Guardar Cambios' : 'Registrar Personal'}</button>
                </div>
            </Modal>

            {/* Modal: Historial Personal */}
            <Modal
                isOpen={isPersonnelModalOpen}
                onClose={() => setIsPersonnelModalOpen(false)}
                title={`Historial: ${selectedPersonnel?.name}`}
            >
                {selectedPersonnel && (
                    <div className="personnel-history">
                        <div className="history-summary glass">
                            <div className="h-stat">
                                <span>Total Horas</span>
                                <strong>{selectedPersonnel.total_hours}</strong>
                            </div>
                            <div className="h-stat">
                                <span>Cursos</span>
                                <strong>{selectedPersonnel.total_courses}</strong>
                            </div>
                        </div>
                        <div className="history-list mt-medium">
                            {selectedPersonnel.history?.map(h => (
                                <div key={h.id} className="history-item">
                                    <div className="h-main">
                                        <span className="h-title">{h.title}</span>
                                        <div className="h-meta">
                                            <span>{h.date}</span>
                                            <span>•</span>
                                            <span>{h.hours} h</span>
                                        </div>
                                    </div>
                                    <span className={`as-status ${h.attendance === 'Asistió' ? 'sth-done' : 'sth-pending'}`}>
                                        {h.attendance}
                                    </span>
                                </div>
                            ))}
                            {selectedPersonnel.history?.length === 0 && (
                                <p className="as-empty">No tiene formaciones registradas.</p>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={confirmDialog.isOpen}
                onClose={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
                onConfirm={confirmDialog.onConfirm}
                title={confirmDialog.title}
                message={confirmDialog.message}
                type={confirmDialog.type}
                isDestructive={confirmDialog.isDestructive}
            />
        </div>
    );
};

export default Training;
