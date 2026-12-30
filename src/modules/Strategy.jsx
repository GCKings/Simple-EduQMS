import React, { useState, useEffect, useRef } from 'react';
import {
    Target,
    Eye,
    Heart,
    Info,
    Edit3,
    Save,
    Plus,
    Archive,
    AlertCircle,
    X,
    Users,
    ArrowRight,
    Flag,
    FileText,
    BarChart2,
    TrendingUp,
    TrendingDown,
    Trash2
} from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { escapeHtml, getSafeImageSrc, getSafeCssColor } from '../utils/sanitize';

const Strategy = () => {
    const { isAdmin, logAction, user } = useAuth();
    const socket = useSocket();
    const [activeTab, setActiveTab] = useState('filosofia'); // filosofia | contexto | partes | objetivos

    const [settings, setSettings] = useState(null);
    const [uploadingOrganigram, setUploadingOrganigram] = useState(false);
    const organigramInputRef = useRef(null);

    // Data State
    const [mvm, setMvm] = useState({ mission: '', vision: '', values: [] });
    const [swot, setSwot] = useState({ strengths: [], weaknesses: [], opportunities: [], threats: [] });
    const [stakeholders, setStakeholders] = useState([]);
    const [objectives, setObjectives] = useState([]);
    const [docs, setDocs] = useState([]);

    // Modal States
    const [mvmModal, setMvmModal] = useState({ isOpen: false, type: '', value: '' });
    const [swotModal, setSwotModal] = useState({ isOpen: false, category: '', index: -1, value: '', id: null });
    const [stakeModal, setStakeModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: null, name: '', type: 'Externo', needs: '', expectations: '' }
    });
    const [objModal, setObjModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: null, title: '', description: '', status: 'En curso', source: '' }
    });

    // Quality Indicator Modal State
    const [qualIndModal, setQualIndModal] = useState({
        isOpen: false,
        objectiveId: null,
        objectiveName: '',
        editData: null // null = new
    });
    const [qualIndForm, setQualIndForm] = useState({
        name: '', unit: '%', target: '', current_value: '', direction: 'up', frequency: 'Mensual', responsible: '', notes: ''
    });
    const [qualIndErrors, setQualIndErrors] = useState({});

    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });

    useEffect(() => {
        fetchStrategyData();

        if (socket) {
            const handleUpdate = (data) => {
                if (data.module === 'Estrategia' || data.module === 'Partes Interesadas' || 
                    data.module === 'Objetivos Estratégicos' || data.module === 'Settings' || 
                    data.module === 'Documentos' || data.module === 'All') {
                    console.log('[WS] Datos de Estrategia actualizados');
                    fetchStrategyData();
                }
            };
            socket.on('DATA_UPDATED', handleUpdate);
            return () => socket.off('DATA_UPDATED', handleUpdate);
        }
    }, [socket]);

    const fetchStrategyData = async () => {
        try {
            const [mvmRes, swotRes, stakesRes, objRes, setRes, docsRes] = await Promise.all([
                fetch('/api/strategy/mvm'),
                fetch('/api/strategy/swot'),
                fetch('/api/strategy/stakeholders'),
                fetch('/api/strategy/objectives'),
                fetch('/api/settings'),
                fetch('/api/docs')
            ]);
            if (mvmRes.ok) setMvm(await mvmRes.json());
            if (swotRes.ok) setSwot(await swotRes.json());
            if (stakesRes.ok) setStakeholders(await stakesRes.json());
            if (objRes.ok) setObjectives(await objRes.json());
            if (docsRes.ok) setDocs(await docsRes.json());
            if (setRes.ok) {
                const sData = await setRes.json();
                setSettings(sData);
            }
        } catch (error) {
            console.error('Error fetching strategy data:', error);
        }
    };

    // Handlers for MVM
    const openMVMEdit = (type) => {
        setMvmModal({
            isOpen: true,
            type: type === 'mission' ? 'Misión' : type === 'vision' ? 'Visión' : 'Valores',
            field: type,
            value: type === 'values' ? '' : mvm[type]
        });
    };

    const saveMVM = async () => {
        const actionType = mvmModal.field === 'values' ? 'Creación' : 'Edición';
        const detail = mvmModal.field === 'values' ? `Valor: ${mvmModal.value}` : `${mvmModal.type} actualizada`;

        try {
            if (mvmModal.field === 'values') {
                if (mvmModal.value.trim()) {
                    await fetch('/api/strategy/values', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ value_text: mvmModal.value.trim() })
                    });
                }
            } else {
                await fetch('/api/strategy/mvm', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        mission: mvmModal.field === 'mission' ? mvmModal.value : mvm.mission,
                        vision: mvmModal.field === 'vision' ? mvmModal.value : mvm.vision
                    })
                });
            }
            logAction('Estrategia', actionType, detail);
            await fetchStrategyData();
            setMvmModal({ ...mvmModal, isOpen: false });
        } catch (error) {
            console.error('Error saving MVM:', error);
        }
    };

    const deleteValue = (index) => {
        const deleted = mvm.values[index];
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Eliminación',
            message: `¿Está seguro de que desea eliminar el valor "${deleted}"?`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch('/api/strategy/values', {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ value_text: deleted })
                    });
                    logAction('Estrategia', 'Eliminación', `Valor eliminado: ${deleted}`);
                    await fetchStrategyData();
                } catch (error) {
                    console.error('Error deleting value:', error);
                }
            }
        });
    };

    // Handlers for SWOT
    const openSWOTModal = (category, index = -1) => {
        const item = index === -1 ? null : swot[category][index];
        setSwotModal({ isOpen: true, category, index, value: item ? item.description : '', id: item ? item.id : null });
    };

    const saveSWOT = async () => {
        const { category, index, value, id } = swotModal;
        if (!value.trim()) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        try {
            if (index === -1) {
                await fetch('/api/strategy/swot', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ category, description: value.trim() })
                });
            } else {
                await fetch(`/api/strategy/swot/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ description: value.trim() })
                });
            }
            logAction('Estrategia (FODA)', actionType, `${category}: ${value.trim()}`);
            await fetchStrategyData();
            setSwotModal({ ...swotModal, isOpen: false });
        } catch (error) {
            console.error('Error saving SWOT:', error);
        }
    };

    const deleteSWOTItem = (category, index) => {
        const deletedItem = swot[category][index];
        const categoryNames = { strengths: 'Fortaleza', weaknesses: 'Debilidad', opportunities: 'Oportunidad', threats: 'Amenaza' };
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Eliminación',
            message: `¿Está seguro de que desea eliminar la ${categoryNames[category].toLowerCase()} "${deletedItem.description}"?`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/strategy/swot/${deletedItem.id}`, { method: 'DELETE' });
                    logAction('Estrategia (FODA)', 'Eliminación', `${category}: ${deletedItem.description}`);
                    await fetchStrategyData();
                } catch (error) {
                    console.error('Error deleting SWOT:', error);
                }
            }
        });
    };

    // Handlers for Stakeholders
    const openStakeModal = (index = -1) => {
        const data = index === -1
            ? { id: null, name: '', type: 'Externo', needs: '', expectations: '' }
            : { ...stakeholders[index] };
        setStakeModal({ isOpen: true, index, data });
    };

    const saveStakeholder = async () => {
        const { index, data } = stakeModal;
        if (!data.name) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        try {
            if (index === -1) {
                await fetch('/api/strategy/stakeholders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            } else {
                await fetch(`/api/strategy/stakeholders/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            logAction('Partes Interesadas', actionType, `Socio: ${data.name}`);
            await fetchStrategyData();
            setStakeModal({ ...stakeModal, isOpen: false });
        } catch (error) {
            console.error('Error saving stakeholder:', error);
        }
    };

    const deleteStakeholder = (index) => {
        const deleted = stakeholders[index];
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Eliminación',
            message: `¿Está seguro de que desea eliminar la parte interesada "${deleted.name}"?`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/strategy/stakeholders/${deleted.id}`, { method: 'DELETE' });
                    logAction('Partes Interesadas', 'Eliminación', `Socio: ${deleted.name}`);
                    await fetchStrategyData();
                } catch (error) {
                    console.error('Error deleting stakeholder:', error);
                }
            }
        });
    };

    // Handlers for Objectives
    const openObjModal = (index = -1) => {
        const data = index === -1
            ? { id: null, title: '', description: '', status: 'En curso', source: '' }
            : {
                ...objectives[index],
                title: objectives[index].title || objectives[index].description,
                description: objectives[index].description,
                status: objectives[index].status,
                source: objectives[index].source
            };
        setObjModal({ isOpen: true, index, data });
    };

    const saveObjective = async () => {
        const { index, data } = objModal;
        if (!data.title.trim() || !data.description.trim()) return;

        data.updated_by = user?.name || 'Sistema';

        const actionType = index === -1 ? 'Creación' : 'Edición';
        try {
            if (index === -1) {
                await fetch('/api/strategy/objectives', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            } else {
                await fetch(`/api/strategy/objectives/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            logAction('Objetivos Estratégicos', actionType, `Objetivo: ${data.title}`);
            await fetchStrategyData();
            setObjModal({ ...objModal, isOpen: false });
        } catch (error) {
            console.error('Error saving objective:', error);
        }
    };

    // Quality Indicator Handlers
    const openQualIndModal = (obj) => {
        setQualIndModal({ isOpen: true, objectiveId: obj.id, objectiveName: obj.title || obj.description, editData: null });
        setQualIndForm({ name: '', unit: '%', target: '', current_value: '', direction: 'up', frequency: 'Mensual', responsible: '', notes: '' });
        setQualIndErrors({});
    };

    const editQualInd = (ind) => {
        setQualIndModal(prev => ({ ...prev, editData: ind }));
        setQualIndForm({ name: ind.name, unit: ind.unit, target: ind.target, current_value: ind.current_value, direction: ind.direction, frequency: ind.frequency, responsible: ind.responsible, notes: ind.notes || '' });
        setQualIndErrors({});
    };

    const validateQualIndForm = () => {
        const errors = {};
        
        // Required fields
        if (!qualIndForm.name.trim()) {
            errors.name = 'El nombre del indicador es obligatorio';
        }
        
        // Numeric validation for target
        const target = parseFloat(qualIndForm.target);
        if (isNaN(target) || target < 0) {
            errors.target = 'La meta debe ser un número positivo';
        }
        
        // Numeric validation for current value
        const current = parseFloat(qualIndForm.current_value);
        if (isNaN(current) || current < 0) {
            errors.current_value = 'El valor actual debe ser un número positivo';
        }
        
        // Prevent division by zero for "up" direction
        if (qualIndForm.direction === 'up' && target === 0) {
            errors.target = 'La meta no puede ser cero cuando la dirección es "mayor es mejor"';
        }
        
        // Prevent division by zero for "down" direction
        if (qualIndForm.direction === 'down' && current === 0) {
            errors.current_value = 'El valor actual no puede ser cero cuando la dirección es "menor es mejor"';
        }
        
        setQualIndErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const saveQualInd = async () => {
        if (!validateQualIndForm()) return;
        
        const { objectiveId, editData } = qualIndModal;
        try {
            if (editData) {
                await fetch(`/api/strategy/quality-indicators/${editData.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(qualIndForm)
                });
                logAction('Objetivos Estratégicos', 'Edición', `Indicador de Calidad: ${qualIndForm.name}`);
            } else {
                await fetch('/api/strategy/quality-indicators', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...qualIndForm, objective_id: objectiveId })
                });
                logAction('Objetivos Estratégicos', 'Creación', `Indicador de Calidad: ${qualIndForm.name}`);
            }
            await fetchStrategyData();
            setQualIndModal(prev => ({ ...prev, editData: null }));
            setQualIndForm({ name: '', unit: '%', target: '', current_value: '', direction: 'up', frequency: 'Mensual', responsible: '', notes: '' });
            setQualIndErrors({});
        } catch (error) {
            console.error('Error saving quality indicator:', error);
        }
    };

    const deleteQualInd = (ind) => {
        setConfirmDialog({
            isOpen: true, title: 'Confirmar Eliminación',
            message: `¿Eliminar el indicador de calidad "${ind.name}"?`,
            type: 'confirm', isDestructive: true,
            onConfirm: async () => {
                await fetch(`/api/strategy/quality-indicators/${ind.id}`, { method: 'DELETE' });
                logAction('Objetivos Estratégicos', 'Eliminación', `Indicador de Calidad: ${ind.name}`);
                await fetchStrategyData();
            }
        });
    };

    const archiveObjective = (objective) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar el objetivo "${objective.title || objective.description}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: false,
            onConfirm: async () => {
                try {
                    const response = await fetch(`/api/strategy/objectives/${objective.id}/archive`, { 
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ archived: 'Sí' })
                    });
                    
                    if (!response.ok) {
                        const errorData = await response.json();
                        throw new Error(errorData.error || 'Error al archivar objetivo');
                    }
                    
                    logAction('Estrategia', 'Archivado', `Objetivo archivado: ${objective.title || objective.description}`);
                    fetchStrategyData();
                } catch (error) {
                    console.error('Error archiving objective:', error);
                    alert(`Error al archivar objetivo: ${error.message}`);
                }
            }
        });
    };

    const handleOrganigramUpload = async (e) => {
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
        reader.onloadstart = () => setUploadingOrganigram(true);
        reader.onloadend = async () => {
            const base64String = reader.result;
            try {
                const res = await fetch('/api/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...settings, organigram_image: base64String })
                });

                if (res.ok) {
                    await fetchStrategyData();
                    logAction('Estrategia', 'Actualización de Organigrama', 'Organigrama institucional actualizado mediante carga de imagen PNG');
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Exito',
                        message: 'Organigrama actualizado correctamente.',
                        type: 'alert'
                    });
                } else {
                    const error = await res.json();
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error de Carga',
                        message: `Error al subir organigrama: ${error.error || 'Error desconocido'}`,
                        type: 'alert'
                    });
                }
            } catch (error) {
                console.error('Error uploading organigram:', error);
                setConfirmDialog({
                    isOpen: true,
                    title: 'Error de Red',
                    message: 'Error de conexion al subir el organigrama.',
                    type: 'alert'
                });
            } finally {
                setUploadingOrganigram(false);
            }
        };
        reader.onerror = () => {
            setConfirmDialog({
                isOpen: true,
                title: 'Error de Lectura',
                message: 'Error al leer el archivo.',
                type: 'alert'
            });
            setUploadingOrganigram(false);
        };
        reader.readAsDataURL(file);
    };

    const archiveOrganigram = () => {
        if (!settings?.organigram_image) return;

        setConfirmDialog({
            isOpen: true,
            title: 'Archivar Organigrama',
            message: '¿Desea archivar la imagen actual del organigrama? Podrá cargar una nueva posteriormente.',
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    const res = await fetch('/api/settings', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ...settings, organigram_image: null })
                    });

                    if (res.ok) {
                        await fetchStrategyData();
                        logAction('Estrategia', 'Archivado de Organigrama', 'Organigrama institucional archivado desde el modulo de estrategia');
                        setConfirmDialog({
                            isOpen: true,
                            title: 'Exito',
                            message: 'Organigrama archivado correctamente.',
                            type: 'alert'
                        });
                    } else {
                        const error = await res.json();
                        setConfirmDialog({
                            isOpen: true,
                            title: 'Error',
                            message: error.error || 'No se pudo archivar el organigrama.',
                            type: 'alert'
                        });
                    }
                } catch (error) {
                    console.error('Error archiving organigram:', error);
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error de Red',
                        message: 'Error de conexion al archivar el organigrama.',
                        type: 'alert'
                    });
                }
            }
        });
    };

    const generateReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const primaryColor = getSafeCssColor(getComputedStyle(document.documentElement).getPropertyValue('--color-primary'), '#2563eb');
        const esc = escapeHtml;
        const safeOrganigramSrc = getSafeImageSrc(settings?.organigram_image);

        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Estrategia Institucional</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
                :root { --color-primary: ${primaryColor}; }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Inter', sans-serif; color: #1e293b; background: white; font-size: 11px; padding: 30px 50px; }
                .report-header { 
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    border-radius: 10px;
                    padding: 16px 24px;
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
                .report-meta { text-align: right; background: white; padding: 8px 16px; border-radius: 8px; border: 1px solid #f1f5f9; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                .report-meta h2 { font-size: 0.95rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin: 0; }
                .report-meta p { font-size: 0.65rem; color: #64748b; font-weight: 700; margin: 1px 0; text-transform: uppercase; letter-spacing: 0.05em; }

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
                    background: #f1f5f9; 
                    color: #0f172a; 
                    padding: 25px 30px; 
                    min-height: 70px; 
                    display: flex; 
                    flex-direction: column; 
                    justify-content: center; 
                    border-radius: 8px; 
                    margin-bottom: 15px; 
                    border: 1px solid #e2e8f0;
                }
                .cover h1 { font-size: 1.5rem; font-weight: 800; margin: 0; letter-spacing: -0.01em; color: var(--color-primary); }
                .cover p { font-size: 0.8rem; color: #475569; font-weight: 500; }
                .content { padding: 0; }
                h2.section-title { font-size: 1.1rem; font-weight: 800; color: var(--color-primary); border-bottom: 1.5px solid #f1f5f9; padding-bottom: 6px; margin: 25px 0 12px; text-transform: uppercase; letter-spacing: 0.5px; }
                h3.sub-title { font-size: 1rem; font-weight: 800; color: #334155; margin: 20px 0 10px; }
                .card { background: var(--color-bg); border-left: 4px solid var(--color-primary); padding: 16px; margin-bottom: 16px; border-radius: 8px; }
                .card p { font-size: 0.95rem; line-height: 1.5; }
                .values-list { display: flex; flex-wrap: wrap; gap: 8px; }
                .value-tag { background: #e0f2fe; color: #0369a1; padding: 6px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 700; }
                
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th { background: #f1f5f9; color: #475569; padding: 10px; text-align: left; font-size: 0.8rem; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                td { padding: 10px; border-bottom: 1px solid #e2e8f0; font-size: 0.9rem; }
                
                .swot-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
                .swot-box { padding: 16px; border-radius: 8px; }
                .swot-box.s { background: #dcfce7; border: 1px solid #bbf7d0; }
                .swot-box.w { background: #fee2e2; border: 1px solid #fecaca; }
                .swot-box.o { background: #e0f2fe; border: 1px solid #bae6fd; }
                .swot-box.t { background: #ffedd5; border: 1px solid #fed7aa; }
                .swot-box h4 { font-size: 0.9rem; margin-bottom: 8px; text-transform: uppercase; }
                .swot-box ul { padding-left: 20px; font-size: 0.85rem; }
                .swot-box li { margin-bottom: 4px; }
                
                .progress-wrap { background: #e2e8f0; border-radius: 10px; height: 10px; overflow: hidden; margin-top: 6px; }
                .progress-fill { height: 100%; background: var(--color-primary); }
                
                @media print { .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .swot-box, .value-tag, .progress-wrap, .progress-fill, th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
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
                    <h2>Dirección Estratégica</h2>
                    <p>QMS | ISO/CAF</p>
                    <p>${esc(date)}</p>
                </div>
            </div>

            <div class="cover">
                <h1>Estrategia y Contexto Institucional</h1>
                <p>Análisis y Definición del Rumbo Institucional</p>
            </div>
            
            <div class="content">
                <h2 class="section-title">1. Misión, Visión y Valores</h2>
                <div class="card">
                    <h3 style="color: var(--color-primary); margin-bottom: 5px;">Misión</h3>
                    <p>${esc(mvm.mission || 'No definida')}</p>
                </div>
                <div class="card">
                    <h3 style="color: var(--color-primary); margin-bottom: 5px;">Visión</h3>
                    <p>${esc(mvm.vision || 'No definida')}</p>
                </div>
                <div style="margin-bottom:30px;">
                    <h3 class="sub-title">Valores Institucionales</h3>
                    <div class="values-list">
                        ${mvm.values.map(v => `<span class="value-tag">${esc(v)}</span>`).join('')}
                        ${mvm.values.length === 0 ? '<p>No definidos</p>' : ''}
                    </div>
                </div>

                <h2 class="section-title">2. Análisis FODA</h2>
                <div class="swot-grid">
                    <div class="swot-box s">
                        <h4 style="color:#16a34a;">Fortalezas</h4>
                        <ul>${swot.strengths.map(i => `<li>${esc(i.description)}</li>`).join('') || '<li>No hay datos</li>'}</ul>
                    </div>
                    <div class="swot-box w">
                        <h4 style="color:#dc2626;">Debilidades</h4>
                        <ul>${swot.weaknesses.map(i => `<li>${esc(i.description)}</li>`).join('') || '<li>No hay datos</li>'}</ul>
                    </div>
                    <div class="swot-box o">
                        <h4 style="color: var(--color-primary);">Oportunidades</h4>
                        <ul>${swot.opportunities.map(i => `<li>${esc(i.description)}</li>`).join('') || '<li>No hay datos</li>'}</ul>
                    </div>
                    <div class="swot-box t">
                        <h4 style="color:#ea580c;">Amenazas</h4>
                        <ul>${swot.threats.map(i => `<li>${esc(i.description)}</li>`).join('') || '<li>No hay datos</li>'}</ul>
                    </div>
                </div>

                <h2 class="section-title">3. Grupos de Interés</h2>
                <table>
                    <thead><tr><th>Grupo de Interés</th><th>Tipo</th><th>Necesidades</th><th>Expectativas</th></tr></thead>
                    <tbody>
                        ${stakeholders.map(s => `
                            <tr>
                                <td style="font-weight:700;">${esc(s.name)}</td>
                                <td>${esc(s.type)}</td>
                                <td>${esc(s.needs)}</td>
                                <td>${esc(s.expectations)}</td>
                            </tr>
                        `).join('')}
                        ${stakeholders.length === 0 ? '<tr><td colspan="4">No hay grupos registrados</td></tr>' : ''}
                    </tbody>
                </table>

                <h2 class="section-title">4. Organigrama Institucional</h2>
                ${safeOrganigramSrc ? `
                    <div class="card" style="padding:14px;">
                        <img src="${safeOrganigramSrc}"
                             alt="Organigrama Institucional"
                             style="width:100%; max-width:100%; border-radius:8px; border:1px solid #e2e8f0; display:block; object-fit:contain;" />
                    </div>
                ` : `
                    <div class="card">
                        <p>No se ha cargado un organigrama institucional.</p>
                    </div>
                `}

                <h2 class="section-title">5. Objetivos Estratégicos</h2>
                <table>
                    <thead><tr><th>Objetivo Estratégico</th><th>Estado</th><th>Progreso</th></tr></thead>
                    <tbody>
                        ${objectives.map(o => {
                            const safeProgress = Math.max(0, Math.min(100, Number(o.progress) || 0));
                            return `
                            <tr>
                                <td>
                                    <div style="font-weight:700;">${esc(o.title || o.description)}</div>
                                    <div style="font-size:0.82rem; color:#64748b; margin-top:4px;">${esc(o.description)}</div>
                                </td>
                                <td>${esc(o.status)}</td>
                                <td>
                                    <div style="display:flex; justify-content:space-between; font-size:0.8rem; font-weight:700;">
                                        <span></span><span>${safeProgress}%</span>
                                    </div>
                                    <div class="progress-wrap"><div class="progress-fill" style="width:${safeProgress}%"></div></div>
                                </td>
                            </tr>
                        `;
                        }).join('')}
                        ${objectives.length === 0 ? '<tr><td colspan="3">No hay objetivos registrados</td></tr>' : ''}
                    </tbody>
                </table>

                <h2 class="section-title">6. Indicadores de Calidad</h2>
                <table>
                    <thead><tr><th>Objetivo</th><th>Indicador</th><th>Meta</th><th>Valor Actual</th><th>Rendimiento</th><th>Frecuencia</th><th>Responsable</th></tr></thead>
                    <tbody>
                        ${objectives.flatMap(o => 
                            (o.qualityIndicators || []).map(ind => {
                                const t = parseFloat(ind.target) || 0;
                                const c = parseFloat(ind.current_value) || 0;
                                const perf = t > 0 ? (ind.direction === 'down' ? (c <= t ? 100 : Math.max(0, Math.round((t/c)*100))) : Math.min(100, Math.round((c/t)*100))) : 0;
                                const perfColor = perf >= 90 ? '#16a34a' : perf >= 60 ? '#ea580c' : '#dc2626';
                                const label = o.title || o.description || '';
                                return `
                                    <tr>
                                        <td style="font-weight:600;">${esc(label.substring(0, 50))}${label.length > 50 ? '...' : ''}</td>
                                        <td>${esc(ind.name)}</td>
                                        <td>${esc(ind.target)} ${esc(ind.unit)}</td>
                                        <td>${esc(ind.current_value)} ${esc(ind.unit)}</td>
                                        <td style="color:${perfColor}; font-weight:700;">${perf}%</td>
                                        <td>${esc(ind.frequency)}</td>
                                        <td>${esc(ind.responsible)}</td>
                                    </tr>
                                `;
                            })
                        ).join('')}
                        ${objectives.every(o => !o.qualityIndicators || o.qualityIndicators.length === 0) ? '<tr><td colspan="7">No hay indicadores registrados</td></tr>' : ''}
                    </tbody>
                </table>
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

    const renderOrganigram = () => (
        <div className="organigram-container animate-fade">
            <div className="organigram-card glass">
                <div className="organigram-header">
                    <div>
                        <h3>Organigrama Institucional</h3>
                        <p className="text-dim">Cargue una imagen PNG con la estructura organizacional del centro.</p>
                    </div>
                    {isAdmin && (
                        <div className="organigram-actions">
                            <button className="btn btn-primary" onClick={() => organigramInputRef.current?.click()} disabled={uploadingOrganigram}>
                                <Edit3 size={16} />
                                <span>{uploadingOrganigram ? 'Subiendo...' : settings?.organigram_image ? 'Editar Organigrama' : 'Subir Organigrama PNG'}</span>
                            </button>
                            {settings?.organigram_image && (
                                <button className="btn btn-outline danger-bg" onClick={archiveOrganigram}>
                                    <Archive size={16} />
                                    <span>Archivar</span>
                                </button>
                            )}
                            <input
                                type="file"
                                ref={organigramInputRef}
                                style={{ display: 'none' }}
                                accept="image/png"
                                onChange={handleOrganigramUpload}
                            />
                        </div>
                    )}
                </div>

                <div className="organigram-view flex-center">
                    {settings?.organigram_image ? (
                        <img src={settings.organigram_image} alt="Organigrama Institucional" className="organigram-img" />
                    ) : (
                        <div className="text-center">
                            <Users size={48} className="icon-dim" />
                            <p>No se ha subido un organigrama institucional.</p>
                            {isAdmin && <p className="subtext" style={{ fontSize: '0.8rem' }}>Use el boton superior para cargar una imagen PNG.</p>}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    const renderMVM = () => (
        <div className="mvm-container animate-fade">
            <div className="grid-cols">
                <div className="content-card glass">
                    <div className="card-header">
                        <div className="icon-box primary"><Target size={24} /></div>
                        <h3>Misión</h3>
                        {isAdmin && <button className="icon-btn-sm" onClick={() => openMVMEdit('mission')}><Edit3 size={18} /></button>}
                    </div>
                    <p className="card-text">{mvm.mission}</p>
                    <div className="iso-tag">ISO 9001: 4.1 / CAF: 1.1</div>
                </div>

                <div className="content-card glass">
                    <div className="card-header">
                        <div className="icon-box accent"><Eye size={24} /></div>
                        <h3>Visión</h3>
                        {isAdmin && <button className="icon-btn-sm" onClick={() => openMVMEdit('vision')}><Edit3 size={18} /></button>}
                    </div>
                    <p className="card-text">{mvm.vision}</p>
                    <div className="iso-tag">ISO 9001: 4.1 / CAF: 1.1</div>
                </div>
            </div>

            <div className="content-card glass mt-large">
                <div className="card-header">
                    <div className="icon-box success"><Heart size={24} /></div>
                    <h3>Valores Institucionales</h3>
                    {isAdmin && <button className="icon-btn-sm" onClick={() => openMVMEdit('values')}><Plus size={18} /></button>}
                </div>
                <div className="values-grid">
                    {mvm.values.map((value, idx) => (
                        <div key={idx} className="value-tag">
                            <span>{value}</span>
                            {isAdmin && <button className="icon-btn-sm danger delete-val" onClick={() => deleteValue(idx)}><Archive size={14} /></button>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );

    const renderSWOT = () => (
        <div className="swot-container animate-fade">
            <div className="swot-grid">
                {[
                    { id: 'strengths', title: 'Fortalezas', label: 'Interno +', class: 'strength' },
                    { id: 'weaknesses', title: 'Debilidades', label: 'Interno -', class: 'weakness' },
                    { id: 'opportunities', title: 'Oportunidades', label: 'Externo +', class: 'opportunity' },
                    { id: 'threats', title: 'Amenazas', label: 'Externo -', class: 'threat' }
                ].map(cat => (
                    <div key={cat.id} className={`swot-box ${cat.class} glass`}>
                        <div className="swot-header">
                            <div className="header-left">
                                <h4>{cat.title}</h4>
                                <span className="swot-label glass">{cat.label}</span>
                            </div>
                            {isAdmin && <button className="icon-btn-sm" onClick={() => openSWOTModal(cat.id)}><Plus size={18} /></button>}
                        </div>
                        <ul>
                            {swot[cat.id].map((item, i) => (
                                <li key={i}>
                                    <span>{item.description}</span>
                                    <div className="li-actions">
                                        {isAdmin && (
                                            <>
                                                <button className="icon-btn-sm" onClick={() => openSWOTModal(cat.id, i)}><Edit3 size={14} /></button>
                                                <button className="icon-btn-sm danger" onClick={() => deleteSWOTItem(cat.id, i)}><Archive size={14} /></button>
                                            </>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );

    const renderStakeholders = () => (
        <div className="stakeholders-container animate-fade">
            <div className="table-actions mb-medium">
                {isAdmin && (
                    <button className="btn btn-primary" onClick={() => openStakeModal()}>
                        <Plus size={18} />
                        <span>Añadir Parte Interesada</span>
                    </button>
                )}
            </div>
            <div className="table-wrapper glass">
                <table className="stake-table">
                    <thead>
                        <tr>
                            <th>Grupo de Interés</th>
                            <th>Tipo</th>
                            <th>Necesidades</th>
                            <th>Expectativas</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {stakeholders.map((person, idx) => (
                            <tr key={person.id}>
                                <td className="stake-name">{person.name}</td>
                                <td>
                                    <span className={`type-tag ${person.type.toLowerCase()}`}>
                                        {person.type}
                                    </span>
                                </td>
                                <td>{person.needs}</td>
                                <td>{person.expectations}</td>
                                <td>
                                    <div className="flex-actions">
                                        {isAdmin && (
                                            <>
                                                <button className="icon-btn-sm" onClick={() => openStakeModal(idx)}><Edit3 size={16} /></button>
                                                <button className="icon-btn-sm danger" onClick={() => deleteStakeholder(idx)}><Archive size={16} /></button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <style jsx>{`
                .stake-table { width: 100%; border-collapse: collapse; text-align: left; }
                .stake-table th { padding: 1.2rem; background: var(--color-panel); color: var(--color-text-dim); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1px; }
                .stake-table td { padding: 1.2rem; border-bottom: 1px solid var(--color-panel-light); font-size: 0.85rem; }
                .stake-name { font-weight: 700; color: var(--color-primary); }
                
                .type-tag { font-size: 0.65rem; font-weight: 800; padding: 0.2rem 0.5rem; border-radius: 4px; text-transform: uppercase; }
                .type-tag.interno { background: rgba(16, 185, 129, 0.1); color: var(--color-success); border: 1px solid var(--color-success); }
                .type-tag.externo { background: rgba(56, 189, 248, 0.1); color: var(--color-accent); border: 1px solid var(--color-accent); }
                
                .mb-medium { margin-bottom: 1.5rem; }
            `}</style>
        </div>
    );

    return (
        <div className="strategy-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h1 className="module-header-title">Estrategia y Contexto</h1>
                    <p className="module-header-subtitle">Definición de la dirección estratégica y análisis del entorno institucional.</p>
                </div>
                <button className="btn btn-primary print-hide" onClick={generateReport}>
                    <FileText size={18} />
                    <span>Generar Reporte</span>
                </button>
            </header>

            <div className="tabs-container">
                <button className={`tab-btn ${activeTab === 'filosofia' ? 'active' : ''}`} onClick={() => setActiveTab('filosofia')}>
                    <Target size={18} />
                    Filosofía Institucional
                </button>
                <button className={`tab-btn ${activeTab === 'contexto' ? 'active' : ''}`} onClick={() => setActiveTab('contexto')}>
                    <AlertCircle size={18} />
                    Análisis de Contexto
                </button>
                <button className={`tab-btn ${activeTab === 'partes' ? 'active' : ''}`} onClick={() => setActiveTab('partes')}>
                    <Users size={18} />
                    Grupos de Interés
                </button>
                <button className={`tab-btn ${activeTab === 'objetivos' ? 'active' : ''}`} onClick={() => setActiveTab('objetivos')}>
                    <Flag size={18} />
                    Objetivos Estratégicos
                </button>
            </div>

            <div className="tab-content">
                <div className={`tab-pane ${activeTab === 'filosofia' ? 'active' : ''}`}>
                    {renderMVM()}
                    <div style={{ marginTop: '2rem' }}>
                      <h2 className="section-title">Organigrama Institucional</h2>
                      {renderOrganigram()}
                    </div>
                </div>
                <div className={`tab-pane ${activeTab === 'contexto' ? 'active' : ''}`}>
                    {renderSWOT()}
                </div>
                <div className={`tab-pane ${activeTab === 'partes' ? 'active' : ''}`}>
                    {renderStakeholders()}
                </div>
                <div className={`tab-pane ${activeTab === 'objetivos' ? 'active' : ''}`}>
                    <div className="objectives-container animate-fade">
                        <div className="table-actions mb-medium">
                            {isAdmin && (
                                <button className="btn btn-primary" onClick={() => openObjModal()}>
                                    <Plus size={18} />
                                    <span>Añadir Objetivo Estratégico</span>
                                </button>
                            )}
                        </div>
                        <div className="objectives-grid">
                            {objectives.map((obj, idx) => (
                                <div key={obj.id} className="objective-card glass">
                                    <div className="obj-header">
                                        <div className="obj-title-wrap">
                                            <h4 className="obj-title">{obj.title || obj.description}</h4>
                                            <p className="obj-description">{obj.description}</p>
                                        </div>
                                        <div className="obj-actions">
                                            {isAdmin && (
                                                <>
                                                    <button className="icon-btn-sm" onClick={() => openObjModal(idx)}><Edit3 size={16} /></button>
                                                    <button className="icon-btn-sm" title="Archivar" onClick={() => archiveObjective(obj)}>
                                                        <Archive size={16} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <div className="obj-body">
                                        <div className="obj-meta">
                                            <span className={`type-tag status-badge ${obj.status === 'Logrado' ? 'interno' : obj.status === 'Retrasado' ? 'externo' : 'warning-bg'}`}>
                                                {obj.status}
                                            </span>
                                        </div>
                                        {(obj.source || obj.updated_at) && (
                                            <div className="obj-source mt-small" style={{ fontSize: '0.8rem', color: 'var(--color-text-dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                <FileText size={12} />
                                                <span>
                                                    {obj.source ? <>Fuente: <strong>{obj.source}</strong> - </> : ''}
                                                    <span style={{ opacity: 0.6 }}>Actualizado {obj.updated_at ? `el ${new Date(obj.updated_at).toLocaleDateString()}` : ''} {obj.updated_by ? `por ${obj.updated_by}` : ''}</span>
                                                </span>
                                            </div>
                                        )}
                                        <div className="progress-cell mt-small">
                                            <div className="progress-bar">
                                                <div className="progress-fill" style={{ width: `${obj.progress}%` }}></div>
                                            </div>
                                            <span className="progress-text">{obj.progress}%</span>
                                        </div>

                                        {/* Quality Indicators Summary */}
                                        <div className="mt-small">
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)', fontWeight: '600' }}>
                                                    {obj.qualityIndicators?.length || 0} Indicadores de Calidad
                                                </span>
                                                {isAdmin && (
                                                    <button 
                                                        className="btn-add-indicator" 
                                                        onClick={() => openQualIndModal(obj)}
                                                        title="Gestionar indicadores de calidad"
                                                    >
                                                        <BarChart2 size={14} />
                                                        Gestionar
                                                    </button>
                                                )}
                                            </div>
                                            
                                            {/* Indicators Preview */}
                                            {obj.qualityIndicators && obj.qualityIndicators.length > 0 && (
                                                <div className="qual-inds-list">
                                                    {obj.qualityIndicators.slice(0, 2).map(ind => {
                                                        const t = parseFloat(ind.target) || 0;
                                                        const c = parseFloat(ind.current_value) || 0;
                                                        const perf = t > 0 ? (ind.direction === 'down' ? (c <= t ? 100 : Math.max(0, Math.round((t/c)*100))) : Math.min(100, Math.round((c/t)*100))) : 0;
                                                        const perfColor = perf >= 90 ? '#059669' : perf >= 60 ? '#d97706' : '#dc2626';
                                                        return (
                                                            <div key={ind.id} className="qual-ind-row">
                                                                <div className="qual-ind-info">
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                        <span className="qual-ind-name">{ind.name}</span>
                                                                        <span className="qual-ind-vals">{c} / {t} {ind.unit}</span>
                                                                    </div>
                                                                    {ind.updated_at && (
                                                                        <span className="ind-traceability" style={{ marginTop: 0 }}>{ind.updated_at} {ind.updated_by ? `· ${ind.updated_by}` : ''}</span>
                                                                    )}
                                                                </div>
                                                                <div className="qual-ind-right">
                                                                    <span style={{ fontSize: '0.75rem', fontWeight: '700', color: perfColor }}>{perf}%</span>
                                                                    {ind.direction === 'up' ? <TrendingUp size={12} color={perfColor} /> : <TrendingDown size={12} color={perfColor} />}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {obj.qualityIndicators.length > 2 && (
                                                        <div style={{ fontSize: '0.7rem', color: 'var(--color-text-dim)', textAlign: 'center', padding: '0.25rem' }}>
                                                            +{obj.qualityIndicators.length - 2} más...
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals */}
            <Modal
                isOpen={mvmModal.isOpen}
                onClose={() => setMvmModal({ ...mvmModal, isOpen: false })}
                title={`Editar ${mvmModal.type}`}
            >
                <div className="form-group">
                    <label>{mvmModal.type}</label>
                    {mvmModal.field === 'values' ? (
                        <input
                            type="text"
                            placeholder="Añadir nuevo valor..."
                            value={mvmModal.value}
                            onChange={(e) => setMvmModal({ ...mvmModal, value: e.target.value })}
                        />
                    ) : (
                        <textarea
                            value={mvmModal.value}
                            onChange={(e) => setMvmModal({ ...mvmModal, value: e.target.value })}
                        />
                    )}
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setMvmModal({ ...mvmModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveMVM}>Guardar Cambios</button>
                </div>
            </Modal >

            <Modal
                isOpen={swotModal.isOpen}
                onClose={() => setSwotModal({ ...swotModal, isOpen: false })}
                title={swotModal.index === -1 ? `Añadir ${swotModal.category}` : `Editar ${swotModal.category}`}
            >
                <div className="form-group">
                    <label>Descripción</label>
                    <textarea
                        value={swotModal.value}
                        onChange={(e) => setSwotModal({ ...swotModal, value: e.target.value })}
                        placeholder="Ingrese la descripción..."
                    />
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setSwotModal({ ...swotModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveSWOT}>Guardar</button>
                </div>
            </Modal>

            <Modal
                isOpen={stakeModal.isOpen}
                onClose={() => setStakeModal({ ...stakeModal, isOpen: false })}
                title={stakeModal.index === -1 ? 'Añadir Parte Interesada' : 'Editar Parte Interesada'}
            >
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Nombre del Grupo</label>
                        <input
                            type="text"
                            placeholder="Ej: Estudiantes..."
                            value={stakeModal.data.name}
                            onChange={(e) => setStakeModal({ ...stakeModal, data: { ...stakeModal.data, name: e.target.value } })}
                        />
                    </div>
                    <div className="form-group">
                        <label>Tipo</label>
                        <select
                            value={stakeModal.data.type}
                            onChange={(e) => setStakeModal({ ...stakeModal, data: { ...stakeModal.data, type: e.target.value } })}
                        >
                            <option value="Interno">Interno</option>
                            <option value="Externo">Externo</option>
                        </select>
                    </div>
                </div>
                <div className="form-group">
                    <label>Necesidades</label>
                    <textarea
                        placeholder="¿Qué necesitan?"
                        value={stakeModal.data.needs}
                        onChange={(e) => setStakeModal({ ...stakeModal, data: { ...stakeModal.data, needs: e.target.value } })}
                    />
                </div>
                <div className="form-group">
                    <label>Expectativas</label>
                    <textarea
                        placeholder="¿Qué esperan?"
                        value={stakeModal.data.expectations}
                        onChange={(e) => setStakeModal({ ...stakeModal, data: { ...stakeModal.data, expectations: e.target.value } })}
                    />
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setStakeModal({ ...stakeModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveStakeholder}>Guardar</button>
                </div>
            </Modal>

            <Modal
                isOpen={objModal.isOpen}
                onClose={() => setObjModal({ ...objModal, isOpen: false })}
                title={objModal.index === -1 ? 'Añadir Objetivo' : 'Editar Objetivo'}
            >
                <div className="form-group">
                    <label>Nombre del Objetivo Estratégico</label>
                    <input
                        type="text"
                        placeholder="Ej: Fortalecimiento del Rendimiento Académico"
                        value={objModal.data.title}
                        onChange={(e) => setObjModal({ ...objModal, data: { ...objModal.data, title: e.target.value } })}
                    />
                </div>
                <div className="form-group">
                    <label>Definición del Objetivo Estratégico</label>
                    <textarea
                        placeholder="Describa formalmente el objetivo estratégico, su alcance y el resultado esperado..."
                        value={objModal.data.description}
                        onChange={(e) => setObjModal({ ...objModal, data: { ...objModal.data, description: e.target.value } })}
                    />
                </div>
                <div className="form-group">
                    <label>Estado</label>
                    <select
                        value={objModal.data.status}
                        onChange={(e) => setObjModal({ ...objModal, data: { ...objModal.data, status: e.target.value } })}
                    >
                        <option value="En curso">En curso</option>
                        <option value="Logrado">Logrado</option>
                        <option value="Retrasado">Retrasado</option>
                    </select>
                </div>
                <div className="form-group">
                    <label>Fuente del Dato (Trazabilidad)</label>
                    <small style={{ display: 'block', color: 'var(--color-text-dim)', marginBottom: '0.5rem' }}>
                        Seleccione un documento existente o escriba la fuente manualmente.
                    </small>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select
                            style={{ flex: 1 }}
                            value={docs.some(d => d.name === objModal.data.source) ? objModal.data.source : ''}
                            onChange={(e) => {
                                if (e.target.value) {
                                    setObjModal({ ...objModal, data: { ...objModal.data, source: e.target.value } });
                                }
                            }}
                        >
                            <option value="">-- Seleccionar de Documentos --</option>
                            {docs.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                        </select>
                        <input
                            type="text"
                            className="drive-url-manual"
                            style={{ flex: 1 }}
                            placeholder="O ingrese fuente manual"
                            value={objModal.data.source}
                            onChange={(e) => setObjModal({ ...objModal, data: { ...objModal.data, source: e.target.value } })}
                        />
                    </div>
                </div>
                <div style={{ background: 'rgba(139,92,246,0.07)', border: '1px solid rgba(139,92,246,0.2)', borderRadius: '8px', padding: '0.8rem 1rem', fontSize: '0.82rem', color: 'var(--color-text-dim)' }}>
                    <BarChart2 size={14} style={{ display: 'inline', marginRight: '6px', color: '#7c3aed' }} />
                    El <strong>progreso</strong> de este objetivo se calcula automáticamente desde sus <strong>Indicadores de Calidad</strong>.
                    Añádalos desde la tarjeta del objetivo.
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setObjModal({ ...objModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveObjective}>Guardar</button>
                </div>
            </Modal>

            {/* Quality Indicators Modal */}
            <Modal
                isOpen={qualIndModal.isOpen}
                onClose={() => setQualIndModal({ isOpen: false, objectiveId: null, objectiveName: '', editData: null })}
                title={`Indicadores de Calidad`}
            >
                <div style={{ marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Objetivo: </span>
                    <strong style={{ fontSize: '0.88rem', color: 'var(--color-primary)' }}>{qualIndModal.objectiveName}</strong>
                </div>

                {/* Form to add/edit */}
                <div style={{ background: 'var(--color-panel)', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
                    <h5 style={{ margin: '0 0 0.8rem', fontSize: '0.85rem', fontWeight: '700', color: '#007AFF' }}>
                        {qualIndModal.editData ? '✏️ Editar Indicador' : '➕ Nuevo Indicador'}
                    </h5>
                    <div className="grid-cols">
                        <div className="form-group">
                            <label>Nombre del Indicador</label>
                            <input type="text" placeholder="Ej: Tasa de Retención" value={qualIndForm.name}
                                onChange={e => setQualIndForm(f => ({...f, name: e.target.value}))} />
                            {qualIndErrors.name && <span className="error-text">{qualIndErrors.name}</span>}
                        </div>
                        <div className="form-group">
                            <label>Unidad</label>
                            <input type="text" placeholder="%, pts, h/año..." value={qualIndForm.unit}
                                onChange={e => setQualIndForm(f => ({...f, unit: e.target.value}))} />
                        </div>
                    </div>
                    <div className="grid-cols" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                        <div className="form-group">
                            <label>Meta</label>
                            <input type="number" placeholder="100" value={qualIndForm.target}
                                onChange={e => setQualIndForm(f => ({...f, target: e.target.value}))} />
                            {qualIndErrors.target && <span className="error-text">{qualIndErrors.target}</span>}
                        </div>
                        <div className="form-group">
                            <label>Valor Actual</label>
                            <input type="number" placeholder="0" value={qualIndForm.current_value}
                                onChange={e => setQualIndForm(f => ({...f, current_value: e.target.value}))} />
                            {qualIndErrors.current_value && <span className="error-text">{qualIndErrors.current_value}</span>}
                        </div>
                        <div className="form-group">
                            <label>Dirección</label>
                            <select value={qualIndForm.direction}
                                onChange={e => setQualIndForm(f => ({...f, direction: e.target.value}))}>
                                <option value="up">↑ Mayor es mejor</option>
                                <option value="down">↓ Menor es mejor</option>
                            </select>
                        </div>
                    </div>
                    <div className="grid-cols">
                        <div className="form-group">
                            <label>Frecuencia</label>
                            <select value={qualIndForm.frequency}
                                onChange={e => setQualIndForm(f => ({...f, frequency: e.target.value}))}>
                                <option>Mensual</option>
                                <option>Bimestral</option>
                                <option>Trimestral</option>
                                <option>Semestral</option>
                                <option>Anual</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Responsable</label>
                            <input type="text" placeholder="Área o persona" value={qualIndForm.responsible}
                                onChange={e => setQualIndForm(f => ({...f, responsible: e.target.value}))} />
                        </div>
                    </div>
                    <div className="form-group">
                        <label>Notas</label>
                        <input type="text" placeholder="Observaciones opcionales" value={qualIndForm.notes}
                            onChange={e => setQualIndForm(f => ({...f, notes: e.target.value}))} />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        {qualIndModal.editData && (
                            <button className="btn btn-outline" onClick={() => { setQualIndModal(p => ({...p, editData: null})); setQualIndForm({ name: '', unit: '%', target: '', current_value: '', direction: 'up', frequency: 'Mensual', responsible: '', notes: '' }); }}>Cancelar Edición</button>
                        )}
                        <button className="btn btn-primary" style={{ background: '#007AFF', borderColor: '#007AFF' }} onClick={saveQualInd}>
                            {qualIndModal.editData ? 'Guardar Cambios' : 'Añadir Indicador'}
                        </button>
                    </div>
                </div>

                {/* Existing indicators for this objective */}
                {(() => {
                    const obj = objectives.find(o => o.id === qualIndModal.objectiveId);
                    const inds = obj?.qualityIndicators || [];
                    if (inds.length === 0) return <p style={{ fontSize: '0.85rem', color: 'var(--color-text-dim)', textAlign: 'center', padding: '1rem' }}>Aún no hay indicadores de calidad para este objetivo.</p>;
                    return (
                        <div>
                            <h5 style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--color-text-dim)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Indicadores Actuales</h5>
                            {inds.map(ind => {
                                const t = parseFloat(ind.target) || 0;
                                const c = parseFloat(ind.current_value) || 0;
                                const perf = t > 0 ? (ind.direction === 'down' ? (c <= t ? 100 : Math.max(0, Math.round((t/c)*100))) : Math.min(100, Math.round((c/t)*100))) : 0;
                                const perfColor = perf >= 90 ? '#059669' : perf >= 60 ? '#d97706' : '#dc2626';
                                return (
                                    <div key={ind.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.7rem 0.8rem', borderRadius: '8px', background: 'var(--color-surface)', marginBottom: '0.5rem', border: '1px solid var(--color-panel)' }}>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                                                <span style={{ fontWeight: '700', fontSize: '0.88rem' }}>{ind.name}</span>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)' }}>{c} / {t} {ind.unit}</span>
                                            </div>
                                            {ind.updated_at && (
                                                <div className="ind-traceability">Última actualización: {ind.updated_at} {ind.updated_by ? `por ${ind.updated_by}` : ''}</div>
                                            )}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                            <span style={{ fontSize: '0.8rem', fontWeight: '800', color: perfColor }}>{perf}%</span>
                                            <button className="icon-btn-sm" onClick={() => editQualInd(ind)}><Edit3 size={13}/></button>
                                            <button className="icon-btn-sm danger" onClick={() => deleteQualInd(ind)}><Trash2 size={13}/></button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    );
                })()}

                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setQualIndModal({ isOpen: false, objectiveId: null, objectiveName: '', editData: null })}>Cerrar</button>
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
        .page-header { margin-bottom: 2rem; }
        .tabs { 
            display: flex; 
            padding: 0.25rem; 
            border-radius: 12px; 
            background: #e5e7eb; 
            margin-bottom: 2rem; 
            width: fit-content; 
        }
        
        
        .mvm-container .grid-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
        .content-card { padding: 1.5rem; border-radius: var(--radius-md); }
        .card-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem; }
        .icon-box { width: 44px; height: 44px; border-radius: 10px; display: flex; align-items: center; justify-content: center; }
        .icon-box.primary { background: var(--color-panel-light); color: var(--color-primary); }
        .icon-box.accent { background: rgba(56, 189, 248, 0.1); color: var(--color-accent); }
        .icon-box.success { background: rgba(16, 185, 129, 0.1); color: var(--color-success); }
        .card-text { font-size: 1rem; color: var(--color-text); line-height: 1.6; }
        .iso-tag { font-size: 0.65rem; color: var(--color-text-dim); border-top: 1px solid rgba(0, 0, 0, 0.05); padding-top: 0.8rem; margin-top: 1rem; }
        
        .mt-large { margin-top: 2rem; }
        .values-grid { display: flex; flex-wrap: wrap; gap: 0.8rem; margin-top: 1rem; }
        .value-tag { background: var(--color-surface); border: 1px solid var(--color-panel-light); padding: 0.5rem 1rem; border-radius: 30px; display: flex; align-items: center; gap: 0.8rem; font-size: 0.85rem; font-weight: 600; transition: var(--transition); }
        .delete-val { opacity: 0; }
        .value-tag:hover .delete-val { opacity: 1; }

        .swot-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
        .swot-box { padding: 1.5rem; border-radius: var(--radius-md); border-left: 4px solid var(--color-panel-light); background: var(--color-surface); box-shadow: var(--shadow-sm); }
        .swot-box.strength { border-left-color: var(--color-success); }
        .swot-box.weakness { border-left-color: var(--color-danger); }
        .swot-box.opportunity { border-left-color: var(--color-accent); }
        .swot-box.threat { border-left-color: var(--color-warning); }
        .swot-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
        .swot-label { font-size: 0.6rem; text-transform: uppercase; background: rgba(0, 0, 0, 0.05); padding: 0.2rem 0.5rem; border-radius: 4px; color: var(--color-text-dim); }
        ul { list-style: none; padding: 0; }
        li { padding: 0.5rem 0.8rem; font-size: 0.85rem; display: flex; justify-content: space-between; border-radius: 6px; }
        li:hover { background: rgba(0, 0, 0, 0.02); }
        .li-actions { display: flex; gap: 0.2rem; opacity: 0; }
        li:hover .li-actions { opacity: 1; }
        
        .flex-actions { display: flex; gap: 0.5rem; }
        .danger-bg { background: rgba(239, 68, 68, 0.1) !important; color: var(--color-danger) !important; border-color: var(--color-danger) !important; }
        .warning-bg { background: rgba(245, 158, 11, 0.1) !important; color: var(--color-warning) !important; border-color: var(--color-warning) !important; }
        
        .progress-cell { display: flex; align-items: center; gap: 0.8rem; }
        .progress-bar { flex: 1; height: 6px; background: var(--color-panel); border-radius: 4px; overflow: hidden; }
        .progress-fill { height: 100%; background: var(--color-primary); border-radius: 4px; transition: width 0.3s ease; }
        .progress-text { font-size: 0.75rem; font-weight: 700; width: 35px; text-align: right; }

        .objectives-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.5rem; }
        .objective-card { padding: 1.5rem; border-radius: var(--radius-md); display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; border-left: 4px solid var(--color-primary); transition: var(--transition); }
        .objective-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); border-color: var(--color-accent); }
        .obj-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 0.5rem; }
        .obj-title-wrap { flex: 1; min-width: 0; }
        .obj-title { font-size: 1.05rem; font-weight: 600; color: var(--color-text); line-height: 1.4; margin: 0; }
        .obj-description { margin: 0.45rem 0 0; font-size: 0.84rem; line-height: 1.5; color: var(--color-text-dim); }
        .obj-actions { display: flex; gap: 0.2rem; }
        .obj-meta { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 1rem; }
        .status-badge { font-size: 0.7rem; padding: 0.3rem 0.6rem; border-radius: 20px; font-weight: 700; }
        .quality-badge { font-size: 0.65rem; font-weight: 800; padding: 0.25rem 0.6rem; border-radius: 20px; background: rgba(0, 122, 255, 0.08); color: #007AFF; border: 1px solid rgba(0, 122, 255, 0.15); }
        .mt-small { margin-top: 0.8rem; }

        /* Quality Indicator rows inside objective card */
        .qual-inds-list { display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.8rem; }
        .qual-ind-row { display: flex; justify-content: space-between; align-items: center; padding: 0.45rem 0.7rem; background: rgba(0, 122, 255, 0.04); border: 1px solid rgba(0, 122, 255, 0.1); border-radius: 8px; }
        .qual-ind-info { display: flex; flex-direction: column; gap: 0.1rem; }
        .qual-ind-name { font-size: 0.8rem; font-weight: 600; color: var(--color-text); }
        .qual-ind-vals { font-size: 0.72rem; color: var(--color-text-dim); }
        .qual-ind-right { display: flex; align-items: center; gap: 0.3rem; }

        .ind-traceability { font-size: 0.6rem; color: var(--color-text-dim); margin-top: 0.3rem; display: block; }

        .btn-add-indicator { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.8rem; background: rgba(0, 122, 255, 0.06); border: 1px dashed rgba(0, 122, 255, 0.2); color: #007AFF; font-size: 0.78rem; font-weight: 700; padding: 0.5rem 0.9rem; border-radius: 8px; cursor: pointer; width: 100%; justify-content: center; transition: background 0.2s; }
        .btn-add-indicator:hover { background: rgba(0, 122, 255, 0.12); }

        .error-text { font-size: 0.75rem; color: var(--color-danger); margin-top: 0.25rem; display: block; }
        .organigram-container { margin-top: 0.5rem; }
        .organigram-card { padding: 1.5rem; border-radius: var(--radius-md); }
        .organigram-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1.5rem; }
        .organigram-actions { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
        .organigram-view {
          min-height: 420px;
          border: 2px dashed rgba(0, 0, 0, 0.06);
          border-radius: var(--radius-sm);
          padding: 1rem;
        }
        .organigram-img {
          max-width: 100%;
          height: auto;
          border-radius: 6px;
          box-shadow: var(--shadow-sm);
        }

      `}</style>
        </div >
    );
};

export default Strategy;
