import React, { useState, useEffect } from 'react';
import { 
  ClipboardList, 
  CheckSquare, 
  Users, 
  Calendar, 
  Plus, 
  Search,
  BarChart3, 
  FileText, 
  AlertCircle,
  ChevronRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Archive,
  Edit3,
  Link,
  History,
  User,
  Database
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { escapeHtml, getSafeHttpUrl, getSafeCssColor } from '../utils/sanitize';
import '../styles/AuditLog.css';

// Datos de ejemplo que se muestran mientras carga o si el servidor no responde
const SEED_AUDITS = [
    { id: -1, type: 'audit', title: 'Auditoría Interna de Calidad ISO 9001', date: '2026-04-15', responsible: 'Ana Martínez', status: 'Pendiente', doc_name: 'Manual de Calidad - v2.0', doc_drive_url: null, result_url: null },
    { id: -2, type: 'audit', title: 'Revisión de Procesos Académicos', date: '2026-05-20', responsible: 'Roberto Gómez', status: 'Planificada', doc_name: 'Procedimiento de Admisiones', doc_drive_url: null, result_url: null },
];
const SEED_SURVEYS = [
    { id: -3, type: 'survey', title: 'Encuesta de Satisfacción de Padres 2026', date: '2026-03-30', responsible: 'Claudia Ruiz', status: 'En Curso', doc_name: null, doc_drive_url: null, result_url: 'https://forms.google.com/' },
    { id: -4, type: 'survey', title: 'Clima Organizacional Docente', date: '2026-06-10', responsible: 'RRHH', status: 'Pendiente', doc_name: null, doc_drive_url: null, result_url: 'https://forms.google.com/' },
];

const STATUS_STYLES = {
    Pendiente:  'sth-pending',
    Planificada:'sth-planned',
    'En Curso': 'sth-active',
    Completada: 'sth-done',
    Cerrada:    'sth-done',
};

const Evaluacion = () => {
    const { isAdmin, logAction, logs, user } = useAuth();
    const socket = useSocket();
    const [activeTab, setActiveTab] = useState('audits');
    const [searchTerm, setSearchTerm] = useState('');
    const [settings, setSettings] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalType, setModalType] = useState('audit');

    const [audits, setAudits] = useState(SEED_AUDITS);
    const [surveys, setSurveys] = useState(SEED_SURVEYS);
    const [availableDocs, setAvailableDocs] = useState([]);
    const [availableStakeholders, setAvailableStakeholders] = useState([]);

    const INITIAL_FORM = { title: '', date: '', responsible: '', status: 'Pendiente', docId: '', resultUrl: '', stakeholderId: '' };
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });
    const [selectedId, setSelectedId] = useState(null);

    useEffect(() => {
        fetchItems();
        fetchDocuments();
        fetchStakeholders();
        fetchSettings();
        if (socket) {
            const onUpdate = (data) => {
                if (data.module === 'audit-surveys' || data.module === 'Settings' || data.module === 'All') {
                    fetchItems();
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
            if (res.ok) setSettings(await res.json());
        } catch {
            // silencioso
        }
    };

    const fetchItems = async () => {
        try {
            const res = await fetch('/api/audit-surveys');
            if (!res.ok) return;
            const data = await res.json();
            const auds = data.filter(i => i.type === 'audit');
            const srvs = data.filter(i => i.type === 'survey');
            setAudits(auds.length ? auds : SEED_AUDITS);
            setSurveys(srvs.length ? srvs : SEED_SURVEYS);
        } catch {
            // mantener semilla si no hay red
        }
    };

    const fetchDocuments = async () => {
        try {
            const res = await fetch('/api/docs');
            if (res.ok) setAvailableDocs(await res.json());
        } catch { /* silencioso */ }
    };

    const fetchStakeholders = async () => {
        try {
            const res = await fetch('/api/strategy/stakeholders');
            if (res.ok) setAvailableStakeholders(await res.json());
        } catch { /* silencioso */ }
    };

    const handleOpenModal = (type) => {
        setModalType(type);
        setFormData(INITIAL_FORM);
        setIsModalOpen(true);
    };

    const handleFormChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSave = async () => {
        if (!formData.title || !formData.date || !formData.responsible) return;
        try {
            const method = selectedId ? 'PUT' : 'POST';
            const url = selectedId ? `/api/audit-surveys/${selectedId}` : '/api/audit-surveys';
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: modalType,
                    ...formData,
                    doc_id: formData.docId || null,
                    result_url: formData.resultUrl || null,
                    stakeholder_id: formData.stakeholderId || null
                })
            });
            if (res.ok) {
                logAction('Encuestas y Auditorías', selectedId ? 'Edición' : 'Creación', `${modalType === 'audit' ? 'Auditoría' : 'Encuesta'}: ${formData.title}`);
                setIsModalOpen(false);
                setFormData(INITIAL_FORM);
                setSelectedId(null);
                fetchItems();
            }
        } catch { /* error */ }
    };

    const handleOpenEditModal = (item) => {
        setFormData({
            title: item.title,
            date: item.date,
            responsible: item.responsible,
            status: item.status,
            docId: item.doc_id || '',
            resultUrl: item.result_url || '',
            stakeholderId: item.stakeholder_id || ''
        });
        setSelectedId(item.id);
        setModalType(item.type);
        setIsModalOpen(true);
    };

    const handleArchive = (id, title, type) => {
        if (id < 0) return;
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar "${title}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    const res = await fetch(`/api/audit-surveys/${id}`, { method: 'DELETE' });
                    if (res.ok) {
                        logAction('Encuestas y Auditorías', 'Archivado', `${type === 'audit' ? 'Auditoría' : 'Encuesta'} archivada: ${title}`);
                        fetchItems();
                    }
                } catch { /* silencioso */ }
            }
        });
    };

    const filtered = (list) => list.filter(i =>
        i.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (i.responsible || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    /* ─── RENDER AUDITS ─── */
    const renderAudits = () => (
        <div className="module-content animate-fade">
            <div className="as-grid">
                <div className="main-col">
                    <div className="as-card glass">
                        <div className="as-card-header">
                            <div>
                                <h3>Próximas Auditorías</h3>
                                <p className="as-sub">Gestión de planes de auditoría interna y externa</p>
                            </div>
                            <button className="btn btn-primary" onClick={() => handleOpenModal('audit')}>
                                <Plus size={16} /> Nueva Auditoría
                            </button>
                        </div>

                        <div className="as-search">
                            <Search size={16} />
                            <input placeholder="Buscar auditorías..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                        </div>

                        <div className="as-audit-list">
                            {filtered(audits).map(a => (
                                <div key={a.id} className="as-audit-row glass">
                                    <div className="as-audit-icon">
                                        <ClipboardList size={20} />
                                    </div>
                                    <div className="as-audit-body">
                                        <h4>{a.title}</h4>
                                        <div className="as-audit-meta">
                                            <span><Calendar size={13} /> {a.date}</span>
                                            <span><Users size={13} /> {a.responsible}</span>
                                        </div>
                                        <div className="as-audit-meta" style={{marginTop:'0.3rem'}}>
                                            {a.doc_name && (
                                                <span
                                                    className={`as-chip ${a.doc_drive_url && getSafeHttpUrl(a.doc_drive_url) ? 'as-chip-link' : ''}`}
                                                    onClick={() => {
                                                        const safeUrl = getSafeHttpUrl(a.doc_drive_url);
                                                        if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer');
                                                    }}
                                                >
                                                    <FileText size={12} /> {a.doc_name}
                                                </span>
                                            )}
                                            {a.result_url && getSafeHttpUrl(a.result_url) && (
                                                <a href={getSafeHttpUrl(a.result_url)} target="_blank" rel="noopener noreferrer" className="as-chip as-chip-link">
                                                    <ExternalLink size={12} /> Resultados
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                    <span className={`as-status ${STATUS_STYLES[a.status] || 'sth-pending'}`}>
                                        {a.status === 'Completada' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                                        {a.status}
                                    </span>
                                    {isAdmin && a.id > 0 && (
                                        <div className="as-actions">
                                            <button className="icon-btn-sm" onClick={() => handleOpenEditModal(a)} title="Editar">
                                                <Edit3 size={16} />
                                            </button>
                                            <button className="icon-btn-sm" onClick={() => handleArchive(a.id, a.title, 'audit')} title="Archivar">
                                                <Archive size={16} />
                                            </button>
                                        </div>
                                    )}
                                    <button className="icon-btn-sm">
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            ))}
                            {filtered(audits).length === 0 && (
                                <div className="as-empty">No se encontraron auditorías.</div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="side-col">
                    <div className="as-stat-card glass">
                        <CheckSquare size={28} style={{color:'var(--color-primary)'}} />
                        <div>
                            <span className="as-stat-val">{audits.length}</span>
                            <span className="as-stat-lbl">Auditorías registradas</span>
                        </div>
                    </div>
                    <div className="as-info-card glass">
                        <div className="as-info-icon"><AlertCircle size={20} /></div>
                        <p>Las auditorías internas deben realizarse a intervalos planificados para verificar la conformidad del SGC — ISO 9001 §9.2</p>
                    </div>
                </div>
            </div>
        </div>
    );

    /* ─── RENDER SURVEYS ─── */
    const renderSurveys = () => (
        <div className="module-content animate-fade">
            <div className="as-grid">
                <div className="main-col">
                    <div className="as-card glass">
                        <div className="as-card-header">
                            <div>
                                <h3>Gestión de Encuestas</h3>
                                <p className="as-sub">Monitoreo de satisfacción y clima organizacional</p>
                            </div>
                            <button className="btn btn-primary" onClick={() => handleOpenModal('survey')}>
                                <Plus size={16} /> Nueva Encuesta
                            </button>
                        </div>

                        <div className="as-search">
                            <Search size={16} />
                            <input placeholder="Buscar encuestas..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                        </div>

                        <div className="as-survey-grid">
                            {filtered(surveys).map(s => (
                                <div key={s.id} className="as-survey-card glass">
                                    <div className="as-survey-head">
                                        <div className={`as-dot ${s.status === 'En Curso' ? 'active' : 'idle'}`} />
                                        <span className="as-status-lbl">{s.status}</span>
                                        {isAdmin && s.id > 0 && (
                                            <div className="as-actions" style={{marginLeft:'auto', display:'flex'}}>
                                                <button className="icon-btn-sm" onClick={() => handleOpenEditModal(s)} title="Editar">
                                                    <Edit3 size={15} />
                                                </button>
                                                <button className="icon-btn-sm" onClick={() => handleArchive(s.id, s.title, 'survey')} title="Archivar">
                                                    <Archive size={15} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    <div className="as-survey-body">
                                        <h4>{s.title}</h4>
                                        <div className="as-audit-meta">
                                            <span><Users size={13} /> {s.responsible}</span>
                                            <span><Calendar size={13} /> Cierre: {s.date}</span>
                                        </div>
                                        <div className="as-audit-meta" style={{marginTop:'0.4rem'}}>
                                            {s.stakeholder_name && (
                                                <span className="as-chip"><Users size={12} /> {s.stakeholder_name}</span>
                                            )}
                                            {s.doc_name && (
                                                <span className="as-chip"><FileText size={12} /> {s.doc_name}</span>
                                            )}
                                            {s.result_url && getSafeHttpUrl(s.result_url) && (
                                                <a href={getSafeHttpUrl(s.result_url)} target="_blank" rel="noopener noreferrer" className="as-chip as-chip-link">
                                                    <ExternalLink size={12} /> Ver Resultados
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <div className="as-add-card" onClick={() => handleOpenModal('survey')}>
                                <Plus size={30} />
                                <span>Nueva Encuesta</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="side-col">
                    <div className="as-stat-card glass">
                        <BarChart3 size={28} style={{color:'var(--color-success)'}} />
                        <div>
                            <span className="as-stat-val" style={{color:'var(--color-success)'}}>{surveys.length}</span>
                            <span className="as-stat-lbl">Encuestas activas</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderAuditTab = () => (
        <div className="audit-section animate-fade">
            <div className="log-container glass">
                <div className="log-header">
                    <History size={20} className="text-primary" />
                    <div className="title-group">
                        <h3>Control de Cambios y Actividad</h3>
                        <p className="as-sub">Trazabilidad completa de las acciones realizadas en el sistema</p>
                    </div>
                    <span className="log-count">{logs.length} entradas registradas</span>
                </div>
                <div className="log-table-wrapper">
                    <table className="log-table">
                        <thead>
                            <tr>
                                <th><Clock size={14} /> Fecha y Hora</th>
                                <th><User size={14} /> Usuario</th>
                                <th>Módulo</th>
                                <th>Acción</th>
                                <th>Detalles</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.length > 0 ? (
                                logs.map(log => (
                                    <tr key={log.id}>
                                        <td className="timestamp">{log.timestamp}</td>
                                        <td>
                                            <div className="user-cell">
                                                <span className="user-name">{log.user_name}</span>
                                                <span className={`role-badge ${log.role}`}>{log.role === 'admin' ? 'Administrador' : 'Auditor'}</span>
                                            </div>
                                        </td>
                                        <td><span className="module-tag">{log.module}</span></td>
                                        <td><span className={`action-tag ${log.action.toLowerCase()}`}>{log.action}</span></td>
                                        <td className="details-cell">{log.details}</td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="empty-logs">
                                        <Database size={32} className="text-dim mb-small" />
                                        <p>No hay registros de cambios guardados.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    /* ─── MODAL FIELDS ─── */
    const auditFields = (
        <>
            <div className="form-group">
                <label>Título de la Auditoría*</label>
                <input name="title" value={formData.title} onChange={handleFormChange} placeholder="Ej: Auditoría Interna ISO 9001" />
            </div>
            <div className="grid-cols">
                <div className="form-group">
                    <label>Fecha de Auditoría*</label>
                    <input type="date" name="date" value={formData.date} onChange={handleFormChange} />
                </div>
                <div className="form-group">
                    <label>Estado</label>
                    <select name="status" value={formData.status} onChange={handleFormChange}>
                        <option value="Pendiente">Pendiente</option>
                        <option value="Planificada">Planificada</option>
                        <option value="En Curso">En Curso</option>
                        <option value="Completada">Completada</option>
                    </select>
                </div>
            </div>
            <div className="form-group">
                <label>Auditor / Responsable*</label>
                <input name="responsible" value={formData.responsible} onChange={handleFormChange} placeholder="Nombre del auditor o equipo" />
            </div>
            <div className="form-group">
                <label>Documento Asociado (referencia)</label>
                <select name="docId" value={formData.docId} onChange={handleFormChange}>
                    <option value="">— Sin documento —</option>
                    {availableDocs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
            </div>
            <div className="form-group">
                <label>URL de Resultados</label>
                <input type="url" name="resultUrl" value={formData.resultUrl} onChange={handleFormChange} placeholder="https://drive.google.com/..." />
            </div>
        </>
    );

    const surveyFields = (
        <>
            <div className="form-group">
                <label>Título de la Encuesta*</label>
                <input name="title" value={formData.title} onChange={handleFormChange} placeholder="Ej: Satisfacción de Padres 2026" />
            </div>
            <div className="grid-cols">
                <div className="form-group">
                    <label>Fecha de Cierre*</label>
                    <input type="date" name="date" value={formData.date} onChange={handleFormChange} />
                </div>
                <div className="form-group">
                    <label>Estado</label>
                    <select name="status" value={formData.status} onChange={handleFormChange}>
                        <option value="Pendiente">Pendiente</option>
                        <option value="En Curso">En Curso</option>
                        <option value="Cerrada">Cerrada</option>
                    </select>
                </div>
            </div>
            <div className="form-group">
                <label>Responsable / Población Objetivo*</label>
                <input name="responsible" value={formData.responsible} onChange={handleFormChange} placeholder="Ej: Padres de familia / RRHH" />
            </div>
            <div className="grid-cols">
                <div className="form-group">
                    <label>Documento Asociado</label>
                    <select name="docId" value={formData.docId} onChange={handleFormChange}>
                        <option value="">— Sin documento —</option>
                        {availableDocs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                </div>
                <div className="form-group">
                    <label>Grupo de Interés</label>
                    <select name="stakeholderId" value={formData.stakeholderId} onChange={handleFormChange}>
                        <option value="">— Sin grupo —</option>
                        {availableStakeholders.map(s => <option key={s.id} value={s.id}>{s.name} ({s.type})</option>)}
                    </select>
                </div>
            </div>
            <div className="form-group">
                <label>URL de Resultados (Google Forms / Drive)</label>
                <input type="url" name="resultUrl" value={formData.resultUrl} onChange={handleFormChange} placeholder="https://forms.google.com/..." />
            </div>
        </>
    );

    const generateReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const primaryColor = getSafeCssColor(getComputedStyle(document.documentElement).getPropertyValue('--color-primary'), '#2563eb');
        const esc = escapeHtml;
        
        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Reporte de Evaluación Institucional</title>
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
                .Pendiente { background: #fef3c7; color: #92400e; }
                .Planificada { background: #dbeafe; color: #1e40af; }
                .En.Curso { background: #d1fae5; color: #065f46; }
                .Completada { background: #f3f4f6; color: #374151; }
                .Cerrada { background: #f3f4f6; color: #374151; }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="school-info">
                    <h1>${esc(settings?.name || 'CENTRO EDUCATIVO')}</h1>
                    <p>${esc(settings?.address || 'Módulo de Evaluación y Control de Calidad')}</p>
                    <p>Tel: ${esc(settings?.phone || '---')} | Email: ${esc(settings?.email || '---')}</p>
                    <p>RNC: ${esc(settings?.rnc || '---')}</p>
                </div>
                <div class="report-meta">
                    <h2>Auditorías y Encuestas</h2>
                    <p>${esc(date)}</p>
                </div>
            </div>
    `;

        // Section: Audits
        html += `<h2 class="section-title">1. Plan de Auditorías Internas y Externas</h2>`;
        html += `<table>
            <thead>
                <tr>
                    <th width="8%">ID</th>
                    <th width="35%">AUDITORÍA</th>
                    <th width="15%">FECHA</th>
                    <th width="25%">RESPONSABLE</th>
                    <th width="17%">ESTADO</th>
                </tr>
            </thead>
            <tbody>`;
        if (audits.length === 0) {
            html += `<tr><td colspan="5" align="center" style="font-style:italic; color:#94a3b8">No hay auditorías registradas</td></tr>`;
        } else {
            audits.forEach(a => {
                const sCls = esc(String(a.status || '').replace(/[^a-zA-Z0-9 ]/g, '').replace(' ', '.'));
                html += `<tr>
                    <td><strong>#${a.id > 0 ? esc(a.id) : '-'}</strong></td>
                    <td><strong>${esc(a.title)}</strong><br/><span style="font-size:0.7em; color:#64748b">${esc(a.doc_name || 'Sin documento base')}</span></td>
                    <td>${esc(a.date)}</td>
                    <td>${esc(a.responsible)}</td>
                    <td><span class="status-badge ${sCls}">${esc(a.status)}</span></td>
                </tr>`;
            });
        }
        html += `</tbody></table>`;

        // Section: Surveys
        html += `<h2 class="section-title">2. Encuestas de Satisfacción</h2>`;
        html += `<table>
            <thead>
                <tr>
                    <th width="8%">ID</th>
                    <th width="35%">ENCUESTA</th>
                    <th width="15%">FECHA</th>
                    <th width="25%">RESPONSABLE</th>
                    <th width="17%">ESTADO</th>
                </tr>
            </thead>
            <tbody>`;
        if (surveys.length === 0) {
            html += `<tr><td colspan="5" align="center" style="font-style:italic; color:#94a3b8">No hay encuestas registradas</td></tr>`;
        } else {
            surveys.forEach(s => {
                const sCls = esc(String(s.status || '').replace(/[^a-zA-Z0-9 ]/g, '').replace(' ', '.'));
                html += `<tr>
                    <td><strong>#${s.id > 0 ? esc(s.id) : '-'}</strong></td>
                    <td><strong>${esc(s.title)}</strong><br/><span style="font-size:0.7em; color:#64748b">${s.result_url ? 'Enlace vinculado' : 'Sin enlace externo'}</span></td>
                    <td>${esc(s.date)}</td>
                    <td>${esc(s.responsible)}</td>
                    <td><span class="status-badge ${sCls}">${esc(s.status)}</span></td>
                </tr>`;
            });
        }
        html += `</tbody></table>`;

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
        logAction('Encuestas y Auditorías', 'Reporte', 'Se generó el reporte PDF de Evaluaciones');
    };

    /* ─── MAIN RENDER ─── */
    return (
        <div className="as-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 className="module-header-title">Evaluación</h1>
                    <p className="module-header-subtitle">Control de calidad, cumplimiento normativo y seguimiento de la actividad institucional.</p>
                </div>
                <button className="btn btn-primary print-hide" onClick={generateReport}>
                    <FileText size={16} />
                    <span>Generar Reporte</span>
                </button>
            </header>

            <div className="tabs-container mt-medium">
                <button className={`tab-btn ${activeTab === 'audits' ? 'active' : ''}`} onClick={() => setActiveTab('audits')}>
                    <ClipboardList size={17} /> Auditorías
                </button>
                <button className={`tab-btn ${activeTab === 'surveys' ? 'active' : ''}`} onClick={() => setActiveTab('surveys')}>
                    <BarChart3 size={17} /> Encuestas
                </button>
                {isAdmin && (
                    <button className={`tab-btn ${activeTab === 'changes' ? 'active' : ''}`} onClick={() => setActiveTab('changes')}>
                        <History size={17} /> Control de Cambios
                    </button>
                )}
            </div>

            <div className="mt-large">
                {activeTab === 'audits' ? renderAudits() : (activeTab === 'surveys' ? renderSurveys() : renderAuditTab())}
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setFormData(INITIAL_FORM); setSelectedId(null); }}
                title={selectedId ? (activeTab === 'audit' ? 'Editar Auditoría' : 'Editar Encuesta') : (activeTab === 'audit' ? 'Nueva Auditoría' : 'Nueva Encuesta')}
            >
                {modalType === 'audit' ? auditFields : surveyFields}
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                    <button className="btn btn-primary" onClick={handleSave}>
                        <Plus size={16} /> {selectedId ? 'Guardar Cambios' : (modalType === 'audit' ? 'Crear Auditoría' : 'Crear Encuesta')}
                    </button>
                </div>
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

            <style jsx>{`
                /* Page */
                .as-page { padding-bottom: 4rem; }

                

                /* Grid layout */
                .as-grid { display: grid; grid-template-columns: 1fr 280px; gap: 2rem; align-items: start; }
                @media (max-width: 1024px) { .as-grid { grid-template-columns: 1fr; } }

                /* Card base */
                .as-card { border-radius: var(--radius-lg); padding: 1.8rem; }
                .as-card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.4rem; }
                .as-card-header h3 { font-size: 1.2rem; font-weight: 800; margin: 0; }
                .as-sub { font-size: 0.82rem; color: var(--color-text-dim); margin-top: 0.2rem; }

                /* Search */
                .as-search {
                    display: flex; align-items: center; gap: 0.7rem;
                    background: rgba(0,0,0,0.035); border: 1px solid transparent;
                    padding: 0.6rem 1rem; border-radius: var(--radius-md);
                    margin-bottom: 1.4rem; transition: all 0.2s;
                }
                .as-search:focus-within { background: white; border-color: var(--color-primary); box-shadow: 0 0 0 3px var(--color-primary-light); }
                .as-search input { flex:1; border: none; outline: none; background: transparent; font-size: 0.9rem; }

                /* Audit list */
                .as-audit-list { display: flex; flex-direction: column; gap: 1rem; }
                .as-audit-row {
                    display: flex; align-items: center; gap: 1.2rem;
                    padding: 1.2rem 1.4rem; border-radius: var(--radius-lg);
                    border: 1px solid rgba(0,0,0,0.05); transition: all 0.22s;
                }
                .as-audit-row:hover { transform: translateY(-2px); border-color: var(--color-primary); box-shadow: var(--shadow-md); }
                .as-audit-icon {
                    width: 42px; height: 42px; min-width: 42px;
                    border-radius: 12px; background: var(--color-panel-light);
                    display: flex; align-items: center; justify-content: center;
                    color: var(--color-primary);
                }
                .as-audit-body { flex: 1; min-width: 0; }
                .as-audit-body h4 { font-size: 1rem; font-weight: 700; margin: 0 0 0.3rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .as-audit-meta { display: flex; gap: 1.2rem; flex-wrap: wrap; font-size: 0.82rem; color: var(--color-text-dim); }
                .as-audit-meta span { display: flex; align-items: center; gap: 0.35rem; }

                /* Chips */
                .as-chip {
                    display: inline-flex; align-items: center; gap: 0.35rem;
                    font-size: 0.74rem; font-weight: 600;
                    background: rgba(0,0,0,0.04); padding: 0.2rem 0.55rem;
                    border-radius: 20px; color: var(--color-text-dim);
                    text-decoration: none;
                }
                .as-chip-link { color: var(--color-primary); cursor: pointer; background: rgba(79,70,229,0.07); }
                .as-chip-link:hover { background: rgba(79,70,229,0.14); }

                /* Status badge */
                .as-status {
                    display: inline-flex; align-items: center; gap: 0.35rem;
                    font-size: 0.74rem; font-weight: 700; padding: 0.3rem 0.7rem;
                    border-radius: 20px; white-space: nowrap;
                }
                .sth-pending  { background: #fef3c7; color: #92400e; }
                .sth-planned  { background: #dbeafe; color: #1e40af; }
                .sth-active   { background: #d1fae5; color: #065f46; }
                .sth-done     { background: #f3f4f6; color: #374151; }

                /* Icon buttons */
                .icon-btn-sm {
                    width: 34px; height: 34px; min-width: 34px;
                    display: flex; align-items: center; justify-content: center;
                    border-radius: var(--radius-sm); border: none; background: transparent;
                    cursor: pointer; color: var(--color-text-dim); transition: all 0.18s;
                }
                .icon-btn-sm:hover { background: rgba(0,0,0,0.06); color: var(--color-text); }
                .icon-btn-sm.danger:hover { background: rgba(239,68,68,0.1); color: #dc2626; }

                /* Buttons */
                .btn {
                    display: inline-flex; align-items: center; gap: 0.5rem;
                    padding: 0.65rem 1.2rem; border-radius: var(--radius-md);
                    font-weight: 600; font-size: 0.9rem; cursor: pointer;
                    border: none; transition: all 0.2s; white-space: nowrap;
                }
                .btn-primary { background: var(--color-primary); color: white; }
                .btn-primary:hover { opacity: 0.9; transform: translateY(-1px); box-shadow: var(--shadow-md); }
                .btn-outline { background: transparent; border: 1px solid rgba(0,0,0,0.12); color: var(--color-text-dim); }
                .btn-ghost:hover { background: rgba(0,0,0,0.04); color: var(--color-text); }

                /* Survey grid */
                .as-survey-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.2rem; }
                .as-survey-card {
                    padding: 1.4rem; border-radius: var(--radius-lg);
                    border: 1px solid rgba(0,0,0,0.06); display: flex;
                    flex-direction: column; gap: 1rem; transition: all 0.25s;
                }
                .as-survey-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-md); border-color: var(--color-primary); }
                .as-survey-head { display: flex; align-items: center; gap: 0.6rem; }
                .as-dot { width: 9px; height: 9px; border-radius: 50%; }
                .as-dot.active { background: var(--color-success); box-shadow: 0 0 6px var(--color-success); }
                .as-dot.idle { background: var(--color-text-dim); }
                .as-status-lbl { font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-text-dim); }
                .as-survey-body h4 { font-size: 1rem; font-weight: 700; color: var(--color-text); }

                /* Add card */
                .as-add-card {
                    border: 2px dashed rgba(0,0,0,0.12); border-radius: var(--radius-lg);
                    display: flex; flex-direction: column; align-items: center;
                    justify-content: center; gap: 0.8rem; color: var(--color-text-dim);
                    cursor: pointer; min-height: 180px; font-weight: 700; font-size: 0.9rem;
                    transition: all 0.2s;
                }
                .as-add-card:hover { border-color: var(--color-primary); color: var(--color-primary); background: rgba(79,70,229,0.02); }

                /* Side cards */
                .as-stat-card {
                    display: flex; align-items: center; gap: 1.2rem;
                    padding: 1.4rem; border-radius: var(--radius-lg);
                    border: 1px solid rgba(0,0,0,0.05);
                }
                .as-stat-val { display: block; font-size: 2rem; font-weight: 800; color: var(--color-primary); line-height: 1; }
                .as-stat-lbl { display: block; font-size: 0.8rem; color: var(--color-text-dim); margin-top: 0.3rem; font-weight: 600; }
                .as-info-card {
                    display: flex; align-items: flex-start; gap: 1rem;
                    padding: 1.3rem; border-radius: var(--radius-lg);
                    border: 1px solid rgba(0,0,0,0.05); margin-top: 1.2rem;
                    font-size: 0.83rem; color: var(--color-text-dim); line-height: 1.5;
                }
                .as-info-icon { flex-shrink: 0; color: var(--color-warning, #f59e0b); margin-top: 0.1rem; }

                /* Empty state */
                .as-empty { padding: 3rem; text-align: center; color: var(--color-text-dim); font-style: italic; border-radius: var(--radius-md); }

                /* Form */
                .as-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
                .as-url-input {
                    display: flex; align-items: center; gap: 0.6rem;
                    background: rgba(0,0,0,0.03); border: 1px solid rgba(0,0,0,0.1);
                    border-radius: var(--radius-md); padding: 0 0.8rem; transition: all 0.2s;
                    color: var(--color-primary);
                }
                .as-url-input:focus-within { border-color: var(--color-primary); background: white; box-shadow: 0 0 0 3px var(--color-primary-light); }
                .as-url-input input { flex:1; border: none; outline: none; background: transparent; padding: 0.6rem 0; font-size: 0.9rem; }
                .as-form-actions { display: flex; justify-content: flex-end; gap: 0.8rem; margin-top: 1.8rem; padding-top: 1.2rem; border-top: 1px solid rgba(0,0,0,0.07); }
            `}</style>
        </div>
    );
};

export default Evaluacion;
