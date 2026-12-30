import React, { useState, useEffect } from 'react';
import {
    GitBranch,
    ArrowRight,
    ChevronRight,
    FileText,
    Settings,
    BookOpen,
    Shield,
    History,
    HelpCircle,
    ExternalLink,
    Plus,
    Edit3,
    Archive,
    Users,
    User,
    Activity,
    Target,
    TrendingUp,
    TrendingDown,
    Minus,
    BarChart2,
    Percent,
    Hash
} from 'lucide-react';

// --- Sparkline Mini Chart ---
const SparkLine = ({ history = [], direction = 'up' }) => {
    if (!history || history.length < 2) {
        return <span style={{ fontSize: '0.65rem', color: 'var(--color-text-dim)', fontStyle: 'italic' }}>Sin historial</span>;
    }
    const values = history.map(h => parseFloat(h.value)).filter(v => !isNaN(v));
    if (values.length < 2) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const W = 80, H = 32, pad = 2;
    const pts = values.map((v, i) => {
        const x = pad + (i / (values.length - 1)) * (W - pad * 2);
        const y = H - pad - ((v - min) / range) * (H - pad * 2);
        return `${x},${y}`;
    }).join(' ');
    const last = values[values.length - 1];
    const prev = values[values.length - 2];
    const rising = last > prev;
    const goodColor = direction === 'up'
        ? (rising ? '#22c55e' : '#f87171')
        : (rising ? '#f87171' : '#22c55e');
    return (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
            <polyline fill="none" stroke={goodColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
            {values.map((v, i) => {
                const x = pad + (i / (values.length - 1)) * (W - pad * 2);
                const y = H - pad - ((v - min) / range) * (H - pad * 2);
                return i === values.length - 1
                    ? <circle key={i} cx={x} cy={y} r="2.5" fill={goodColor} />
                    : <circle key={i} cx={x} cy={y} r="1.5" fill={goodColor} opacity="0.5" />;
            })}
        </svg>
    );
};
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { escapeHtml, getSafeImageSrc, getSafeCssColor } from '../utils/sanitize';
import { useSocket } from '../context/SocketContext';

const Processes = () => {
    const { user, isAdmin, logAction } = useAuth();
    const socket = useSocket();
    const [selectedProcess, setSelectedProcess] = useState(null);
    const [categories, setCategories] = useState([]);
    const [users, setUsers] = useState([]);
    const [settings, setSettings] = useState(null);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = React.useRef(null);
    const [charArchiveMode, setCharArchiveMode] = useState(false);
    const [charArchiveData, setCharArchiveData] = useState(null);
    const [charAddModal, setCharAddModal] = useState({ isOpen: false, type: '', value: '' });


    // Modal State
    const [procModal, setProcModal] = useState({
        isOpen: false,
        categoryId: '',
        index: -1,
        data: { id: '', name: '', description: '', scope: '', responsible: '', indicators: [] }
    });

    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });

    useEffect(() => {
        fetchProcessesData();
        fetchUsers();
        fetchSettings();

        if (socket) {
            const handleUpdate = (data) => {
                if (data.module === 'Procesos' || data.module === 'Settings' || data.module === 'All') {
                    console.log('[WS] Datos de Procesos/Settings actualizados');
                    fetchProcessesData();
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
                setSettings(data);
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const fetchProcessesData = async () => {
        try {
            const [catRes, procRes] = await Promise.all([
                fetch('/api/process-categories'),
                fetch('/api/processes')
            ]);

            if (catRes.ok && procRes.ok) {
                const cats = await catRes.json();
                const procs = await procRes.json();

                // Group processes by category
                const categoriesWithProcesses = cats.map(cat => ({
                    ...cat,
                    processes: procs.filter(p => p.category_id === cat.id)
                }));

                setCategories(categoriesWithProcesses);

                // Update selected process if it exists
                if (selectedProcess) {
                    const updated = procs.find(p => p.id === selectedProcess.id);
                    if (updated) setSelectedProcess(updated);
                }
            }
        } catch (error) {
            console.error('Error fetching processes:', error);
        }
    };

    const fetchUsers = async () => {
        try {
            const res = await fetch('/api/users');
            if (res.ok) {
                const data = await res.json();
                setUsers(data);
            }
        } catch (error) {
            console.error('Error fetching users:', error);
        }
    };

    const fetchNextProcessId = async (catId) => {
        const fallbackPrefix = catId === 'strat' ? 'E' : catId === 'key' ? 'K' : catId === 'support' ? 'S' : 'P';
        const currentCategory = categories.find(c => c.id === catId);
        const nextNumber = currentCategory?.processes?.length
            ? Math.max(...currentCategory.processes.map(proc => parseInt(String(proc.id).replace(/^\D+/, ''), 10) || 0)) + 1
            : 1;
        const fallbackId = `${fallbackPrefix}${nextNumber}`;

        try {
            const res = await fetch(`/api/processes/next-id?category_id=${encodeURIComponent(catId)}`);
            if (!res.ok) return fallbackId;
            const data = await res.json();
            return data.id || fallbackId;
        } catch (error) {
            console.error('Error fetching next process ID:', error);
            return fallbackId;
        }
    };

    // Process CRUD
    const openAddProc = async (catId) => {
        const nextId = await fetchNextProcessId(catId);
        setProcModal({
            isOpen: true,
            categoryId: catId,
            index: -1,
            data: { id: nextId, name: '', description: '', scope: '', responsible: '', indicators: [] }
        });
    };

    const openEditProc = (catId, index) => {
        const cat = categories.find(c => c.id === catId);
        const proc = cat.processes[index];
        setProcModal({
            isOpen: true,
            categoryId: catId,
            index,
            data: {
                ...proc,
                description: proc.description || '',
                scope: proc.scope || '',
                indicators: proc.indicators || []
            }
        });
    };

    const saveProcess = async () => {
        const { categoryId, index, data } = procModal;
        if (!data.name || !data.id) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        const processData = { ...data, category_id: categoryId };

        try {
            if (index === -1) {
                if (!processData.entries) processData.entries = [];
                if (!processData.controls) processData.controls = [];
                if (!processData.outputs) processData.outputs = [];
                if (!processData.indicators) processData.indicators = [];

                const res = await fetch('/api/processes', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(processData)
                });

                if (!res.ok) {
                    const error = await res.json();
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error',
                        message: error.error || 'Error al crear proceso',
                        type: 'alert'
                    });
                    return;
                }
            } else {
                const oldProc = categories.find(c => c.id === categoryId).processes[index];
                let changedList = [];
                if (oldProc.name !== data.name) changedList.push('Nombre');
                if ((oldProc.description || '') !== (data.description || '')) changedList.push('Descripcion');
                if ((oldProc.scope || '') !== (data.scope || '')) changedList.push('Alcance');
                if (oldProc.responsible !== data.responsible) changedList.push('Responsable');
                if (JSON.stringify(oldProc.indicators) !== JSON.stringify(data.indicators)) changedList.push('Indicadores');
                
                const res = await fetch(`/api/processes/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(processData)
                });
                
                if (res.ok) {
                    const updatedProcess = await res.json();
                    const newVersion = updatedProcess.version || '1.0';
                    const versionChangeInfo = (oldProc.version || '1.0') !== newVersion ? ` -> v${newVersion}` : '';
                    
                    const changeDetails = changedList.length > 0 ? ` Cambios en: ${changedList.join(', ')}` : ' (Sin cambios reales)';
                    logAction('Procesos', actionType, `Proceso: ${data.id} [v${oldProc.version || '1.0'}${versionChangeInfo}] - ${data.name}.${changeDetails}`);
                }
                
                await fetchProcessesData();
                setProcModal({ ...procModal, isOpen: false });
                return; // exit to avoid duplicate logAction below
            }

            logAction('Procesos', actionType, `Proceso: ${data.id} - ${data.name}`);
            await fetchProcessesData();
            setProcModal({ ...procModal, isOpen: false });
        } catch (error) {
            console.error('Error saving process:', error);
        }
    };

    const archiveProcess = (catId, index) => {
        const cat = categories.find(c => c.id === catId);
        const archivedItem = cat.processes[index];

        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar el proceso "${archivedItem.name}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/processes/${archivedItem.id}/archive`, { method: 'POST' });
                    logAction('Procesos', 'Archivado', `Proceso archivado: ${archivedItem.id}`);
                    if (selectedProcess && selectedProcess.id === archivedItem.id) setSelectedProcess(null);
                    await fetchProcessesData();
                } catch (error) {
                    console.error('Error archiving process:', error);
                }
            }
        });
    };

    // Characterization CRUD (Add/Remove items)
    const openAddCharItem = (type) => {
        setCharAddModal({ isOpen: true, type, value: '' });
    };

    const confirmAddCharItem = async () => {
        if (!selectedProcess || !charAddModal.value.trim()) return;
        const { type, value } = charAddModal;
        const field = type === 'Entrada' ? 'entries' : type === 'Control' ? 'controls' : 'outputs';
        const updatedProcess = { ...selectedProcess };
        updatedProcess[field] = [...(updatedProcess[field] || []), value.trim()];

        try {
            const res = await fetch(`/api/processes/${selectedProcess.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedProcess)
            });

            if (res.ok) {
                const responseData = await res.json();
                const newVer = responseData.version || '1.0';
                const oldVer = selectedProcess.version || '1.0';
                const verInfo = newVer !== oldVer ? ` [v${oldVer} -> v${newVer}]` : ` [v${oldVer}]`;
                logAction('Procesos (Caracterización)', 'Creación', `${type} en ${selectedProcess.id}${verInfo}: ${value.trim()}`);
                await fetchProcessesData();
            } else {
                console.error(`Status error adding ${type}`, await res.text());
                alert("Hubo un error del servidor. Reinicie la terminal e intente de nuevo.");
            }
        } catch (error) {
            console.error(`Error adding ${type}:`, error);
        } finally {
            setCharAddModal({ isOpen: false, type: '', value: '' });
        }
    };

    const handleArchiveCharClick = (type, index, value) => {
        setCharArchiveMode(true);
        setCharArchiveData({ type, index, value });
    };

    const confirmRemoveCharItem = async () => {
        if (!charArchiveData) return;
        const { type, index, value: deletedValue } = charArchiveData;
        const field = type === 'entries' ? 'entries' : type === 'controls' ? 'controls' : 'outputs';

        const updatedProcess = { ...selectedProcess };
        updatedProcess[field] = updatedProcess[field].filter((_, i) => i !== index);

        try {
            const res = await fetch(`/api/processes/${selectedProcess.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedProcess)
            });

            if (res.ok) {
                const responseData = await res.json();
                const newVer = responseData.version || '1.0';
                const oldVer = selectedProcess.version || '1.0';
                const verInfo = newVer !== oldVer ? ` [v${oldVer} -> v${newVer}]` : ` [v${oldVer}]`;
                logAction('Procesos (Caracterización)', 'Eliminación', `${type} en ${selectedProcess.id}${verInfo}: ${deletedValue}`);
                await fetchProcessesData();
            } else {
                console.error(`Status error removing from ${type}`, await res.text());
                alert("Hubo un error del servidor. Reinicie la terminal del servidor e intente de nuevo.");
            }
        } catch (error) {
            console.error(`Error removing from ${type}:`, error);
        } finally {
            setCharArchiveMode(false);
            setCharArchiveData(null);
        }
    };

    // --- Indicator sub-modal state ---
    const emptyIndForm = { name: '', type: 'numeric', unit: '', direction: 'up', target: '', current: '' };
    const [indModal, setIndModal] = useState({ isOpen: false, editId: null, form: emptyIndForm });
    const [editingIndicator, setEditingIndicator] = useState(null);

    const openAddIndicator = () => setIndModal({ isOpen: true, editId: null, form: emptyIndForm });

    const openEditIndicatorInModal = (ind) => setIndModal({
        isOpen: true,
        editId: ind.id,
        form: { name: ind.name, type: ind.type || 'numeric', unit: ind.unit || '', direction: ind.direction || 'up', target: ind.target || '', current: ind.current || '' }
    });

    const closeIndModal = () => setIndModal({ isOpen: false, editId: null, form: emptyIndForm });

    const saveIndicator = () => {
        const { editId, form } = indModal;
        if (!form.name) return;

        if (editId) {
            const updatedIndicators = procModal.data.indicators.map(ind =>
                ind.id === editId ? { ...ind, ...form } : ind
            );
            setProcModal(prev => ({ ...prev, data: { ...prev.data, indicators: updatedIndicators } }));
        } else {
            const newInd = {
                id: Date.now(),
                ...form,
                history: form.current ? [{ value: form.current, date: new Date().toLocaleString('es-DO') }] : [],
                updated_at: null,
                updated_by: null
            };
            setProcModal(prev => ({ ...prev, data: { ...prev.data, indicators: [...(prev.data.indicators || []), newInd] } }));
        }
        closeIndModal();
    };

    const removeIndicator = (id) => {
        setProcModal(prev => ({ ...prev, data: { ...prev.data, indicators: prev.data.indicators.filter(ind => ind.id !== id) } }));
    };

    const updateIndicatorValue = async (indicatorId, newValue) => {
        if (!selectedProcess) return;
        const indicator = selectedProcess.indicators.find(ind => ind.id === indicatorId);
        if (!indicator) return;

        const now = new Date().toLocaleString('es-DO', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const history = [...(indicator.history || []), { value: newValue, date: now }];

        const updatedIndicators = selectedProcess.indicators.map(ind =>
            ind.id === indicatorId
                ? { ...ind, current: newValue, history, updated_at: now, updated_by: user?.name || 'Usuario' }
                : ind
        );
        const updatedProcess = { ...selectedProcess, indicators: updatedIndicators };

        try {
            const res = await fetch(`/api/processes/${selectedProcess.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedProcess)
            });
            if (res.ok) {
                const responseData = await res.json();
                const newVer = responseData.version || '1.0';
                const oldVer = selectedProcess.version || '1.0';
                const verInfo = newVer !== oldVer ? ` [v${oldVer} -> v${newVer}]` : ` [v${oldVer}]`;
                logAction('Procesos (Indicadores)', 'Actualización', `Valor ${indicator.name} -> ${newValue} en ${selectedProcess.id}${verInfo}`);
                await fetchProcessesData();
                setEditingIndicator(null);
            } else {
                console.error('Error status logic in updateIndicator', await res.text());
            }
        } catch (error) {
            console.error('Error updating indicator value:', error);
        }
    };

    // Helpers for indicator display
    const getIndStatus = (ind) => {
        const current = parseFloat(ind.current);
        const target = parseFloat(ind.target);
        if (isNaN(current) || isNaN(target)) return 'neutral';
        const ratio = ind.direction === 'down' ? (target / current) : (current / target);
        if (ratio >= 1) return 'good';
        if (ratio >= 0.8) return 'warn';
        return 'bad';
    };

    const getTrendIcon = (ind) => {
        const h = ind.history || [];
        if (h.length < 2) return <Minus size={14} />;
        const last = parseFloat(h[h.length - 1]?.value);
        const prev = parseFloat(h[h.length - 2]?.value);
        if (isNaN(last) || isNaN(prev)) return <Minus size={14} />;
        const rising = last > prev;
        if (ind.direction === 'up') return rising ? <TrendingUp size={14} /> : <TrendingDown size={14} />;
        return rising ? <TrendingDown size={14} /> : <TrendingUp size={14} />;
    };

    const formatValue = (ind, val) => {
        if (val === null || val === undefined || val === '') return '—';
        if (ind.type === 'percentage') return `${val}%`;
        if (ind.unit) return `${val} ${ind.unit}`;
        return val;
    };

    const handleMapUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!settings) {
            setConfirmDialog({
                isOpen: true,
                title: 'Aviso',
                message: 'Aun no se han cargado las configuraciones. Intente de nuevo en un momento.',
                type: 'alert'
            });
            return;
        }

        if (file.type !== 'image/png') {
            setConfirmDialog({
                isOpen: true,
                title: 'Formato Incorrecto',
                message: 'Por favor, suba un archivo PNG.',
                type: 'alert'
            });
            return;
        }

        const reader = new FileReader();
        reader.onloadstart = () => setUploading(true);
        reader.onloadend = async () => {
            const base64String = reader.result;
            try {
                const res = await fetch('/api/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...settings, process_map_image: base64String })
                });

                if (res.ok) {
                    await fetchSettings();
                    logAction('Procesos', 'Actualización de Mapa', 'Mapa general de procesos actualizado mediante carga de imagen PNG');
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Éxito',
                        message: 'Mapa general actualizado correctamente.',
                        type: 'alert'
                    });
                } else {
                    const error = await res.json();
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error de Carga',
                        message: `Error al subir mapa: ${error.error || 'Error desconocido'}`,
                        type: 'alert'
                    });
                }
            } catch (error) {
                console.error('Error uploading map:', error);
                setConfirmDialog({
                    isOpen: true,
                    title: 'Error de Red',
                    message: 'Error de conexión al subir el mapa.',
                    type: 'alert'
                });
            } finally {
                setUploading(false);
            }
        };
        reader.onerror = () => {
            setConfirmDialog({
                isOpen: true,
                title: 'Error de Lectura',
                message: 'Error al leer el archivo.',
                type: 'alert'
            });
            setUploading(false);
        };
        reader.readAsDataURL(file);
    };

    const generateReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const primaryColor = getSafeCssColor(getComputedStyle(document.documentElement).getPropertyValue('--color-primary'), '#2563eb');
        const esc = escapeHtml;

        const dirArrow = (dir) => dir === 'up' ? '▲' : dir === 'down' ? '▼' : '●';
        const dirColor = (dir, current, target) => {
            if (!current || !target) return '#64748b';
            const c = parseFloat(current), t = parseFloat(target);
            if (isNaN(c) || isNaN(t)) return '#64748b';
            if (dir === 'up')   return c >= t ? '#16a34a' : c >= t * 0.8 ? '#d97706' : '#dc2626';
            if (dir === 'down') return c <= t ? '#16a34a' : c <= t * 1.2 ? '#d97706' : '#dc2626';
            return '#64748b';
        };

        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Mapa de Procesos</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
                :root { --color-primary: ${primaryColor}; }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Inter', sans-serif; color: #1e293b; background: white; font-size: 11px; padding: 24px 32px; line-height: 1.45; }

                /* ── Header ── */
                .report-header { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 22px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: center; position: relative; overflow: hidden; }
                .report-header::before { content: ''; position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: var(--color-primary); }
                .school-info h1 { font-size: 1.2rem; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0; letter-spacing: -0.02em; }
                .school-info p  { font-size: 0.72rem; color: #475569; font-weight: 600; margin: 2px 0; }
                .report-meta { text-align: right; background: white; padding: 8px 14px; border-radius: 8px; border: 1px solid #f1f5f9; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                .report-meta h2 { font-size: 0.9rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin: 0; }
                .report-meta p  { font-size: 0.62rem; color: #64748b; font-weight: 700; margin: 1px 0; }

                /* ── Category ── */
                .cat-header { background: linear-gradient(135deg, #f1f5f9, #e8f0fe); padding: 10px 16px; border-radius: 8px; font-weight: 800; font-size: 1rem; color: #0f172a; margin: 20px 0 12px; border-left: 5px solid var(--color-primary); display: flex; justify-content: space-between; align-items: center; }
                .cat-count { font-size: 0.7rem; font-weight: 700; color: #64748b; background: white; padding: 3px 10px; border-radius: 20px; border: 1px solid #e2e8f0; }

                /* ── Summary Table ── */
                .summary-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; table-layout: fixed; }
                .summary-table th { background: #f8fafc; color: #475569; padding: 9px 10px; text-align: left; font-size: 0.72rem; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                .summary-table td { padding: 8px 9px; border-bottom: 1px solid #e2e8f0; font-size: 0.78rem; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
                .status-ok   { color: #16a34a; font-weight: 800; }
                .status-warn { color: #d97706; font-weight: 800; }
                .status-bad  { color: #dc2626; font-weight: 800; }

                /* ── Process Ficha ── */
                .ficha { border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 18px; overflow: hidden; page-break-inside: avoid; }
                .ficha-head { background: #f8fafc; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; }
                .ficha-title { font-weight: 800; font-size: 1rem; color: #0f172a; }
                .ficha-id    { font-size: 0.7rem; color: #64748b; font-weight: 700; }
                .ficha-meta  { display: flex; gap: 6px; align-items: center; }
                .badge { display: inline-block; padding: 3px 9px; border-radius: 20px; font-size: 0.68rem; font-weight: 700; }
                .badge-version { background: #e0f2fe; color: #0369a1; }

                .ficha-body { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); }
                .ficha-left  { padding: 12px 16px; border-right: 1px solid #f1f5f9; }
                .ficha-right { padding: 12px 16px; }

                .block-label { font-size: 0.65rem; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 5px; margin-top: 10px; }
                .block-label:first-child { margin-top: 0; }
                .block-value { font-size: 0.8rem; color: #334155; overflow-wrap: anywhere; word-break: break-word; }
                .block-stack { display: grid; gap: 10px; margin-top: 12px; }

                .char-grid { display: grid; grid-template-columns: 1fr; gap: 8px; margin-top: 8px; }
                .char-col   { background: #f8fafc; border-radius: 6px; padding: 8px 10px; }
                .char-col-title { font-size: 0.65rem; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 5px; }
                .char-tag { background: white; border: 1px solid #e2e8f0; border-radius: 4px; padding: 3px 7px; font-size: 0.75rem; margin-bottom: 4px; display: block; overflow-wrap: anywhere; }

                /* ── Indicators ── */
                .ind-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 0.8rem; }
                .ind-table th { padding: 6px 8px; text-align: left; font-size: 0.65rem; font-weight: 800; color: #94a3b8; text-transform: uppercase; border-bottom: 1px solid #e9ecef; }
                .ind-table td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: top; overflow-wrap: anywhere; }
                .ind-value { font-size: 1rem; font-weight: 800; }
                .ind-target { font-size: 0.72rem; color: #94a3b8; }
                .arrow { font-size: 1rem; font-weight: 800; }

                .empty-state { text-align: center; color: #94a3b8; font-style: italic; padding: 8px; }
                .page-break { page-break-after: always; }

                /* ── Process Map ── */
                .map-wrapper { margin-bottom: 28px; }
                .map-section-title {
                    display: flex; justify-content: space-between; align-items: center;
                    font-size: 1.1rem; font-weight: 800; color: #0f172a;
                    margin-bottom: 14px; padding-bottom: 8px;
                    border-bottom: 2px solid #e2e8f0;
                }
                .map-tag { font-size: 0.65rem; font-weight: 700; color: #64748b; background: #f1f5f9; padding: 4px 10px; border-radius: 20px; }
                .map-outer { display: flex; align-items: stretch; gap: 0; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
                .map-client {
                    width: 68px; min-width: 68px; background: linear-gradient(180deg, #334155, #1e293b);
                    display: flex; align-items: center; justify-content: center;
                    color: white; font-size: 0.62rem; font-weight: 800; text-align: center;
                    text-transform: uppercase; letter-spacing: 0.06em;
                }
                .client-rotate { writing-mode: vertical-rl; text-orientation: mixed; transform: rotate(180deg); line-height: 1.3; }
                .map-client.right .client-rotate { transform: rotate(0deg); }
                .map-tiers { flex: 1; display: flex; flex-direction: column; }
                .map-tier {
                    padding: 10px 14px;
                    border-bottom: 1px solid rgba(0,0,0,0.06);
                    min-height: 70px;
                    display: flex; align-items: flex-start; gap: 10px;
                }
                .map-tier:last-child { border-bottom: none; }
                .tier-label {
                    font-size: 0.7rem; font-weight: 800; text-transform: uppercase;
                    letter-spacing: 0.05em; min-width: 90px; padding-top: 4px;
                }
                .tier-procs { display: flex; flex-wrap: wrap; gap: 8px; flex: 1; }
                .proc-box {
                    padding: 7px 10px; border-radius: 7px; border: 1px solid;
                    min-width: 90px; max-width: 130px; font-size: 0.78rem;
                    display: flex; flex-direction: column; gap: 3px;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
                }
                .proc-box-id { font-size: 0.65rem; font-weight: 800; }
                .proc-box-name { font-size: 0.75rem; font-weight: 600; color: #1e293b; line-height: 1.2; }
                .proc-box-ind { font-size: 0.6rem; font-weight: 700; padding: 1px 5px; border-radius: 10px; width: fit-content; margin-top: 2px; }
                .map-empty { font-size: 0.72rem; color: #94a3b8; font-style: italic; padding: 4px; }
                .map-legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; padding: 8px 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; }
                .legend-item { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; font-weight: 600; color: #475569; }
                .legend-dot { width: 10px; height: 10px; border-radius: 3px; }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="school-info">
                    <h1>${esc(settings?.name || 'CENTRO EDUCATIVO')}</h1>
                    <p>${esc(settings?.address || 'Mapa y Fichas de Procesos Institucional • SGC | ISO 9001 / CAF')}</p>
                    <p>Tel: ${esc(settings?.phone || '---')} | Email: ${esc(settings?.email || '---')}</p>
                    <p>RNC: ${esc(settings?.rnc || '---')}</p>
                </div>
                <div class="report-meta">
                    <h2>Manual de Procesos</h2>
                    <p>${esc(date)}</p>
                </div>
            </div>
        `;

        // Section 0: User-uploaded Process Map image
        const safeMapImg = getSafeImageSrc(settings?.process_map_image);
        if (safeMapImg) {
            html += `
            <div style="margin-bottom: 28px;">
                <div style="display:flex; justify-content:space-between; align-items:center;
                            font-size:1.1rem; font-weight:800; color:#0f172a;
                            margin-bottom:14px; padding-bottom:8px; border-bottom:2px solid #e2e8f0;">
                    <span>Mapa de Procesos del SGC</span>
                    <span style="font-size:0.65rem;font-weight:700;color:#64748b;background:#f1f5f9;padding:4px 10px;border-radius:20px;">Caracterizacion institucional</span>
                </div>
                <img src="${safeMapImg}"
                     alt="Mapa de Procesos"
                     style="width:100%; max-width:100%; border-radius:10px; border:1px solid #e2e8f0;
                            display:block; object-fit:contain;" />
            </div>
            <div class="page-break"></div>
            `;
        }


        // Section 1: Summary table
        html += `<div class="cat-header" style="border-left-color:${primaryColor}">Resumen General de Procesos <span class="cat-count">${categories.reduce((s,c)=>s+(c.processes?.length||0),0)} procesos</span></div>`;
        html += `<table class="summary-table">
            <thead><tr>
                <th width="7%">Código</th>
                <th width="15%">Proceso</th>
                <th width="14%">Responsable</th>
                <th width="8%">Versión</th>
                <th width="23%">Descripción</th>
                <th width="23%">Alcance</th>
                <th width="10%">Indicadores</th>
            </tr></thead>
            <tbody>`;
        categories.forEach(cat => {
            if (!cat.processes || cat.processes.length === 0) return;
            html += `<tr><td colspan="7" style="background:#f8fafc; font-weight:800; color:#475569; font-size:0.7rem; text-transform:uppercase; padding:6px 10px;">${esc(cat.title)}</td></tr>`;
            cat.processes.forEach(p => {
                const indCount = (p.indicators||[]).length;
                html += `<tr>
                    <td><strong>${esc(p.id)}</strong></td>
                    <td>${esc(p.name)}</td>
                    <td>${esc(p.responsible || '—')}</td>
                    <td>v${esc(p.version||'1.0')}</td>
                    <td><small>${esc(p.description || '—')}</small></td>
                    <td><small>${esc(p.scope || '—')}</small></td>
                    <td>${indCount > 0 ? `${indCount} indicador${indCount>1?'es':''}` : '<span style="color:#94a3b8;font-style:italic">Sin indicadores</span>'}</td>
                </tr>`;
            });
        });
        html += `</tbody></table>`;
        html += `<div class="page-break"></div>`;

        // Section 2: Detailed fichas per process
        html += `<div class="cat-header" style="border-left-color:${primaryColor}; margin-top:30px">Fichas Detalladas de Procesos</div>`;

        categories.forEach(cat => {
            if (!cat.processes || cat.processes.length === 0) return;

            cat.processes.forEach(p => {
                const entries  = p.entries  || [];
                const controls = p.controls || [];
                const outputs  = p.outputs  || [];
                const inds     = p.indicators || [];
                const safeCatColor = getSafeCssColor(cat.color, primaryColor);

                html += `<div class="ficha">
                    <div class="ficha-head" style="border-top: 3px solid ${safeCatColor}">
                        <div>
                            <span class="ficha-id">${esc(cat.title)} &rsaquo; ${esc(p.id)}</span>
                            <div class="ficha-title">${esc(p.name)}</div>
                        </div>
                        <div class="ficha-meta">
                            <span class="badge badge-version">v${esc(p.version||'1.0')}</span>
                        </div>
                    </div>
                    <div class="ficha-body">
                        <div class="ficha-left">
                            <div class="block-label">Responsable</div>
                            <div class="block-value">${esc(p.responsible || '—')}</div>

                            <div class="block-stack">
                                <div>
                                    <div class="block-label">Descripcion del Proceso</div>
                                    <div class="block-value">${esc(p.description || '—')}</div>
                                </div>
                                <div>
                                    <div class="block-label">Alcance del Proceso</div>
                                    <div class="block-value">${esc(p.scope || '—')}</div>
                                </div>
                            </div>

                            <div class="block-label" style="margin-top:12px">Caracterización del Proceso</div>
                            <div class="char-grid">
                                <div class="char-col">
                                    <div class="char-col-title">Entradas</div>
                                    ${entries.length ? entries.map(e=>`<span class="char-tag">${esc(e)}</span>`).join('') : '<span style="color:#94a3b8;font-style:italic">Ninguna</span>'}
                                </div>
                                <div class="char-col">
                                    <div class="char-col-title">Controles</div>
                                    ${controls.length ? controls.map(c=>`<span class="char-tag">${esc(c)}</span>`).join('') : '<span style="color:#94a3b8;font-style:italic">Ninguno</span>'}
                                </div>
                                <div class="char-col">
                                    <div class="char-col-title">Salidas</div>
                                    ${outputs.length ? outputs.map(o=>`<span class="char-tag">${esc(o)}</span>`).join('') : '<span style="color:#94a3b8;font-style:italic">Ninguna</span>'}
                                </div>
                            </div>
                        </div>
                        <div class="ficha-right">
                            <div class="block-label">Indicadores de Desempeño</div>
                            ${inds.length === 0
                                ? `<p class="empty-state">No se han definido indicadores para este proceso.</p>`
                                : `<table class="ind-table">
                                    <thead><tr>
                                        <th>Indicador</th>
                                        <th>Actual</th>
                                        <th>Meta</th>
                                        <th>Estado</th>
                                    </tr></thead>
                                    <tbody>
                                    ${inds.map(ind => {
                                        const color = dirColor(ind.direction, ind.current, ind.target);
                                        const arrow = dirArrow(ind.direction);
                                        const progress = ind.target && ind.current
                                            ? Math.min(100, Math.round(parseFloat(ind.current) / parseFloat(ind.target) * 100))
                                            : null;
                                        return `<tr>
                                            <td>
                                                <strong>${esc(ind.name)}</strong>
                                                ${ind.unit ? `<span style="color:#94a3b8"> (${esc(ind.unit)})</span>` : ''}
                                                ${ind.updated_at ? `<br/><span style="font-size:0.65rem;color:#94a3b8">Actualizado: ${esc(ind.updated_at)}</span>` : ''}
                                            </td>
                                            <td><span class="ind-value" style="color:${color}">${esc(ind.current || '—')}</span></td>
                                            <td><span class="ind-target">${esc(ind.target || '—')}</span></td>
                                            <td>
                                                <span class="arrow" style="color:${color}">${arrow}</span>
                                                ${progress !== null ? `<br/><span style="font-size:0.65rem;color:#94a3b8">${progress}%</span>` : ''}
                                            </td>
                                        </tr>`;
                                    }).join('')}
                                    </tbody>
                                </table>`
                            }
                        </div>
                    </div>
                </div>`;
            });
        });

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
        logAction('Procesos', 'Reporte', 'Se generó el reporte PDF del Mapa de Procesos Transversal');
    };

    const renderProcessCard = (category) => (
        <div key={category.id} className="category-section animate-fade">
            <div className="category-header">
                <div className="flex-between">
                    <h3 style={{ color: category.color }}>{category.title}</h3>
                    {isAdmin && <button className="icon-btn-sm" onClick={() => openAddProc(category.id)}><Plus size={18} /></button>}
                </div>
                <p className="category-desc">{category.description}</p>
            </div>
            <div className="process-list">
                {category.processes.map((proc, idx) => (
                    <div
                        key={proc.id}
                        className={`process-item glass ${selectedProcess?.id === proc.id ? 'active' : ''}`}
                        onClick={() => setSelectedProcess(proc)}
                    >
                        <div className="proc-info">
                            <span className="proc-id">
                                {proc.id}
                                <span style={{fontSize:'0.65em', color:'var(--color-text-dim)', marginLeft:'4px'}}>v{proc.version || '1.0'}</span>
                            </span>
                            <span className="proc-name">{proc.name}</span>
                        </div>
                        <div className="proc-actions">
                            {isAdmin && (
                                <>
                                    <button className="icon-btn-sm" title="Editar" onClick={(e) => { e.stopPropagation(); openEditProc(category.id, idx); }}><Edit3 size={14} /></button>
                                    <button className="icon-btn-sm" title="Archivar" style={{ opacity: 0.6 }} onClick={(e) => { e.stopPropagation(); archiveProcess(category.id, idx); }}><Archive size={14} /></button>
                                </>
                            )}
                            <ChevronRight size={18} className="chevron" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );

    return (
        <div className="processes-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 className="module-header-title">Mapa de Procesos</h1>
                    <p className="module-header-subtitle">Visualización de la cadena de valor y caracterización institucional de cada proceso.</p>
                </div>
                <button className="btn btn-primary print-hide" onClick={generateReport}>
                    <FileText size={16} />
                    <span>Generar Reporte</span>
                </button>
            </header>

            <div className="process-grid">
                <div className="map-view">
                    {categories.map(renderProcessCard)}
                </div>

                <div className="detail-view">
                    {selectedProcess ? (
                        <div className="detail-card glass animate-fade" key={selectedProcess.id}>
                            <div className="detail-header">
                                <div className="title-area">
                                    <span className="detail-id">
                                        {selectedProcess.id}
                                        <span style={{fontSize:'0.65em', color:'var(--color-text-dim)', marginLeft:'6px'}}>v{selectedProcess.version || '1.0'}</span>
                                    </span>
                                    <h2>{selectedProcess.name}</h2>
                                </div>
                            </div>

                            <div className="process-meta-grid">
                                <div className="process-meta-card">
                                    <span className="meta-label">Responsable</span>
                                    <p>{selectedProcess.responsible || 'No asignado'}</p>
                                </div>
                                <div className="process-meta-card">
                                    <span className="meta-label">Alcance del proceso</span>
                                    <p>{selectedProcess.scope || 'No definido.'}</p>
                                </div>
                                <div className="process-meta-card" style={{ gridColumn: '1 / -1' }}>
                                    <span className="meta-label">Descripción del proceso</span>
                                    <p>{selectedProcess.description || 'No definida.'}</p>
                                </div>
                            </div>

                            <div className="characterization">
                                <div className="char-section">
                                    <div className="char-header">
                                        <h4><ArrowRight size={16} className="icon-blue" /> Entradas</h4>
                                        {isAdmin && <button className="icon-btn-sm" onClick={() => openAddCharItem('Entrada')}><Plus size={14} /></button>}
                                    </div>
                                    <ul>
                                        {selectedProcess.entries?.map((item, i) => (
                                            <li key={i}>
                                                <span>{item}</span>
                                                {isAdmin && <button className="icon-btn-sm min-icon text-danger" onClick={() => handleArchiveCharClick('entries', i, item)}><Archive size={12} /></button>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="char-section">
                                    <div className="char-header">
                                        <h4><Shield size={16} className="icon-blue" /> Controles</h4>
                                        {isAdmin && <button className="icon-btn-sm" onClick={() => openAddCharItem('Control')}><Plus size={14} /></button>}
                                    </div>
                                    <ul>
                                        {selectedProcess.controls?.map((item, i) => (
                                            <li key={i}>
                                                <span>{item}</span>
                                                {isAdmin && <button className="icon-btn-sm min-icon text-danger" onClick={() => handleArchiveCharClick('controls', i, item)}><Archive size={12} /></button>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="char-section">
                                    <div className="char-header">
                                        <h4><GitBranch size={16} className="icon-blue" /> Salidas</h4>
                                        {isAdmin && <button className="icon-btn-sm" onClick={() => openAddCharItem('Salida')}><Plus size={14} /></button>}
                                    </div>
                                    <ul>
                                        {selectedProcess.outputs?.map((item, i) => (
                                            <li key={i}>
                                                <span>{item}</span>
                                                {isAdmin && <button className="icon-btn-sm min-icon text-danger" onClick={() => handleArchiveCharClick('outputs', i, item)}><Archive size={12} /></button>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="char-section indicators-section">
                                    <div className="char-header">
                                        <h4><Activity size={16} className="icon-blue" /> Indicadores</h4>
                                    </div>
                                    <div className="indicators-list">
                                        {selectedProcess.indicators?.length > 0 ? (
                                            selectedProcess.indicators.map((ind) => {
                                                const status = getIndStatus(ind);
                                                return (
                                                    <div key={ind.id} className={`indicator-card-v3 status-${status} ${editingIndicator === ind.id ? 'editing' : ''}`}>
                                                        <div className="ind-card-top">
                                                            <div className="ind-badges">
                                                                <span className={`ind-type-badge`}>
                                                                    {ind.type === 'percentage' ? <Percent size={10} /> : <Hash size={10} />}
                                                                    {ind.type === 'percentage' ? 'Porcentaje' : 'Numérico'}
                                                                </span>
                                                                <span className={`ind-dir-badge dir-${ind.direction || 'up'}`}>
                                                                    {ind.direction === 'down' ? <TrendingDown size={10} /> : <TrendingUp size={10} />}
                                                                    {ind.direction === 'down' ? 'Reducir' : 'Aumentar'}
                                                                </span>
                                                            </div>
                                                            <span className={`ind-status-dot status-${status}`} title={status === 'good' ? 'En meta' : status === 'warn' ? 'En riesgo' : 'Fuera de meta'} />
                                                        </div>
                                                        <div className="ind-card-body">
                                                            <div className="ind-info-main">
                                                                <span className="ind-name-v3">{ind.name}</span>
                                                                <div className="ind-values-row">
                                                                    <div className="ind-value-block">
                                                                        <span className="ind-label">Meta</span>
                                                                        <span className="ind-val target">{formatValue(ind, ind.target)}</span>
                                                                    </div>
                                                                    <div className="ind-value-block current-block">
                                                                        <span className="ind-label">Actual</span>
                                                                        {editingIndicator === ind.id ? (
                                                                            <div className="inline-edit-box">
                                                                                <input
                                                                                    type="text"
                                                                                    autoFocus
                                                                                    defaultValue={ind.current}
                                                                                    onKeyDown={(e) => {
                                                                                        if (e.key === 'Enter') updateIndicatorValue(ind.id, e.target.value);
                                                                                        if (e.key === 'Escape') setEditingIndicator(null);
                                                                                    }}
                                                                                    onBlur={(e) => updateIndicatorValue(ind.id, e.target.value)}
                                                                                />
                                                                            </div>
                                                                        ) : (
                                                                            <span
                                                                                className={`ind-val current status-text-${status}`}
                                                                                onClick={() => setEditingIndicator(ind.id)}
                                                                                title="Clic para actualizar"
                                                                            >
                                                                                {formatValue(ind, ind.current) || '—'}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="ind-trend-area">
                                                                        <span className="ind-label">Tendencia</span>
                                                                        <div className={`trend-icon-wrap status-text-${status}`}>{getTrendIcon(ind)}</div>
                                                                    </div>
                                                                </div>
                                                                {ind.updated_at && (
                                                                    <span className="ind-traceability">{ind.updated_at} · {ind.updated_by}</span>
                                                                )}
                                                            </div>
                                                            <div className="ind-spark-area">
                                                                <SparkLine history={ind.history} direction={ind.direction} />
                                                            </div>
                                                        </div>
                                                        <div className="ind-card-actions">
                                                            <button
                                                                className={`icon-btn-sm ${editingIndicator === ind.id ? 'active' : ''}`}
                                                                onClick={() => setEditingIndicator(editingIndicator === ind.id ? null : ind.id)}
                                                                title="Actualizar Valor"
                                                            >
                                                                <Edit3 size={13} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        ) : (
                                            <p className="empty">Sin indicadores definidos.</p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="char-footer">
                                <div className="owner" title="Fecha de última actualización">
                                    <History size={14} />
                                    <span>Actualizado: {selectedProcess.updated_at ? selectedProcess.updated_at.split(' ')[0] : '—'}</span>
                                </div>
                                <div className="owner" title="Usuario que realizó la modificación">
                                    <User size={14} />
                                    <span>Por: {selectedProcess.updated_by || 'Sistema'}</span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="general-map-view glass animate-fade">
                            <div className="map-header">
                                <div className="title-area">
                                    <span className="detail-id">General</span>
                                    <h2>Mapa General de Procesos</h2>
                                </div>
                                {isAdmin && (
                                    <>
                                        <button className="btn btn-sm btn-outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                                            <ExternalLink size={14} />
                                            <span>{uploading ? 'Subiendo...' : 'Subir Mapa PNG'}</span>
                                        </button>
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            style={{ display: 'none' }}
                                            accept="image/png"
                                            onChange={handleMapUpload}
                                        />
                                    </>
                                )}
                            </div>
                            <div className="map-container flex-center">
                                {settings?.process_map_image ? (
                                    <img src={settings.process_map_image} alt="Mapa General de Procesos" className="process-map-img" />
                                ) : (
                                    <div className="text-center">
                                        <BookOpen size={48} className="icon-dim" />
                                        <p>No se ha subido un mapa general de procesos.</p>
                                        {isAdmin && <p className="subtext" style={{ fontSize: '0.8rem' }}>Haga clic en el botón superior para subir una imagen PNG.</p>}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <ConfirmDialog 
                isOpen={charArchiveMode}
                title="Archivar Elemento"
                message={`¿Estás seguro que deseas archivar el elemento "${charArchiveData?.value}"?`}
                onConfirm={confirmRemoveCharItem}
                onCancel={() => { setCharArchiveMode(false); setCharArchiveData(null); }}
                isDestructive={true}
            />

            <Modal
                isOpen={charAddModal.isOpen}
                onClose={() => setCharAddModal({ isOpen: false, type: '', value: '' })}
                title={`Añadir ${charAddModal.type}`}
            >
                <div className="form-group">
                    <label>Nombre / Descripción de la {charAddModal.type}</label>
                    <input
                        type="text"
                        autoFocus
                        placeholder={`Ej: Documento de Requisitos...`}
                        value={charAddModal.value}
                        onChange={(e) => setCharAddModal({ ...charAddModal, value: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') confirmAddCharItem(); }}
                    />
                </div>
                <div className="modal-actions">
                    <button className="btn btn-outline" onClick={() => setCharAddModal({ isOpen: false, type: '', value: '' })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={confirmAddCharItem} disabled={!charAddModal.value.trim()}>Guardar</button>
                </div>
            </Modal>

            {/* Modal for adding/editing process */}
            <Modal
                isOpen={procModal.isOpen}
                onClose={() => setProcModal({ ...procModal, isOpen: false })}
                title={procModal.index === -1 ? 'Registrar Proceso' : 'Editar Proceso'}
            >
                <div className="grid-cols" style={{ gridTemplateColumns: '100px 1fr', gap: '1rem' }}>
                    <div className="form-group">
                        <label>Código</label>
                        <input
                            type="text"
                            placeholder="Ej: K4"
                            value={procModal.data.id}
                            onChange={(e) => setProcModal({ ...procModal, data: { ...procModal.data, id: e.target.value } })}
                        />
                    </div>
                    <div className="form-group">
                        <label>Nombre del Proceso</label>
                        <input
                            type="text"
                            placeholder="Nombre descriptivo..."
                            value={procModal.data.name}
                            onChange={(e) => setProcModal({ ...procModal, data: { ...procModal.data, name: e.target.value } })}
                        />
                    </div>
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Descripcion del Proceso</label>
                        <textarea
                            rows="4"
                            placeholder="Describa el objetivo o proposito del proceso..."
                            value={procModal.data.description || ''}
                            onChange={(e) => setProcModal({ ...procModal, data: { ...procModal.data, description: e.target.value } })}
                        />
                    </div>
                    <div className="form-group">
                        <label>Alcance del Proceso</label>
                        <textarea
                            rows="4"
                            placeholder="Indique hasta donde aplica este proceso..."
                            value={procModal.data.scope || ''}
                            onChange={(e) => setProcModal({ ...procModal, data: { ...procModal.data, scope: e.target.value } })}
                        />
                    </div>
                </div>

                <div className="form-group">
                    <label>Responsable del Proceso</label>
                    <select
                        value={procModal.data.responsible || ''}
                        onChange={(e) => setProcModal({ ...procModal, data: { ...procModal.data, responsible: e.target.value } })}
                    >
                        <option value="">-- Seleccionar Responsable --</option>
                        {users.map(u => (
                            <option key={u.id} value={u.name}>{u.name} ({u.role})</option>
                        ))}
                    </select>
                </div>

                <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <label style={{ margin: 0 }}>Indicadores del Proceso</label>
                        <button type="button" className="btn btn-sm btn-primary" onClick={openAddIndicator}>
                            <Plus size={14} /> Añadir Indicador
                        </button>
                    </div>
                    <div className="modal-indicator-list">
                        {procModal.data.indicators?.length > 0 ? (
                            procModal.data.indicators.map(ind => (
                                <div key={ind.id} className="modal-ind-item">
                                    <div className="ind-details">
                                        <strong>{ind.name}</strong>
                                        <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <span className="ind-type-badge" style={{ fontSize: '0.65rem' }}>{ind.type === 'percentage' ? '%' : '#'} {ind.type === 'percentage' ? 'Porcentaje' : 'Numérico'}</span>
                                            {ind.unit && <span style={{ color: 'var(--color-text-dim)', fontSize: '0.7rem' }}>Unidad: {ind.unit}</span>}
                                            <span style={{ fontSize: '0.7rem' }}>Meta: <strong>{ind.target}</strong></span>
                                            <span style={{ fontSize: '0.7rem' }}>{ind.direction === 'down' ? '↓ Reducir' : '↑ Aumentar'}</span>
                                        </span>
                                    </div>
                                    <div className="flex-actions">
                                        <button className="icon-btn-sm" onClick={() => openEditIndicatorInModal(ind)}>
                                            <Edit3 size={14} />
                                        </button>
                                        <button className="icon-btn-sm" title="Archivar" onClick={() => removeIndicator(ind.id)}>
                                            <Archive size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="empty-mini-list">Sin indicadores añadidos.</div>
                        )}
                    </div>
                </div>

                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setProcModal({ ...procModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveProcess}>Guardar Proceso</button>
                </div>
            </Modal>

            {/* Indicator Sub-Modal */}
            <Modal
                isOpen={indModal.isOpen}
                onClose={closeIndModal}
                title={indModal.editId ? 'Editar Indicador' : 'Nuevo Indicador de Proceso'}
            >
                <div className="form-group">
                    <label>Nombre del Indicador</label>
                    <input
                        type="text"
                        placeholder="Ej: Tasa de aprobación del curso..."
                        value={indModal.form.name}
                        onChange={e => setIndModal(p => ({ ...p, form: { ...p.form, name: e.target.value } }))}
                    />
                </div>
                <div className="grid-cols" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                        <label>Tipo de Medidor</label>
                        <select
                            value={indModal.form.type}
                            onChange={e => setIndModal(p => ({ ...p, form: { ...p.form, type: e.target.value, unit: e.target.value === 'percentage' ? '%' : p.form.unit } }))}
                        >
                            <option value="numeric">Numérico (cantidad)</option>
                            <option value="percentage">Porcentaje (%)</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Unidad {indModal.form.type === 'percentage' ? '(fija: %)' : '(ej: estudiantes, días)'}</label>
                        <input
                            type="text"
                            placeholder={indModal.form.type === 'percentage' ? '%' : 'Ej: alumnos'}
                            value={indModal.form.type === 'percentage' ? '%' : indModal.form.unit}
                            disabled={indModal.form.type === 'percentage'}
                            onChange={e => setIndModal(p => ({ ...p, form: { ...p.form, unit: e.target.value } }))}
                        />
                    </div>
                </div>
                <div className="form-group">
                    <label>Dirección de Mejora</label>
                    <div className="direction-selector">
                        <button
                            type="button"
                            className={`dir-btn ${indModal.form.direction === 'up' ? 'active' : ''}`}
                            onClick={() => setIndModal(p => ({ ...p, form: { ...p.form, direction: 'up' } }))}
                        >
                            <TrendingUp size={16} /> Queremos aumentar este valor
                        </button>
                        <button
                            type="button"
                            className={`dir-btn danger-dir ${indModal.form.direction === 'down' ? 'active' : ''}`}
                            onClick={() => setIndModal(p => ({ ...p, form: { ...p.form, direction: 'down' } }))}
                        >
                            <TrendingDown size={16} /> Queremos reducir este valor
                        </button>
                    </div>
                    <p style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)', marginTop: '0.4rem' }}>
                        {indModal.form.direction === 'down'
                            ? '⚠️ Indicador negativo (ej: tasa de abandono, quejas). El sistema marcará como bueno cuando el valor baje de la meta.'
                            : '✅ Indicador positivo (ej: tasa de aprobación, satisfacción). El sistema marcará como bueno cuando el valor supere la meta.'}
                    </p>
                </div>
                <div className="grid-cols" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                        <label>Meta {indModal.form.type === 'percentage' ? '(%)' : indModal.form.unit ? `(${indModal.form.unit})` : ''}</label>
                        <input
                            type="number"
                            placeholder={indModal.form.type === 'percentage' ? 'Ej: 90' : 'Ej: 500'}
                            value={indModal.form.target}
                            onChange={e => setIndModal(p => ({ ...p, form: { ...p.form, target: e.target.value } }))}
                        />
                    </div>
                    <div className="form-group">
                        <label>Valor Actual (inicial)</label>
                        <input
                            type="number"
                            placeholder="Ej: 75"
                            value={indModal.form.current}
                            onChange={e => setIndModal(p => ({ ...p, form: { ...p.form, current: e.target.value } }))}
                        />
                    </div>
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={closeIndModal}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveIndicator}>Guardar Indicador</button>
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
        .process-grid {
          display: grid;
          grid-template-columns: 1fr 1.2fr;
          gap: 2rem;
          align-items: start;
        }

        .category-section { margin-bottom: 2.5rem; }
        .category-header { margin-bottom: 1rem; }
        .category-header h3 { font-size: 1.1rem; margin-bottom: 0.3rem; }
        .category-desc { font-size: 0.8rem; color: var(--color-text-dim); }

        .process-list { display: flex; flex-direction: column; gap: 0.8rem; }
        
        .process-item {
          padding: 1rem 1.2rem;
          border-radius: var(--radius-sm);
          display: flex;
          justify-content: space-between;
          align-items: center;
          cursor: pointer;
          transition: var(--transition);
        }

        .process-item:hover { transform: translateX(5px); border-color: var(--color-primary); }
        .process-item.active { background: var(--color-panel-light); border-color: var(--color-primary); }

        .proc-info { display: flex; align-items: center; gap: 1rem; }
        .proc-id { font-weight: 800; color: var(--color-primary); font-size: 0.85rem; }
        .proc-name { font-weight: 600; font-size: 0.9rem; color: var(--color-text); }
        
        .proc-actions { display: flex; align-items: center; gap: 0.5rem; }
        .chevron { color: var(--color-text-dim); margin-left: 0.5rem; }

        .detail-card { padding: 2rem; border-radius: var(--radius-md); }
        .detail-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; }
        
        .title-area h2 { font-size: 1.5rem; margin-top: 0.3rem; }
        .detail-id { color: var(--color-primary); font-weight: 800; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1px; }

        .process-meta-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 1rem;
          margin-bottom: 1.5rem;
        }
        .process-meta-card {
          padding: 1rem 1.1rem;
          border-radius: 10px;
          background: rgba(0, 0, 0, 0.02);
          border: 1px solid rgba(0, 0, 0, 0.05);
        }
        .process-meta-card p {
          margin: 0.35rem 0 0;
          color: var(--color-text);
          line-height: 1.5;
          font-size: 0.92rem;
        }
        .meta-label {
          display: block;
          color: var(--color-text-dim);
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .characterization { 
          display: grid; 
          grid-template-columns: 1fr; 
          gap: 1.5rem; 
          margin-bottom: 2rem;
          padding: 1.5rem;
          background: rgba(0, 0, 0, 0.01);
          border-radius: var(--radius-sm);
          border: 1px solid rgba(0, 0, 0, 0.05);
        }

        .char-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.8rem; }
        .char-section h4 { display: flex; align-items: center; gap: 0.8rem; font-size: 1rem; }
        .icon-blue { color: var(--color-primary); }

        .char-section ul { list-style: none; padding: 0; }
        .char-section li { 
          font-size: 0.9rem; 
          color: var(--color-text-dim); 
          padding: 0.4rem 0.6rem; 
          display: flex; 
          justify-content: space-between;
          align-items: center;
          border-radius: 4px;
        }
        .char-section li:hover { background: rgba(0, 0, 0, 0.02); color: var(--color-text); }
        .min-icon { opacity: 0; padding: 0.2rem; }
        li:hover .min-icon { opacity: 1; }

        /* ====  Indicator Card V3  ==== */
        .indicators-list { display: flex; flex-direction: column; gap: 0.8rem; margin-top: 0.5rem; }

        .indicator-card-v3 {
          background: var(--color-surface);
          border-radius: 10px;
          border: 1px solid var(--color-panel-light);
          padding: 0.9rem 1rem;
          transition: box-shadow 0.2s, border-color 0.2s;
        }
        .indicator-card-v3:hover { box-shadow: var(--shadow-sm); }
        .indicator-card-v3.status-good { border-left: 3px solid #22c55e; }
        .indicator-card-v3.status-warn { border-left: 3px solid #f59e0b; }
        .indicator-card-v3.status-bad  { border-left: 3px solid #f87171; }
        .indicator-card-v3.status-neutral { border-left: 3px solid var(--color-text-dim); }
        .indicator-card-v3.editing { border-color: var(--color-primary); background: var(--color-panel-light); }

        .ind-card-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem; }
        .ind-badges { display: flex; gap: 0.4rem; }
        .ind-type-badge {
          display: inline-flex; align-items: center; gap: 0.25rem;
          background: rgba(0,113,227,0.1); color: var(--color-primary);
          font-size: 0.62rem; font-weight: 700; padding: 0.15rem 0.45rem;
          border-radius: 4px; text-transform: uppercase; letter-spacing: 0.3px;
        }
        .ind-dir-badge {
          display: inline-flex; align-items: center; gap: 0.25rem;
          font-size: 0.62rem; font-weight: 700; padding: 0.15rem 0.45rem;
          border-radius: 4px; text-transform: uppercase; letter-spacing: 0.3px;
        }
        .ind-dir-badge.dir-up { background: rgba(34,197,94,0.1); color: #22c55e; }
        .ind-dir-badge.dir-down { background: rgba(248,113,113,0.1); color: #f87171; }

        .ind-status-dot {
          width: 8px; height: 8px; border-radius: 50%; display: inline-block;
        }
        .ind-status-dot.status-good { background: #22c55e; box-shadow: 0 0 6px #22c55e88; }
        .ind-status-dot.status-warn { background: #f59e0b; }
        .ind-status-dot.status-bad  { background: #f87171; }
        .ind-status-dot.status-neutral { background: var(--color-text-dim); }

        .ind-card-body { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; }
        .ind-info-main { flex: 1; min-width: 0; }
        .ind-name-v3 { font-weight: 700; font-size: 0.9rem; color: var(--color-text); display: block; margin-bottom: 0.5rem; }

        .ind-values-row { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
        .ind-value-block { display: flex; flex-direction: column; align-items: flex-start; }
        .ind-label { font-size: 0.6rem; color: var(--color-text-dim); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 0.15rem; }
        .ind-val { font-size: 0.9rem; font-weight: 700; }
        .ind-val.target { color: var(--color-text-dim); }
        .ind-val.current { cursor: pointer; border-bottom: 1.5px dashed; padding-bottom: 1px; transition: opacity 0.15s; }
        .ind-val.current:hover { opacity: 0.75; }
        .status-text-good  { color: #22c55e !important; }
        .status-text-warn  { color: #f59e0b !important; }
        .status-text-bad   { color: #f87171 !important; }
        .status-text-neutral { color: var(--color-text-dim) !important; }

        .ind-trend-area { display: flex; flex-direction: column; align-items: center; }
        .trend-icon-wrap { display: flex; align-items: center; }

        .ind-spark-area { flex-shrink: 0; display: flex; align-items: flex-end; }

        .ind-card-actions { display: flex; justify-content: flex-end; margin-top: 0.5rem; }

        .ind-traceability { font-size: 0.6rem; color: var(--color-text-dim); margin-top: 0.3rem; display: block; }

        .inline-edit-box input {
            background: var(--color-surface);
            border: 1px solid var(--color-primary);
            border-radius: 4px; padding: 0.1rem 0.4rem;
            font-size: 0.85rem; width: 90px;
            color: var(--color-primary); font-weight: 700;
            outline: none; box-shadow: 0 0 0 2px var(--color-panel-light);
        }

        /* Modal indicator list */
        .modal-indicator-list {
          max-height: 160px; overflow-y: auto;
          background: var(--color-panel-light);
          border-radius: 8px; margin-top: 0.5rem;
        }
        .modal-ind-item {
          display: flex; justify-content: space-between; align-items: center;
          padding: 0.6rem 1rem; border-bottom: 1px solid rgba(0,0,0,0.05);
        }
        .ind-details { display: flex; flex-direction: column; gap: 0.2rem; }
        .ind-details strong { font-size: 0.85rem; }

        /* Direction selector */
        .direction-selector { display: flex; gap: 0.6rem; }
        .dir-btn {
          flex: 1; display: flex; align-items: center; gap: 0.5rem; justify-content: center;
          padding: 0.6rem 0.8rem; border-radius: 8px; font-size: 0.8rem; font-weight: 600;
          border: 2px solid var(--color-panel-light); background: var(--color-surface);
          cursor: pointer; transition: all 0.2s; color: var(--color-text-dim);
        }
        .dir-btn:hover { border-color: #22c55e; color: #22c55e; }
        .dir-btn.active { border-color: #22c55e; background: rgba(34,197,94,0.1); color: #22c55e; }
        .dir-btn.danger-dir:hover { border-color: #f87171; color: #f87171; }
        .dir-btn.danger-dir.active { border-color: #f87171; background: rgba(248,113,113,0.1); color: #f87171; }

        .char-footer { padding-top: 1.5rem; border-top: 1px solid rgba(0, 0, 0, 0.05); display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
        .owner { color: var(--color-text-dim); font-size: 0.8rem; display: flex; align-items: center; gap: 0.5rem; }

        .empty-detail { height: 500px; border-radius: var(--radius-md); color: var(--color-text-dim); }
        .general-map-view { padding: 2rem; border-radius: var(--radius-md); min-height: 500px; }
        .map-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; }
        .map-container { 
          min-height: 400px; 
          border: 2px dashed rgba(0,0,0,0.05); 
          border-radius: var(--radius-sm);
          padding: 1rem;
        }
        .process-map-img { 
          max-width: 100%; 
          height: auto; 
          border-radius: 4px; 
          box-shadow: var(--shadow-sm);
        }
        .icon-dim { opacity: 0.2; margin-bottom: 1rem; }
        .empty-mini-list { padding: 1rem; text-align: center; color: var(--color-text-dim); font-size: 0.8rem; font-style: italic; }

        @media (max-width: 900px) {
          .process-meta-grid { grid-template-columns: 1fr; }
        }
      `}</style>
        </div>
    );
};

export default Processes;
