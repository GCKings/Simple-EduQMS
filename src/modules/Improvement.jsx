import React, { useState, useEffect } from 'react';
import {
    Plus,
    Search,
    Filter,
    CheckCircle2,
    Clock,
    AlertCircle,
    Calendar,
    User,
    MoreHorizontal,
    TrendingUp,
    Archive,
    Edit3,
    X,
    Circle,
    Layers,
    Activity,
    FileText,
    Settings,
    Box,
    Wind,
    AlertTriangle,
    Target,
    ChevronDown
} from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { escapeHtml } from '../utils/sanitize';

const Improvement = () => {
    const { isAdmin, logAction, user } = useAuth();
    const socket = useSocket();
    const [activeTab, setActiveTab] = useState('improvement'); // risks | improvement
    const [searchTerm, setSearchTerm] = useState('');

    const [actions, setActions] = useState([]);
    const [risks, setRisks] = useState([]);
    const [ishikawas, setIshikawas] = useState([]);
    const [processOptions, setProcessOptions] = useState([]);
    const [expandedIshikawas, setExpandedIshikawas] = useState({});
    const [settings, setSettings] = useState(null);

    // Modal State
    const [actionModal, setActionModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: '', type: 'corrective', source: '', problem: '', description: '', priority: 'Media', status: 'Pendiente', date: new Date().toISOString().split('T')[0], startDate: new Date().toISOString().split('T')[0], endDate: '', owner: '', risk_id: '', ishikawa_id: '' }
    });

    const [ishikawaModal, setIshikawaModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: '', problem: '', source: '', causes: { manpower: [], machines: [], methods: [], materials: [], measurements: [], environment: [] }, date: new Date().toISOString().split('T')[0], owner: '' }
    });
    const [riskModal, setRiskModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: '', risk: '', process_id: '', process: '', description: '', source: '', prob: 1, impact: 1, status: 'No Iniciado' }
    });

    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });

    const fetchIshikawas = async () => {
        try {
            const res = await fetch('/api/ishikawas');
            const data = await res.json();
            setIshikawas(data.map(i => ({ ...i, causes: typeof i.causes === 'string' ? JSON.parse(i.causes) : i.causes })));
        } catch (err) {
            console.error('Error fetching ishikawas:', err);
        }
    };

    useEffect(() => {
        fetchImprovements();
        fetchRisks();
        fetchIshikawas();
        fetchProcessOptions();
        fetchSettings();

        if (socket) {
            const handleUpdate = (data) => {
                if (data.module === 'Mejora Continua' || data.module === 'Riesgos' ||
                    data.module === 'Procesos' || data.module === 'processes' ||
                    data.module === 'Settings' || data.module === 'All') {
                    console.log('[WS] Datos de Mejora/Riesgos actualizados');
                    fetchImprovements();
                    fetchRisks();
                    fetchProcessOptions();
                    if (data.module === 'Settings') fetchSettings();
                }
            };
            socket.on('DATA_UPDATED', handleUpdate);
            return () => socket.off('DATA_UPDATED', handleUpdate);
        }
    }, [socket]);

    const fetchSettings = async () => {
        try {
            const res = await fetch('/api/settings');
            if (res.ok) {
                const data = await res.json();
                if (data && data.name) setSettings(data);
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const fetchImprovements = async () => {
        try {
            const res = await fetch('/api/improvements');
            if (res.ok) {
                const data = await res.json();
                setActions(data);
            }
        } catch (error) {
            console.error('Error fetching improvements:', error);
        }
    };

    const fetchRisks = async () => {
        try {
            const response = await fetch('/api/risks');
            if (response.ok) {
                const data = await response.json();
                setRisks(data);
            }
        } catch (error) {
            console.error('Error fetching risks:', error);
        }
    };

    const fetchProcessOptions = async () => {
        try {
            const response = await fetch('/api/processes');
            if (response.ok) {
                const data = await response.json();
                setProcessOptions(data);
            }
        } catch (error) {
            console.error('Error fetching process options:', error);
        }
    };

    const fetchNextId = async (endpoint, fallbackId) => {
        try {
            const res = await fetch(endpoint);
            if (!res.ok) return fallbackId;
            const data = await res.json();
            return data.id || fallbackId;
        } catch (error) {
            console.error('Error fetching next ID:', error);
            return fallbackId;
        }
    };

    const getStatusIcon = (status) => {
        switch (status) {
            case 'Finalizada': return <CheckCircle2 size={16} className="text-success" />;
            case 'En Proceso': return <Clock size={16} className="text-warning" />;
            default: return <Circle size={16} className="text-dim" />;
        }
    };

    const getPriorityClass = (priority) => {
        switch (priority) {
            case 'Crítica': return 'p-critical';
            case 'Alta': return 'p-high';
            case 'Baja': return 'p-low';
            default: return 'p-medium';
        }
    };

    const getRiskLevel = (p, i) => {
        const score = p * i;
        if (score >= 15) return 'critical';
        if (score >= 8) return 'high';
        if (score >= 4) return 'medium';
        return 'low';
    };

    // CRUD Handlers
    const openAddAction = async () => {
        const type = activeTab === 'risks' ? 'proactive' : 'corrective';
        const year = new Date().getFullYear();
        const sameTypeCount = actions.filter(action => action.type === type).length + 1;
        const fallbackId = `${type === 'corrective' ? 'AC' : 'PM'}-${year}-${String(sameTypeCount).padStart(3, '0')}`;
        const nextId = await fetchNextId(`/api/improvements/next-id?type=${type}`, fallbackId);
        setActionModal({
            isOpen: true,
            index: -1,
            data: { id: nextId, type, source: '', problem: '', description: '', priority: 'Media', status: 'Pendiente', date: new Date().toISOString().split('T')[0], owner: '' }
        });
    };

    const openEditAction = (id) => {
        const index = actions.findIndex(a => a.id === id);
        setActionModal({ isOpen: true, index, data: { ...actions[index] } });
    };

    const saveAction = async () => {
        const { index, data } = actionModal;
        if (!data.description || !data.owner || !data.id) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        try {
            if (index === -1) {
                const res = await fetch('/api/improvements', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                if (!res.ok) {
                    const error = await res.json();
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error de Guardado',
                        message: error.error || 'Error al guardar la acción',
                        type: 'alert'
                    });
                    return;
                }
            } else {
                await fetch(`/api/improvements/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            logAction('Mejora Continua', actionType, `${data.id}: ${data.description.substring(0, 30)}...`);
            await fetchImprovements();
            setActionModal({ ...actionModal, isOpen: false });
        } catch (error) {
            console.error('Error saving action:', error);
        }
    };

    const archiveAction = (id) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar la acción "${id}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/improvements/${id}/archive`, { method: 'POST' });
                    logAction('Mejora Continua', 'Archivado', `Acción archivada: ${id}`);
                    await fetchImprovements();
                } catch (error) {
                    console.error('Error archiving action:', error);
                }
            }
        });
    };

    const filteredActions = actions.filter(a => {
        const tabType = activeTab === 'risks' ? 'proactive' : 'corrective';
        return a.type === tabType &&
            (a.description.toLowerCase().includes(searchTerm.toLowerCase()) || a.id.toLowerCase().includes(searchTerm.toLowerCase()));
    });

    // Risks Handlers
    const openAddRisk = async () => {
        const nextNumber = risks.length > 0 ? Math.max(...risks.map(r => parseInt(r.id.replace('R', '')) || 0)) + 1 : 1;
        const nextId = await fetchNextId('/api/risks/next-id', `R${nextNumber}`);
        setRiskModal({
            isOpen: true,
            index: -1,
            data: { id: nextId, risk: '', process_id: '', process: '', description: '', source: '', prob: 1, impact: 1, status: 'No Iniciado' }
        });
    };

    const openEditRisk = (index) => {
        const risk = risks[index];
        setRiskModal({ isOpen: true, index, data: { ...risk, risk: risk.risk || risk.description || '', process_id: risk.process_id || '' } });
    };

    const saveRisk = async () => {
        const { index, data } = riskModal;
        if (!data.risk || !data.description || !data.process_id || !data.id) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        const linkedProcess = processOptions.find(process => process.id === data.process_id);
        const riskPayload = {
            ...data,
            process: linkedProcess?.name || data.process || ''
        };
        try {
            if (index === -1) {
                const res = await fetch('/api/risks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(riskPayload)
                });
                if (!res.ok) {
                    const error = await res.json();
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error de Guardado',
                        message: error.error || 'Error al guardar el riesgo',
                        type: 'alert'
                    });
                    return;
                }
            } else {
                await fetch(`/api/risks/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(riskPayload)
                });
            }
            logAction('Riesgos', actionType, `Riesgo ${data.id}: ${data.risk}`);
            await fetchRisks();
            setRiskModal({ ...riskModal, isOpen: false });
        } catch (error) {
            console.error('Error saving risk:', error);
        }
    };

    const openAddIshikawa = async () => {
        const year = new Date().getFullYear();
        const fallbackId = `ISH-${year}-${String(ishikawas.length + 1).padStart(3, '0')}`;
        const nextId = await fetchNextId('/api/ishikawas/next-id', fallbackId);
        setIshikawaModal({
            isOpen: true,
            index: -1,
            data: { id: nextId, problem: '', source: '', causes: { manpower: [], machines: [], methods: [], materials: [], measurements: [], environment: [] }, date: new Date().toISOString().split('T')[0], owner: '' }
        });
    };

    const openEditIshikawa = (id) => {
        const item = ishikawas.find(i => i.id === id);
        setIshikawaModal({ isOpen: true, index: 1, data: { ...item } });
    };

    const saveIshikawa = async () => {
        const { index, data } = ishikawaModal;
        if (!data.problem || !data.id) return;

        try {
            if (index === -1) {
                await fetch('/api/ishikawas', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                logAction('CREAR', 'Ishikawa Diagram', `Diagrama creado: ${data.id}`);
            } else {
                await fetch(`/api/ishikawas/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                logAction('EDITAR', 'Ishikawa Diagram', `Diagrama actualizado: ${data.id}`);
            }
            fetchIshikawas();
            setIshikawaModal({ ...ishikawaModal, isOpen: false });
        } catch (err) {
            console.error('Error saving ishikawa:', err);
        }
    };

    const archiveIshikawa = (id) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: '¿Está seguro de que desea archivar este análisis Ishikawa? Los datos se conservarán en el sistema.',
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                await fetch(`/api/ishikawas/${id}`, { method: 'DELETE' });
                logAction('ELIMINAR', 'Ishikawa Diagram', `Diagrama archivado: ${id}`);
                fetchIshikawas();
            }
        });
    };

    const renderIshikawaDiagram = (ishikawa, showHeader = true) => {
        const categories = [
            { key: 'manpower', label: 'Mediadores (Docentes)', icon: <User size={14} /> },
            { key: 'methods', label: 'Métodos Pedagógicos', icon: <FileText size={14} /> },
            { key: 'machines', label: 'Medios y Tecnología', icon: <Settings size={14} /> },
            { key: 'materials', label: 'Materiales Didácticos', icon: <Box size={14} /> },
            { key: 'measurements', label: 'Métricas de Evaluación', icon: <Activity size={14} /> },
            { key: 'environment', label: 'Medio Escolar / Clima', icon: <Wind size={14} /> }
        ];

        return (
            <div className="ishikawa-wrap glass animate-fade">
                {showHeader && (
                    <div className="ishikawa-header">
                        <div>
                            <span className="ishikawa-id">{ishikawa.id}</span>
                            <span className="ishikawa-date">{ishikawa.date}</span>
                            {ishikawa.source && (
                                <span style={{ marginLeft: '1.5rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase' }}>
                                    <Target size={12} style={{ marginRight: '0.3rem', verticalAlign: 'middle' }} />
                                    Fuente: {ishikawa.source}
                                </span>
                            )}
                        </div>
                        {isAdmin && (
                            <div className="ishikawa-actions">
                                <button className="icon-btn-sm" title="Editar" onClick={() => openEditIshikawa(ishikawa.id)}><Edit3 size={16} /></button>
                                <button className="icon-btn-sm" title="Archivar" style={{ opacity: 0.6 }} onClick={() => archiveIshikawa(ishikawa.id)}><Archive size={16} /></button>
                            </div>
                        )}
                    </div>
                )}

                <div className="ishikawa-container">
                    <div className="fish-bone-main"></div>
                    <div className="ishikawa-top">
                        {categories.slice(0, 3).map(cat => (
                            <div key={cat.key} className="ishikawa-branch top">
                                <div className="branch-label">{cat.icon} {cat.label}</div>
                                <div className="branch-line"></div>
                                <div className="cause-list">
                                    {(ishikawa.causes[cat.key] || []).map((cause, i) => (
                                        <div key={i} className="cause-item">{cause}</div>
                                    ))}
                                    {ishikawa.causes[cat.key]?.length === 0 && <div className="cause-placeholder">Sin causas</div>}
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="ishikawa-head">
                        <div className="head-content">
                            <AlertCircle size={20} className="text-danger" />
                            <div className="problem-text">{ishikawa.problem}</div>
                        </div>
                    </div>
                    <div className="ishikawa-bottom">
                        {categories.slice(3).map(cat => (
                            <div key={cat.key} className="ishikawa-branch bottom">
                                <div className="cause-list">
                                    {(ishikawa.causes[cat.key] || []).map((cause, i) => (
                                        <div key={i} className="cause-item">{cause}</div>
                                    ))}
                                    {ishikawa.causes[cat.key]?.length === 0 && <div className="cause-placeholder">Sin causas</div>}
                                </div>
                                <div className="branch-line"></div>
                                <div className="branch-label">{cat.icon} {cat.label}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    };

    const toggleIshikawa = (id) => {
        setExpandedIshikawas(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const renderIshikawaCard = (ishikawa) => {
        const isExpanded = Boolean(expandedIshikawas[ishikawa.id]);
        const causeCount = Object.values(ishikawa.causes || {}).reduce((total, causes) => (
            total + (Array.isArray(causes) ? causes.length : 0)
        ), 0);

        return (
            <div key={ishikawa.id} className={`ishikawa-card glass ${isExpanded ? 'expanded' : ''}`}>
                <button className="ishikawa-card-summary" onClick={() => toggleIshikawa(ishikawa.id)}>
                    <span className="ishikawa-card-code">{ishikawa.id}</span>
                    <span className="ishikawa-card-problem">{ishikawa.problem}</span>
                    <span className="ishikawa-card-meta">{ishikawa.date || 'Sin fecha'} · {causeCount} causas</span>
                    <ChevronDown size={18} className="ishikawa-card-chevron" />
                </button>

                {isAdmin && (
                    <div className="ishikawa-card-actions">
                        <button className="icon-btn-sm" title="Editar" onClick={() => openEditIshikawa(ishikawa.id)}><Edit3 size={16} /></button>
                        <button className="icon-btn-sm" title="Archivar" style={{ opacity: 0.6 }} onClick={() => archiveIshikawa(ishikawa.id)}><Archive size={16} /></button>
                    </div>
                )}

                {isExpanded && (
                    <div className="ishikawa-card-detail">
                        {ishikawa.source && (
                            <div className="ishikawa-card-source">
                                <Target size={12} />
                                <span>Fuente: {ishikawa.source}</span>
                            </div>
                        )}
                        {renderIshikawaDiagram(ishikawa, false)}
                    </div>
                )}
            </div>
        );
    };

    const archiveRisk = (index) => {
        const archived = risks[index];
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar el riesgo "${archived.id}: ${archived.risk || archived.description}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/risks/${archived.id}/archive`, { method: 'POST' });
                    logAction('Riesgos', 'Archivado', `Riesgo ${archived.id} archivado`);
                    await fetchRisks();
                } catch (error) {
                    console.error('Error archiving risk:', error);
                }
            }
        });
    };

    const generateReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const esc = escapeHtml;
        const primaryColor = '#007AFF'; // Apple Blue
        const accentColor = '#5AC8FA'; // Apple Teal
        const grayColor = '#F1F5F9';

        const corrective = actions.filter(a => a.type === 'corrective');
        const proactive = actions.filter(a => a.type === 'proactive');

        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Mejora Continua y Riesgos</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
                :root { --color-primary: ${primaryColor}; }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Inter', sans-serif; color: #1e293b; background: white; font-size: 11px; padding: 30px 50px; }
                .report-header { 
                    background: #F1F5F9;
                    border: 1px solid #E2E8F0;
                    border-radius: 10px;
                    padding: 20px 24px;
                    margin-bottom: 10px; 
                    display: flex; 
                    justify-content: space-between; 
                    align-items: center;
                    position: relative;
                    overflow: hidden;
                }
                
                /* Matrix Print Styles */
                .matrix-print-wrap { display: flex; gap: 20px; align-items: flex-start; margin: 25px 0; }
                .matrix-grid-print { display: grid; grid-template-columns: 25px repeat(5, 40px); grid-template-rows: repeat(5, 40px) 25px; gap: 2px; }
                .cell-p { border: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; font-size: 6px; font-weight: 800; }
                .cell-p.critical { background-color: #fee2e2 !important; }
                .cell-p.high { background-color: #ffedd5 !important; }
                .cell-p.medium { background-color: #eff6ff !important; }
                .cell-p.low { background-color: #f0fdf4 !important; }
                .axis-lbl-p { display: flex; align-items: center; justify-content: center; font-weight: 800; color: #64748b; font-size: 8px; }
                .risk-dot-p { width: 14px; height: 14px; border-radius: 50%; background: #007AFF !important; color: white !important; display: flex; align-items: center; justify-content: center; margin: 1px; border: 1px solid white; }

                /* Ishikawa Print Styles */
                .ishikawa-print-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; margin-bottom: 20px; page-break-inside: avoid; }
                .ish-diag-p { position: relative; height: 180px; margin: 10px 0; display: flex; flex-direction: column; justify-content: center; }
                .ish-line-p { position: absolute; left: 0; right: 100px; height: 2px; background: var(--color-primary) !important; top: 50%; }
                .ish-head-p { position: absolute; right: 0; top: 50%; transform: translateY(-50%); width: 95px; border: 2px solid var(--color-primary); padding: 5px; font-weight: 800; font-size: 8px; text-align: center; background: white; border-radius: 4px; }
                .ish-sections-p { display: flex; justify-content: space-around; height: 75px; }
                .ish-sec-p { width: 80px; font-size: 7px; border-left: 1px dashed #cbd5e1; padding-left: 5px; position: relative; }
                .ish-sec-p.top { align-self: flex-end; border-bottom: 1px solid var(--color-primary); }
                .ish-sec-p.bottom { align-self: flex-start; border-top: 1px solid var(--color-primary); }
                .ish-label-p { font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin-bottom: 3px; }
                .ish-causes-p { color: #475569; font-style: italic; line-height: 1.2; }
                
                .report-header { 
                    background: #F1F5F9;
                    border: 1px solid #E2E8F0;
                    border-radius: 10px;
                    padding: 20px 24px;
                    margin-bottom: 10px; 
                    display: flex; 
                    justify-content: space-between; 
                    align-items: center;
                    position: relative;
                    overflow: hidden;
                }
                .report-header::before {
                    content: '';
                    position: absolute;
                    top: 0; left: 0; width: 4px; height: 100%;
                    background: var(--color-primary);
                }
                .school-info { flex: 1; }
                .school-info h1 { font-size: 1.3rem; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0; line-height: 1.1; letter-spacing: -0.02em; }
                .school-info p { font-size: 0.75rem; color: #475569; font-weight: 600; margin: 2px 0; }
                .report-meta { text-align: right; background: white; padding: 12px 20px; border-radius: 12px; border: 1px solid #f1f5f9; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
                .report-meta h2 { font-size: 1rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin: 0; letter-spacing: 0.02em; }
                .report-meta p { font-size: 0.7rem; color: #64748b; font-weight: 700; margin: 2px 0; text-transform: uppercase; letter-spacing: 0.05em; }

                .report-footer {
                    margin-top: 50px;
                    padding-top: 15px;
                    border-top: 1px solid #f1f5f9;
                    display: flex;
                    justify-content: space-between;
                    font-size: 0.65rem;
                    color: #94a3b8;
                }

                .cover { 
                    background: #F1F5F9; 
                    color: #1E293B; 
                    padding: 30px 40px; 
                    min-height: 80px; 
                    display: flex; 
                    flex-direction: column; 
                    justify-content: center; 
                    border-radius: 12px; 
                    margin-bottom: 25px; 
                    border: 1px solid #E2E8F0;
                    border-left: 10px solid var(--color-primary);
                }
                h2.section-title { 
                    font-size: 1.2rem; 
                    font-weight: 800; 
                    color: var(--color-primary); 
                    border-left: 4px solid var(--color-primary); 
                    padding: 4px 12px; 
                    margin: 35px 0 15px; 
                    text-transform: uppercase; 
                    background: #F8FAFC;
                }
                
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th { background: #f1f5f9; color: #475569; padding: 10px; text-align: left; font-size: 0.8rem; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                td { padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 0.85rem; }
                
                .badge { padding: 4px 10px; border-radius: 6px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.02em; }
                .badge.critical { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }
                .badge.high { background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; }
                .badge.medium { background: #EEF2FF; color: var(--color-primary); border: 1px solid #E0E7FF; }
                .badge.low { background: #f0fdf4; color: #15803d; border: 1px solid #dcfce7; }

                .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 25px; }
                .stat-box { 
                    background: white; 
                    padding: 15px; 
                    border-radius: 12px; 
                    text-align: center; 
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                }
                .stat-box .val { font-size: 1.5rem; font-weight: 800; color: #1e293b; line-height: 1; margin-bottom: 5px; }
                .stat-box .lbl { font-size: 0.65rem; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
                
                @media print { .cover, .badge, th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="school-info">
                    <h1>${esc(settings?.name || 'CENTRO EDUCATIVO')}</h1>
                    <p>${esc(settings?.address || '')}</p>
                    <p>Tel: ${esc(settings?.phone || '')} | Email: ${esc(settings?.email || '')}</p>
                    <p>RNC: ${esc(settings?.rnc || '---')}</p>
                </div>
                <div class="report-meta">
                    <h2>Mejora y Riesgos</h2>
                    <p>QMS | ISO/CAF</p>
                    <p>${esc(date)}</p>
                </div>
            </div>

            <div class="cover">
                <h1 style="font-size: 1.5rem; letter-spacing: -0.01em;">Gestión de Mejora y Riesgos</h1>
                <p style="font-size: 0.8rem; opacity: 0.9; font-weight: 500;">Acciones Preventivas, Correctivas y Control de Riesgos</p>
            </div>
            
            <div class="content">
                <div class="stats-grid">
                    <div class="stat-box">
                        <div class="val">${actions.filter(a => a.status !== 'Finalizada').length}</div>
                        <div class="lbl">Acciones Abiertas</div>
                    </div>
                    <div class="stat-box">
                        <div class="val">${actions.length > 0 ? Math.round((actions.filter(a => a.status === 'Finalizada').length / actions.length) * 100) : 0}%</div>
                        <div class="lbl">Eficacia de Cierre</div>
                    </div>
                    <div class="stat-box">
                        <div class="val" style="color:#dc2626;">${actions.filter(a => a.priority === 'Crítica' && a.status !== 'Finalizada').length}</div>
                        <div class="lbl">Pendientes Críticas</div>
                    </div>
                </div>

                <h2 class="section-title">1. Gestión de Riesgos y Prevención</h2>
                <h3 style="font-size: 0.9rem; color: #64748b; margin-bottom: 8px; text-transform: uppercase;">1.1 Análisis de Riesgos</h3>
                
                <div class="matrix-print-wrap">
                    <div class="matrix-grid-print">
                        ${[5, 4, 3, 2, 1].map(imp => `
                            <div class="axis-lbl-p">${imp}</div>
                            ${[1, 2, 3, 4, 5].map(prob => {
                                const level = getRiskLevel(prob, imp);
                                const inCell = risks.filter(r => Number(r.prob) === prob && Number(r.impact) === imp);
                                return `<div class="cell-p ${level}">
                                    ${inCell.map(r => `<div class="risk-dot-p">${esc(r.id)}</div>`).join('')}
                                </div>`;
                            }).join('')}
                        `).join('')}
                        <div></div><div class="axis-lbl-p"></div>
                        ${[1, 2, 3, 4, 5].map(p => `<div class="axis-lbl-p">${p}</div>`).join('')}
                    </div>
                    <div style="font-size: 8px; color: #64748b;">
                        <strong>Leyenda de Matriz:</strong><br>
                        Vertical: Impacto (1-5)<br>
                        Horizontal: Probabilidad (1-5)<br><br>
                        <span style="color: #b91c1c">■ Crítico</span><br>
                        <span style="color: #c2410c">■ Alto</span><br>
                        <span style="color: var(--color-primary)">■ Medio</span><br>
                        <span style="color: #15803d">■ Bajo</span>
                    </div>
                </div>

                <table>
                    <thead><tr><th>ID</th><th>Riesgo</th><th>Proceso</th><th>Descripción</th><th>Nivel de Riesgo</th><th>Estado</th></tr></thead>
                    <tbody>
                        ${risks.map(r => {
            const level = getRiskLevel(r.prob, r.impact);
            return `
                            <tr>
                                <td style="font-weight:700;">${esc(r.id)}</td>
                                <td>${esc(r.risk || r.description)}</td>
                                <td>${esc(r.process)}</td>
                                <td>${esc(r.description)}</td>
                                <td><span class="badge ${level}">${level === 'critical' ? 'CRÍTICA' : level === 'high' ? 'ALTA' : level === 'medium' ? 'MEDIA' : 'BAJA'}</span></td>
                                <td class="status">${esc(r.status)}</td>
                            </tr>
                            `;
        }).join('')}
                        ${risks.length === 0 ? '<tr><td colspan="6">No hay riesgos registrados</td></tr>' : ''}
                    </tbody>
                </table>

                <h3 style="font-size: 0.9rem; color: #64748b; margin-bottom: 8px; text-transform: uppercase; margin-top: 15px;">1.2 Acciones Preventivas</h3>
                <table>
                    <thead><tr><th>ID</th><th>Descripción de la Acción</th><th>Prioridad</th><th>Responsable</th><th>Estado</th></tr></thead>
                    <tbody>
                        ${proactive.map(a => `
                            <tr>
                                <td style="font-weight:700;">${esc(a.id)}</td>
                                <td>
                                    ${a.risk_id ? `<span class="link-ref">Mitigación de Riesgo: ${esc(a.risk_id)}</span>` : ''}
                                    <div style="font-size: 0.65rem; color: #64748b; margin-bottom: 2px;">
                                        Origen: ${esc(a.risk_id ? (risks.find(r => r.id === a.risk_id)?.source || 'No especificado') : (a.source || 'No especificado'))}
                                    </div>
                                    ${esc(a.description)}<br>
                                </td>
                                <td>
                                    <span class="badge ${a.priority === 'Crítica' ? 'critical' : a.priority === 'Alta' ? 'high' : a.priority === 'Media' ? 'medium' : 'low'}">
                                        ${esc(String(a.priority || '').toUpperCase())}
                                    </span>
                                </td>
                                <td>${esc(a.owner)}</td>
                                <td class="status">${esc(a.status)}</td>
                            </tr>
                        `).join('')}
                        ${proactive.length === 0 ? '<tr><td colspan="5">No hay acciones preventivas registradas</td></tr>' : ''}
                    </tbody>
                </table>
                
                <h2 class="section-title">2. Plan de Mejora Continua</h2>
                
                <h3 style="font-size: 0.9rem; color: #64748b; margin-bottom: 8px; text-transform: uppercase;">2.1 Análisis Ishikawa</h3>
                ${ishikawas.map(ish => {
                    const cats = [
                        { l: 'Personal', k: 'manpower' }, { l: 'Métodos', k: 'methods' }, { l: 'Máquinas', k: 'machines' },
                        { l: 'Materiales', k: 'materials' }, { l: 'Mediciones', k: 'measurements' }, { l: 'Medio', k: 'environment' }
                    ];
                    return `
                    <div class="ishikawa-print-box">
                        <div style="font-size: 9px; font-weight: 800; color: var(--color-primary);">ANÁLISIS: ${esc(ish.id)} | FECHA: ${esc(ish.date)}</div>
                        <div class="ish-diag-p">
                            <div class="ish-sections-p">
                                ${cats.slice(0, 3).map(c => `
                                    <div class="ish-sec-p top">
                                        <div class="ish-label-p">${esc(c.l)}</div>
                                        <div class="ish-causes-p">${esc(ish.causes[c.k]?.join(', ') || 'N/A')}</div>
                                    </div>`).join('')}
                            </div>
                            <div class="ish-line-p"></div>
                            <div class="ish-head-p">${esc(ish.problem)}</div>
                            <div class="ish-sections-p">
                                ${cats.slice(3).map(c => `
                                    <div class="ish-sec-p bottom">
                                        <div class="ish-label-p">${esc(c.l)}</div>
                                        <div class="ish-causes-p">${esc(ish.causes[c.k]?.join(', ') || 'N/A')}</div>
                                    </div>`).join('')}
                            </div>
                        </div>
                    </div>
                `}).join('')}
                ${ishikawas.length === 0 ? '<p style="font-style:italic; font-size:0.8rem; margin-bottom: 15px;">No se han registrado diagramas de Ishikawa.</p>' : ''}

                <h3 style="font-size: 0.9rem; color: #64748b; margin-bottom: 8px; text-transform: uppercase; margin-top: 20px;">2.2 Listado de Acciones Correctivas</h3>
                <table>
                    <thead><tr><th>ID</th><th>Problemática / Acción Correctiva</th><th>Prioridad</th><th>F. Inicio</th><th>F. Fin</th><th>Responsable</th><th>Estado</th></tr></thead>
                    <tbody>
                        ${corrective.map(a => `
                            <tr>
                                <td style="font-weight:700; vertical-align: top;">${esc(a.id)}</td>
                                <td>
                                    ${a.ishikawa_id ? `<span class="link-ref">Vinculado a Análisis: ${esc(a.ishikawa_id)}</span>` : ''}
                                    <div style="font-size: 0.65rem; color: #64748b; margin-bottom: 4px;">
                                        Origen: ${esc(a.ishikawa_id ? (ishikawas.find(i => i.id === a.ishikawa_id)?.source || 'No especificado') : (a.source || 'No especificado'))}
                                    </div>
                                    <div class="problem-box">
                                        <div class="problem-label">Problemática:</div>
                                        <div class="problem-val">${esc(a.ishikawa_id ? ishikawas.find(i => i.id === a.ishikawa_id)?.problem : (a.problem || 'No especificada'))}</div>
                                    </div>
                                    <div style="font-weight: 600; color: var(--color-primary); margin-top: 5px;">Acción:</div>
                                    <div>${esc(a.description)}</div>
                                </td>
                                <td style="vertical-align: top;">
                                    <span class="badge ${a.priority === 'Crítica' ? 'critical' : a.priority === 'Alta' ? 'high' : a.priority === 'Media' ? 'medium' : 'low'}">
                                        ${esc(String(a.priority || '').toUpperCase())}
                                    </span>
                                </td>
                                <td style="vertical-align: top;">${esc(a.startDate || 'N/A')}</td>
                                <td style="vertical-align: top;">${esc(a.endDate || 'N/A')}</td>
                                <td style="vertical-align: top;">${esc(a.owner)}</td>
                                <td class="status" style="vertical-align: top;">${esc(a.status)}</td>
                            </tr>
                        `).join('')}
                        ${corrective.length === 0 ? '<tr><td colspan="7">No hay acciones correctivas registradas</td></tr>' : ''}
                    </tbody>
                </table>
            </div>
            
            <div class="report-footer">
                <span>Generado el: ${esc(date)}</span>
                <span>Propiedad del Sistema de Gestión de la Calidad - ${esc(settings?.name || 'Centro Educativo')}</span>
                <span>Generado por: ${esc(user?.name || 'Usuario')}</span>
            </div>

            <script>window.onload = () => { window.print(); }</script>
        </body>
        </html>`;

        const win = window.open('', '_blank', 'noopener,noreferrer');
        if (!win) return;
        win.document.write(html);
        win.document.close();
    };

    const renderRiskMatrix = () => (
        <div className="matrix-section-wrapper animate-fade mt-large">
            <div className="matrix-outer-card glass">
                <div className="matrix-layout">
                    <div className="matrix-y-axis">Impacto →</div>
                    <div className="matrix-grid">
                        {[5, 4, 3, 2, 1].map(i => (
                            <React.Fragment key={i}>
                                <div className="axis-label">{i}</div>
                                {[1, 2, 3, 4, 5].map(p => {
                                    const level = getRiskLevel(p, i);
                                    const risksInCell = risks.filter(r => Number(r.prob) === p && Number(r.impact) === i);
                                    return (
                                        <div key={`${p}-${i}`} className={`matrix-cell ${level}`}>
                                            {risksInCell.map(r => (
                                                <div key={r.id} className="risk-dot" title={`${r.risk || r.description}: ${r.description}`} onClick={() => openEditRisk(risks.indexOf(r))}>{r.id}</div>
                                            ))}
                                        </div>
                                    );
                                })}
                            </React.Fragment>
                        ))}
                        <div className="empty-corner"></div>
                        {[1, 2, 3, 4, 5].map(p => <div key={p} className="axis-label">{p}</div>)}
                    </div>
                    <div className="matrix-x-axis">Probabilidad →</div>
                </div>

                <div className="matrix-legend-vertical">
                    <div className="legend-header-simple">
                        <Layers size={14} />
                        <span>Niveles de Riesgo</span>
                    </div>
                    <div className="legend-grid-modern">
                        <div className="legend-chip critical">Crítico (15-25)</div>
                        <div className="legend-chip high">Alto (8-14)</div>
                        <div className="legend-chip medium">Medio (4-7)</div>
                        <div className="legend-chip low">Bajo (1-3)</div>
                    </div>
                </div>
            </div>
        </div>
    );
    
    const renderRiskList = () => (
        <div className="list-container animate-fade mt-large">
            <div className="table-wrapper glass">
                <table className="risk-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Riesgo</th>
                            <th>Proceso</th>
                            <th>Descripción</th>
                            <th>Nivel</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {risks.map((risk, idx) => {
                            const level = getRiskLevel(risk.prob, risk.impact);
                            const levelLabels = { critical: 'Crítico', high: 'Alto', medium: 'Medio', low: 'Bajo' };
                            return (
                                <tr key={risk.id}>
                                    <td className="risk-id">
                                        <span>{risk.id}</span>
                                        {risk.source && <div style={{ fontSize: '0.6rem', color: 'var(--color-text-dim)', fontWeight: 600, marginTop: '2px' }}>{risk.source}</div>}
                                    </td>
                                    <td className="risk-title">{risk.risk || risk.description}</td>
                                    <td>{risk.process}</td>
                                    <td className="risk-desc">{risk.description}</td>
                                    <td>
                                        <span className={`level-badge ${level}`}>{levelLabels[level].toUpperCase()}</span>
                                    </td>
                                    <td>
                                        <div className="mitigation-status">
                                            <div className="status-progress">
                                                <div className="progress-bar" style={{
                                                    width: risk.status === 'Mitigado' ? '100%' : risk.status === 'En Proceso' ? '50%' : '10%',
                                                    backgroundColor: risk.status === 'Mitigado' ? 'var(--color-success)' : 'var(--color-primary)'
                                                }}></div>
                                            </div>
                                            <span className="status-label">{risk.status}</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex-actions">
                                            {isAdmin && (
                                                <>
                                                    <button className="icon-btn-sm" title="Editar" onClick={() => openEditRisk(idx)}><Edit3 size={16} /></button>
                                                    <button className="icon-btn-sm" title="Archivar" style={{ opacity: 0.6 }} onClick={() => archiveRisk(idx)}><Archive size={16} /></button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );

    const renderActionCards = (type, title) => {
        const list = actions.filter(a => a.type === type && (a.description.toLowerCase().includes(searchTerm.toLowerCase()) || a.id.toLowerCase().includes(searchTerm.toLowerCase())));
        return (
            <div className="tab-pane active">
                {title && <h3 className="mb-large" style={{ marginTop: '2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={20} className="text-primary" />
                    {title}
                </h3>}
                {list.length > 0 ? (
                    list.map(action => (
                        <div key={action.id} className="action-card glass">
                            <div className="action-main" style={{ flex: 1 }}>
                                <div className="action-header">
                                    <span className="action-id">{action.id}</span>
                                    <span className={`priority-badge ${getPriorityClass(action.priority)}`}>{action.priority}</span>
                                </div>
                                {action.type === 'corrective' && action.ishikawa_id && (
                                    <div className="link-badge ishikawa mb-small">
                                        <Activity size={12} />
                                        <span>Vinculado a: {action.ishikawa_id}</span>
                                    </div>
                                )}
                                {action.type === 'proactive' && action.risk_id && (
                                    <div className="link-badge risk mb-small">
                                        <AlertTriangle size={12} />
                                        <span>Mitigación de: {action.risk_id}</span>
                                    </div>
                                )}
                                {action.type === 'corrective' && (action.ishikawa_id || action.problem) && (
                                    <div className="problem-statement mb-small" style={{ background: 'rgba(239, 68, 68, 0.05)', padding: '0.8rem', borderRadius: '8px', borderLeft: '3px solid var(--color-danger)', marginBottom: '1rem' }}>
                                        <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--color-danger)', textTransform: 'uppercase', marginBottom: '0.2rem' }}>Problemática Analizada:</div>
                                        <p style={{ fontSize: '0.9rem', color: 'var(--color-text)', margin: 0 }}>
                                            {action.ishikawa_id ? ishikawas.find(i => i.id === action.ishikawa_id)?.problem : action.problem}
                                        </p>
                                    </div>
                                )}
                                <h4 className="action-desc" style={{ fontWeight: 600 }}>
                                    {action.type === 'corrective' && <span style={{ color: 'var(--color-primary)', marginRight: '0.5rem' }}>Acción:</span>}
                                    {action.description}
                                </h4>
                                <div className="action-meta">
                                    <div className="meta-item">
                                        <Target size={14} />
                                        <span>Origen: {action.type === 'proactive' && action.risk_id ? (risks.find(r => r.id === action.risk_id)?.source || 'No especificado') : (action.source || (action.ishikawa_id ? ishikawas.find(i => i.id === action.ishikawa_id)?.source : 'No especificado'))}</span>
                                    </div>
                                    <div className="meta-item"><Calendar size={14} /> <span>Inicio: {action.startDate}</span></div>
                                    <div className="meta-item"><Calendar size={14} /> <span>Fin: {action.endDate || 'N/A'}</span></div>
                                    <div className="meta-item"><User size={14} /> <span>Resp: {action.owner}</span></div>
                                </div>
                            </div>
                            <div className="action-status-area">
                                <div className={`status-pill ${action.status.replace(' ', '-').toLowerCase()}`}>
                                    {getStatusIcon(action.status)}
                                    <span>{action.status}</span>
                                </div>
                                <div className="flex-actions mt-small">
                                    {isAdmin && (
                                        <>
                                            <button className="icon-btn-sm" onClick={() => openEditAction(action.id)}><Edit3 size={16} /></button>
                                            <button className="icon-btn-sm" title="Archivar" onClick={() => archiveAction(action.id)}><Archive size={16} /></button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="empty-state glass flex-center">
                        <p>No se encontraron {title.toLowerCase()}</p>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="improvement-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h1 className="module-header-title">Mejora Continua</h1>
                    <p className="module-header-subtitle">Gestión de acciones correctivas y planes de mejora.</p>
                </div>
                <div className="actions" style={{ display: 'flex', gap: '1rem' }}>
                    <button className="btn btn-primary print-hide" onClick={generateReport}>
                        <FileText size={18} />
                        <span>Generar Reporte</span>
                    </button>
                </div>
            </header>


            <div className="tabs-container">
                <button className={`tab-btn ${activeTab === 'improvement' ? 'active' : ''}`} onClick={() => setActiveTab('improvement')}>
                    <TrendingUp size={18} /> Plan de Mejora
                </button>
                <button className={`tab-btn ${activeTab === 'risks' ? 'active' : ''}`} onClick={() => setActiveTab('risks')}>
                    <AlertTriangle size={18} /> Gestión de Riesgos
                </button>
            </div>

            <div className="actions-list animate-fade">
                {activeTab === 'risks' ? (
                    <div className="tab-pane active">
                        <div className="tab-actions mt-large mb-medium">
                            {isAdmin && (
                                <>
                                    <button className="btn btn-outline" onClick={openAddAction}>
                                        <Plus size={18} />
                                        <span>Acción Preventiva</span>
                                    </button>
                                    <button className="btn btn-primary" onClick={openAddRisk}>
                                        <Plus size={18} />
                                        <span>Identificar Riesgo</span>
                                    </button>
                                </>
                            )}
                        </div>
                        <section className="mt-large">
                            <h3 className="mb-medium">Clasificación de Riesgos</h3>
                            {renderRiskMatrix()}
                        </section>
                        <section className="mt-large">
                            <h3 className="mb-medium">Listado de Riesgos</h3>
                            {renderRiskList()}
                        </section>
                        <section className="mt-large">
                            {renderActionCards('proactive', 'Acciones Preventivas')}
                        </section>
                    </div>
                ) : (
                    <div className="tab-pane active">
                        <div className="tab-actions mt-large mb-medium">
                            {isAdmin && (
                                <>
                                    <button className="btn btn-outline" onClick={openAddIshikawa}>
                                        <Activity size={18} />
                                        <span>Nuevo Análisis</span>
                                    </button>
                                    <button className="btn btn-primary" onClick={openAddAction}>
                                        <Plus size={18} />
                                        <span>Nueva Acción Correctiva</span>
                                    </button>
                                </>
                            )}
                        </div>
                        <section className="mt-large">
                            <h3 className="mb-medium">Análisis de Problemáticas</h3>
                            <div className="ishikawa-list">
                                {ishikawas.length > 0 ? (
                                    ishikawas.map(ish => renderIshikawaCard(ish))
                                ) : (
                                    <div className="empty-state glass flex-center">
                                        <p>No se han realizado análisis de causa raíz (Problemáticas) aún.</p>
                                    </div>
                                )}
                            </div>
                        </section>
                        <section className="mt-large">
                            {renderActionCards('corrective', 'Acciones Correctivas')}
                        </section>
                    </div>
                )}
            </div>

            <Modal
                isOpen={actionModal.isOpen}
                onClose={() => setActionModal({ ...actionModal, isOpen: false })}
                title={actionModal.index === -1 ? 'Registrar Acción' : `Editar Acción ${actionModal.data.id}`}
            >
                <div className="form-group">
                    <label>ID / Referencia</label>
                    <input type="text" readOnly value={actionModal.data.id} className="input-read" />
                </div>
                {actionModal.data.type === 'proactive' && (
                    <div className="form-group animate-fade-down">
                        <label>Vincular a Riesgo Identificado</label>
                        <select
                            value={actionModal.data.risk_id || ''}
                            onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, risk_id: e.target.value } })}
                        >
                            <option value="">-- Sin vinculación --</option>
                            {risks.map(r => (
                                <option key={r.id} value={r.id}>{r.id}: {(r.risk || r.description).substring(0, 50)}...</option>
                            ))}
                        </select>
                    </div>
                )}
                {actionModal.data.type === 'corrective' && (
                    <div className="form-group animate-fade-down">
                        <label>Vincular a Análisis Ishikawa</label>
                        <select
                            value={actionModal.data.ishikawa_id || ''}
                            onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, ishikawa_id: e.target.value } })}
                        >
                            <option value="">-- Problema General (sin Ishikawa) --</option>
                            {ishikawas.map(i => (
                                <option key={i.id} value={i.id}>{i.id}: {i.problem.substring(0, 50)}...</option>
                            ))}
                        </select>
                    </div>
                )}
                {/* Problem statement no longer needed for corrective actions as it is inherited from Ishikawa or described in the action itself */}
                {actionModal.data.type === 'corrective' && !actionModal.data.ishikawa_id && actionModal.index !== -1 && actionModal.data.problem && (
                    <div className="form-group animate-fade-down">
                        <label style={{ color: 'var(--color-danger)' }}>Problemática (Solo lectura)</label>
                        <textarea
                            readOnly
                            value={actionModal.data.problem || ''}
                            style={{ borderColor: 'rgba(239, 68, 68, 0.2)', background: 'rgba(0,0,0,0.02)' }}
                        />
                    </div>
                )}
                <div className="form-group">
                    <label>{actionModal.data.type === 'corrective' ? 'Acción Correctiva' : 'Descripción de la Acción'}</label>
                    <textarea
                        placeholder={actionModal.data.type === 'corrective' ? "Describa la acción para corregir la problemática..." : "Describa la oportunidad de mejora o acción preventiva..."}
                        value={actionModal.data.description}
                        onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, description: e.target.value } })}
                    />
                </div>
                <div className="grid-cols" style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '1rem',
                    marginBottom: '1rem'
                }}>
                    <div className="form-group">
                        <label>Fecha Inicio</label>
                        <input type="date" value={actionModal.data.startDate} onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, startDate: e.target.value } })} />
                    </div>
                    <div className="form-group">
                        <label>Fecha Fin Estimada</label>
                        <input type="date" value={actionModal.data.endDate} onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, endDate: e.target.value } })} />
                    </div>
                </div>
                <div className="grid-cols">
                    {actionModal.data.type === 'corrective' && (
                        <div className="form-group">
                            <label>Fuente / Origen</label>
                            <input
                                type="text"
                                placeholder="Ej: Auditoría, Sugerencia..."
                                value={actionModal.data.source}
                                onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, source: e.target.value } })}
                            />
                        </div>
                    )}
                    <div className="form-group">
                        <label>Responsable</label>
                        <input
                            type="text"
                            placeholder="Nombre del responsable..."
                            value={actionModal.data.owner}
                            onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, owner: e.target.value } })}
                        />
                    </div>
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Prioridad</label>
                        <select
                            value={actionModal.data.priority}
                            onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, priority: e.target.value } })}
                        >
                            <option value="Baja">Baja</option>
                            <option value="Media">Media</option>
                            <option value="Alta">Alta</option>
                            <option value="Crítica">Crítica</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Estado</label>
                        <select
                            value={actionModal.data.status}
                            onChange={(e) => setActionModal({ ...actionModal, data: { ...actionModal.data, status: e.target.value } })}
                        >
                            <option value="Pendiente">Pendiente</option>
                            <option value="En Proceso">En Proceso</option>
                            <option value="Finalizada">Finalizada</option>
                        </select>
                    </div>
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setActionModal({ ...actionModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveAction}>Guardar Acción</button>
                </div>
            </Modal>

            {/* Ishikawa Modal */}
            <Modal
                isOpen={ishikawaModal.isOpen}
                onClose={() => setIshikawaModal({ ...ishikawaModal, isOpen: false })}
                title={ishikawaModal.index === -1 ? "Nuevo Análisis Ishikawa" : "Editar Análisis Ishikawa"}
                maxWidth="900px"
            >
                <div className="grid-cols">
                    <div className="form-group">
                        <label>ID Análisis</label>
                        <input type="text" readOnly value={ishikawaModal.data.id} className="input-read" />
                    </div>
                    <div className="form-group">
                        <label>Fecha del Análisis</label>
                        <input type="date" value={ishikawaModal.data.date} onChange={(e) => setIshikawaModal({ ...ishikawaModal, data: { ...ishikawaModal.data, date: e.target.value } })} />
                    </div>
                    <div className="form-group">
                        <label>Fuente de Detección</label>
                        <input
                            type="text"
                            placeholder="Ej: Auditoría, Queja..."
                            value={ishikawaModal.data.source || ''}
                            onChange={(e) => setIshikawaModal({ ...ishikawaModal, data: { ...ishikawaModal.data, source: e.target.value } })}
                        />
                    </div>
                </div>
                <div className="form-group">
                    <label>Efecto / Problema Principal</label>
                    <input
                        type="text"
                        placeholder="El problema que estamos analizando..."
                        value={ishikawaModal.data.problem}
                        onChange={(e) => setIshikawaModal({ ...ishikawaModal, data: { ...ishikawaModal.data, problem: e.target.value } })}
                        style={{ fontSize: '1.2rem', fontWeight: 700 }}
                    />
                </div>

                <div className="ishikawa-form-grid">
                    {[
                        { key: 'manpower', label: 'Mediadores (Docentes / Personal)', icon: <User size={14} /> },
                        { key: 'methods', label: 'Métodos Pedagógicos / Procesos', icon: <FileText size={14} /> },
                        { key: 'machines', label: 'Medios Tecnológicos / Equipos', icon: <Settings size={14} /> },
                        { key: 'materials', label: 'Materiales Didácticos / Insumos', icon: <Box size={14} /> },
                        { key: 'measurements', label: 'Métricas de Evaluación / Datos', icon: <Activity size={14} /> },
                        { key: 'environment', label: 'Medio Escolar / Clima', icon: <Wind size={14} /> }
                    ].map(cat => (
                        <div key={cat.key} className="ishikawa-cat-box">
                            <label>{cat.icon} {cat.label}</label>
                             <textarea
                                placeholder="Causa 1, Causa 2..."
                                value={Array.isArray(ishikawaModal.data.causes[cat.key]) ? ishikawaModal.data.causes[cat.key].join(', ') : ''}
                                onChange={(e) => {
                                    const val = e.target.value.split(',').map(v => v.trimStart());
                                    setIshikawaModal({
                                        ...ishikawaModal,
                                        data: {
                                            ...ishikawaModal.data,
                                            causes: { ...ishikawaModal.data.causes, [cat.key]: val.filter((v, i) => v !== '' || i === val.length - 1) }
                                        }
                                    });
                                }}
                            />
                        </div>
                    ))}
                </div>
                <div className="form-actions mt-large">
                    <button className="btn btn-outline" onClick={() => setIshikawaModal({ ...ishikawaModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveIshikawa}>Guardar Análisis</button>
                </div>
            </Modal>

            <Modal
                isOpen={riskModal.isOpen}
                onClose={() => setRiskModal({ ...riskModal, isOpen: false })}
                title={riskModal.index === -1 ? 'Identificar Nuevo Riesgo' : `Editar Riesgo ${riskModal.data.id}`}
            >
                <div className="form-group">
                    <label>Proceso Asociado</label>
                    <select
                        value={riskModal.data.process_id || ''}
                        onChange={(e) => {
                            const linkedProcess = processOptions.find(process => process.id === e.target.value);
                            setRiskModal({
                                ...riskModal,
                                data: {
                                    ...riskModal.data,
                                    process_id: e.target.value,
                                    process: linkedProcess?.name || ''
                                }
                            });
                        }}
                    >
                        <option value="">Seleccione un proceso existente...</option>
                        {processOptions.map(process => (
                            <option key={process.id} value={process.id}>{process.id} - {process.name}</option>
                        ))}
                    </select>
                </div>
                <div className="form-group">
                    <label>Riesgo</label>
                    <input
                        type="text"
                        placeholder="Ej: Rotación docente"
                        value={riskModal.data.risk || ''}
                        onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, risk: e.target.value } })}
                    />
                </div>
                <div className="form-group">
                    <label>Descripción</label>
                    <textarea
                        placeholder="Describa el evento, causa y consecuencia..."
                        value={riskModal.data.description}
                        onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, description: e.target.value } })}
                    />
                </div>
                <div className="form-group">
                    <label>Fuente de Detección</label>
                    <input
                        type="text"
                        placeholder="Ej: Análisis de Contexto, Quejas, Auditoría..."
                        value={riskModal.data.source || ''}
                        onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, source: e.target.value } })}
                    />
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Probabilidad (1-5)</label>
                        <select
                            value={riskModal.data.prob}
                            onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, prob: e.target.value } })}
                        >
                            <option value="1">1 - Muy Baja</option>
                            <option value="2">2 - Baja</option>
                            <option value="3">3 - Media</option>
                            <option value="4">4 - Alta</option>
                            <option value="5">5 - Muy Alta</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Impacto (1-5)</label>
                        <select
                            value={riskModal.data.impact}
                            onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, impact: e.target.value } })}
                        >
                            <option value="1">1 - Insignificante</option>
                            <option value="2">2 - Menor</option>
                            <option value="3">3 - Moderado</option>
                            <option value="4">4 - Mayor</option>
                            <option value="5">5 - Catastrófico</option>
                        </select>
                    </div>
                </div>
                <div className="form-group">
                    <label>Estado de Mitigación</label>
                    <select
                        value={riskModal.data.status}
                        onChange={(e) => setRiskModal({ ...riskModal, data: { ...riskModal.data, status: e.target.value } })}
                    >
                        <option value="No Iniciado">No Iniciado</option>
                        <option value="En Proceso">En Proceso</option>
                        <option value="Mitigado">Mitigado</option>
                    </select>
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setRiskModal({ ...riskModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveRisk}>Guardar Riesgo</button>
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
        .flex-between { display: flex; justify-content: space-between; align-items: center; }
        .opacity-50 { opacity: 0.5; }

        .stat-card { padding: 1.5rem; border-radius: var(--radius-md); background: var(--color-surface); border: 1px solid var(--color-panel-light); }
        .stat-label { display: block; font-size: 0.75rem; color: var(--color-text-dim); text-transform: uppercase; margin-bottom: 0.5rem; font-weight: 700; }
        .stat-value { font-size: 1.8rem; font-weight: 800; color: var(--color-primary); }

        .filter-bar { 
          display: flex; justify-content: space-between; align-items: center; 
          padding: 1rem 1.5rem; border-radius: var(--radius-md); margin-bottom: 2rem;
        }
        .search-box { display: flex; align-items: center; gap: 0.8rem; color: var(--color-text-dim); }
        .search-box input { background: transparent; border: none; outline: none; color: var(--color-text); width: 250px; font-weight: 600; }
        
        .filter-actions { display: flex; align-items: center; gap: 2rem; }
        
        .tab-link {
          background: transparent;
          border: none;
          color: var(--color-text-dim);
          cursor: pointer;
          font-weight: 600;
          padding: 0.5rem 1rem;
          border-radius: 9px;
          transition: var(--transition);
        }
        .tab-link:hover {
          background: var(--color-panel-light);
        }
        .tab-link.active {
          color: var(--color-text);
          background: white;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }

        

        .actions-list { display: flex; flex-direction: column; gap: 0.75rem; }
        .action-card { 
          padding: 1rem 1.25rem; border-radius: 12px; display: flex; justify-content: space-between; 
          align-items: center; transition: var(--transition); border: 1px solid rgba(0, 0, 0, 0.05);
          background: rgba(255, 255, 255, 0.7);
        }
        .action-card:hover { transform: translateY(-1px); border-color: rgba(0, 0, 0, 0.1); box-shadow: 0 4px 12px rgba(0,0,0,0.03); }

        .action-header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.4rem; }
        .action-id { font-weight: 700; color: var(--color-primary); font-size: 0.75rem; letter-spacing: 0.02em; }
        
        .priority-badge { font-size: 0.65rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 6px; text-transform: uppercase; }
        .p-critical { background: rgba(255, 59, 48, 0.1); color: #FF3B30; }
        .p-high { background: rgba(255, 149, 0, 0.1); color: #FF9500; }
        .p-medium { background: rgba(0, 122, 255, 0.08); color: #007AFF; }
        .p-low { background: rgba(52, 199, 89, 0.1); color: #34C759; }
        
        .action-desc { font-size: 0.95rem; margin-bottom: 0.75rem; color: var(--color-text); font-weight: 500; }
        
        .action-meta { display: flex; gap: 1.5rem; }
        .meta-item { display: flex; align-items: center; gap: 0.4rem; font-size: 0.75rem; color: var(--color-text-dim); font-weight: 500; }

        .action-status-area { display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; }
        .status-pill { 
          display: flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.8rem; border-radius: 20px; 
          font-size: 0.75rem; font-weight: 700; background: rgba(0,0,0,0.05);
        }
        .status-pill.finalizada { background: rgba(52, 199, 89, 0.1); color: var(--color-success); }
        .status-pill.en-proceso { background: rgba(255, 149, 0, 0.1); color: var(--color-warning); }
        
        .flex-actions { display: flex; gap: 0.2rem; }
        .mt-small { margin-top: 0.25rem; }

        .tab-actions { display: flex; gap: 0.75rem; }
        .input-read { background: var(--color-panel-light) !important; color: var(--color-text-dim) !important; cursor: not-allowed; }
        .empty-state { padding: 4rem; color: var(--color-text-dim); font-style: italic; }

        /* Risks Styles */
        .matrix-outer-card { padding: 2rem; border-radius: var(--radius-md); display: flex; flex-direction: row; align-items: flex-start; gap: 2rem; border: 1px solid var(--color-panel-light); }
        .matrix-layout { position: relative; padding-left: 80px; padding-bottom: 20px; }
        
        .matrix-y-axis { 
          position: absolute; left: -75px; top: 40%; transform: rotate(-90deg) translateY(-50%); 
          font-weight: 800; color: #007AFF; font-size: 0.9rem; text-transform: uppercase;
          letter-spacing: 2px;
          width: 250px;
          text-align: center;
        }
        
        .matrix-x-axis { 
          text-align: center; margin-top: 1rem; font-weight: 700; color: var(--color-text-dim); 
          font-size: 0.9rem; text-transform: uppercase; letter-spacing: 2px;
        }

        .matrix-grid {
          display: grid;
          grid-template-columns: 30px repeat(5, 70px);
          grid-template-rows: repeat(5, 70px) 30px;
          gap: 4px;
        }

        .axis-label {
          display: flex; align-items: center; justify-content: center;
          font-weight: 700; color: var(--color-text-dim); font-size: 0.9rem;
        }

        .matrix-cell {
          border-radius: 4px; border: 1px solid var(--color-panel-light);
          display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; align-items: center; justify-content: center;
          transition: var(--transition);
          border: 1px solid rgba(0,0,0,0.05);
        }

        .matrix-cell.critical { background: #FF3B30; border-color: #D72A21; }
        .matrix-cell.high { background: #FF9500; border-color: #E68600; }
        .matrix-cell.medium { background: #FFCC00; border-color: #D9B800; }
        .matrix-cell.low { background: #34C759; border-color: #2BAF4B; }
        
        .matrix-cell:hover { transform: scale(1.05); z-index: 10; cursor: crosshair; }

        .risk-dot {
          width: 26px; height: 26px; border-radius: 50%; background: #1e293b; color: white;
          font-size: 0.65rem; font-weight: 800; display: flex; align-items: center; justify-content: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.3); cursor: pointer; border: 2px solid white;
          transition: transform 0.2s;
        }
        .risk-dot:hover { transform: scale(1.2); background: #007AFF; }

        .matrix-legend-vertical { 
            display: flex; flex-direction: column; gap: 1rem;
            border-left: 1px solid var(--color-panel-light); padding-left: 1.5rem;
        }
        .legend-header-simple { display: flex; align-items: center; gap: 0.5rem; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: var(--color-text-dim); margin-bottom: 0.5rem; }
        .legend-grid-modern { display: flex; flex-direction: column; gap: 0.5rem; }
        .legend-chip {
            padding: 0.5rem 1rem; border-radius: 8px; font-size: 0.8rem; font-weight: 700;
            border: 1px solid transparent; display: flex; align-items: center; gap: 0.5rem;
            min-width: 140px;
        }
        .legend-chip.critical { background: rgba(255, 59, 48, 0.1); color: #FF3B30; border-color: rgba(255, 59, 48, 0.2); }
        .legend-chip.high { background: rgba(255, 149, 0, 0.1); color: #FF9500; border-color: rgba(255, 149, 0, 0.2); }
        .legend-chip.medium { background: rgba(255, 204, 0, 0.1); color: #D9B800; border-color: rgba(255, 204, 0, 0.2); }
        .legend-chip.low { background: rgba(52, 199, 89, 0.1); color: #34C759; border-color: rgba(52, 199, 89, 0.2); }

        .table-wrapper { border-radius: var(--radius-md); overflow: hidden; border: 1px solid rgba(0, 0, 0, 0.05); }
        .risk-table { width: 100%; border-collapse: collapse; text-align: left; }
        .risk-table th { padding: 1rem 1.2rem; background: var(--color-panel); color: var(--color-text-dim); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 1px; }
        .risk-table td { padding: 1.2rem; border-bottom: 1px solid var(--color-panel-light); font-size: 0.85rem; vertical-align: middle; }
        
        .risk-id { font-weight: 800; color: var(--color-primary); }
        .risk-title { font-weight: 800; color: var(--color-text); max-width: 200px; }
        .risk-desc { max-width: 300px; color: var(--color-text-dim); }
        
        .level-badge { padding: 0.2rem 0.6rem; border-radius: 4px; font-size: 0.65rem; font-weight: 800; border: 1px solid transparent; }
        /* Color definitions for level-badge are already good */
        .level-badge.critical { background: #FF3B30; color: white; }
        .level-badge.high { background: #FF9500; color: white; }
        .level-badge.medium { background: #FFCC00; color: #000; }
        .level-badge.low { background: #34C759; color: white; }

        .mitigation-status { display: flex; flex-direction: column; gap: 0.4rem; width: 120px; }
        .status-progress { height: 6px; background: rgba(0, 0, 0, 0.05); border-radius: 3px; overflow: hidden; }
        .progress-bar { height: 100%; transition: width 0.3s ease; }
        .status-label { font-size: 0.7rem; color: var(--color-text-dim); font-weight: 600; }
        
        .tabs {
            display: flex;
            gap: 0.25rem;
            padding: 0.25rem;
            width: fit-content;
            border-radius: 12px;
            background: #e5e7eb;
            margin-bottom: 1rem;
        }
        
        .link-badge { display: flex; align-items: center; gap: 0.5rem; padding: 0.3rem 0.6rem; border-radius: 4px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; width: fit-content; margin-bottom: 0.5rem; }
        .link-badge.ishikawa { background: rgba(0, 122, 255, 0.1); color: #007AFF; border: 1px solid #007AFF; }
        .link-badge.risk { background: rgba(245, 158, 11, 0.1); color: var(--color-warning); border: 1px solid var(--color-warning); }

        /* Ishikawa Styles */
        .ishikawa-list { display: flex; flex-direction: column; gap: 0.75rem; }
        .ishikawa-card {
            position: relative;
            border: 1px solid var(--color-panel-light);
            border-radius: var(--radius-md);
            background: var(--color-surface); /* Ensure glass effect is consistent */
            overflow: hidden;
        }
        .ishikawa-card-summary {
            width: 100%;
            min-height: 66px;
            border: none;
            background: transparent;
            display: grid;
            grid-template-columns: 120px minmax(0, 1fr) auto 28px;
            align-items: center;
            gap: 1rem;
            padding: 0.85rem 6.5rem 0.85rem 1rem;
            text-align: left;
            cursor: pointer;
            color: inherit;
        }
        .ishikawa-card-summary:hover { background: var(--color-panel-light); }
        .ishikawa-card-code {
            font-size: 0.82rem;
            font-weight: 900;
            color: var(--color-primary);
            letter-spacing: 0;
        }
        .ishikawa-card-problem {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 0.92rem;
            font-weight: 400;
            color: var(--color-text);
        }
        .ishikawa-card-meta {
            font-size: 0.72rem;
            font-weight: 700;
            color: var(--color-text-dim);
            white-space: nowrap;
        }
        .ishikawa-card-chevron {
            color: var(--color-text-dim);
            transition: transform 0.2s ease;
        }
        .ishikawa-card.expanded .ishikawa-card-chevron { transform: rotate(180deg); }
        .ishikawa-card-actions {
            position: absolute;
            top: 0.85rem;
            right: 3.2rem;
            display: flex;
            gap: 0.35rem;
        }
        .ishikawa-card-actions + .ishikawa-card-detail { border-top: 1px solid var(--color-panel-light); }
        .ishikawa-card-detail {
            padding: 0 1rem 1rem;
            border-top: 1px solid var(--color-panel-light);
        }
        .ishikawa-card-source {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            padding: 0.8rem 0 0;
            font-size: 0.72rem;
            font-weight: 800;
            color: var(--color-primary);
            text-transform: uppercase;
        }
        .ishikawa-card-detail .ishikawa-wrap {
            margin: 0.8rem 0 0;
            box-shadow: none;
        }
        @media (max-width: 900px) {
            .ishikawa-card-summary {
                grid-template-columns: 1fr 28px;
                gap: 0.35rem 0.75rem;
                padding-right: 4.8rem;
            }
            .ishikawa-card-code,
            .ishikawa-card-problem,
            .ishikawa-card-meta { grid-column: 1; }
            .ishikawa-card-chevron { grid-column: 2; grid-row: 1 / span 3; justify-self: end; }
            .ishikawa-card-problem { white-space: normal; }
            .ishikawa-card-actions { right: 2.8rem; }
        }
        .ishikawa-wrap { padding: 1.5rem; border: 1px solid var(--color-panel-light); border-radius: var(--radius-md); margin-bottom: 2rem; position: relative; overflow: hidden; }
        .ishikawa-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; border-bottom: 1px dashed var(--color-panel-light); padding-bottom: 1rem; }
        .ishikawa-id { font-weight: 800; color: var(--color-primary); font-size: 0.9rem; }
        .ishikawa-date { font-size: 0.8rem; color: var(--color-text-dim); margin-left: 1rem; }

        .ishikawa-container { 
            position: relative; height: 400px; display: flex; flex-direction: column; 
            justify-content: center; padding: 0 40px; margin: 2rem 0;
        }
        
        .fish-bone-main { position: absolute; left: 0; right: 80px; height: 4px; background: var(--color-primary); top: 50%; transform: translateY(-50%); border-radius: 2px; }
        .fish-bone-main::after { content: ""; position: absolute; right: -2px; top: -8px; border-left: 20px solid var(--color-primary); border-top: 10px solid transparent; border-bottom: 10px solid transparent; }

        .ishikawa-top, .ishikawa-bottom { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2rem; height: 180px; z-index: 1; }
        
        .ishikawa-branch { display: flex; flex-direction: column; position: relative; min-width: 150px; }
        .branch-line { width: 2px; flex: 1; background: var(--color-primary); opacity: 0.3; align-self: center; transform: skewX(-30deg); }
        .ishikawa-branch.bottom .branch-line { transform: skewX(30deg); }

        .branch-label { 
            display: flex; align-items: center; gap: 0.5rem; font-weight: 800; font-size: 0.75rem; 
            color: var(--color-primary); text-transform: uppercase; padding: 0.4rem 0.8rem; 
            background: var(--color-panel-light); border-radius: 4px; border: 1px solid var(--color-primary);
            width: fit-content; align-self: center;
        }

        .cause-list { display: flex; flex-direction: column; gap: 0.4rem; padding: 0.5rem; font-size: 0.8rem; color: var(--color-text); }
        .cause-item { padding: 0.2rem 0.5rem; border-left: 2px solid var(--color-primary); background: rgba(0,0,0,0.02); border-radius: 0 4px 4px 0; }
        .cause-placeholder { font-style: italic; color: var(--color-text-dim); font-size: 0.7rem; }

        .ishikawa-head { 
            position: absolute; right: -10px; top: 50%; transform: translateY(-50%);
            width: 180px; padding: 1.2rem; background: var(--color-surface); 
            border: 3px solid var(--color-primary); border-radius: 12px; z-index: 10;
            box-shadow: var(--shadow-lg); text-align: center;
        }
        .head-content { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
        .problem-text { font-weight: 800; font-size: 0.9rem; color: var(--color-text); }

        .ishikawa-form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.5rem; margin-top: 1.5rem; }
        .ishikawa-cat-box { background: rgba(0,0,0,0.02); padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--color-panel-light); }
        .ishikawa-cat-box label { display: flex; align-items: center; gap: 0.5rem; font-weight: 700; font-size: 0.8rem; color: var(--color-primary); margin-bottom: 0.5rem; }
        .ishikawa-cat-box textarea { height: 80px; background: white; }
      `}</style>
        </div>
    );
};

export default Improvement;