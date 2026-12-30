import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
    Building2, MapPin, Phone, Mail, Globe, ShieldCheck, Save, School, FileBadge, CheckCircle2,
    Users as UsersIcon, UserPlus, Shield, MoreVertical, Search, Clock, Archive, Trash2, Edit3, X,
    History, User, Database, AlertCircle, RotateCcw, Target, Workflow, ShieldAlert, Wrench, Share2
} from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { escapeHtml, getSafeHttpUrl } from '../utils/sanitize';
import '../styles/Settings.css';
import '../styles/AuditLog.css';

const Settings = () => {
    const { isAdmin, logAction, logs, user } = useAuth();
    const socket = useSocket();
    const location = useLocation();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('profile'); // profile | users | archived | backup
    
    // --- Backup & Restore State ---
    const [restoreModalOpen, setRestoreModalOpen] = useState(false);
    const [restoreAuthName, setRestoreAuthName] = useState('');
    const [restoreFile, setRestoreFile] = useState(null);
    const [isRestoring, setIsRestoring] = useState(false);
    const fileInputRef = useRef(null);

    // --- Profile State ---
    const [schoolData, setSchoolData] = useState({
        name: '', address: '', phone: '', email: '', website: '',
        type: 'Público', levels: [], rnc: '', director: '', regional: '', district: '',
        history: '', staffCount: '',
        maleInitial: '', femaleInitial: '', malePrimary: '', femalePrimary: '', maleSecondary: '', femaleSecondary: '',
        studentsCount: '',
        prevYear: '', promoted: '', reproved: '', dropout: '',
        legal_provisions: '', service_catalog: '', teachersCount: '', adminCount: '', supportCount: '', qms_scope: ''
    });
    const [isSaved, setIsSaved] = useState(false);
    const [loadingSettings, setLoadingSettings] = useState(true);
    const [settingsError, setSettingsError] = useState(null);

    // --- Users State ---
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('Todos');
    const [users, setUsers] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [userModal, setUserModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: null, name: '', role: '', email: '', password: '', status: 'Activo', initials: '', type: 'Personal Apoyo' }
    });

    const [restoreMessage, setRestoreMessage] = useState(null);

    const [archivedItems, setArchivedItems] = useState([]);
    const [loadingArchived, setLoadingArchived] = useState(false);
    const [archivedSearch, setArchivedSearch] = useState('');
    const [archivedFilter, setArchivedFilter] = useState('Todos');

    // --- Ngrok State ---
    const [ngrokStatus, setNgrokStatus] = useState({ isRunning: false, url: null });
    const [isNgrokLoading, setIsNgrokLoading] = useState(false);
    const [localShareUrl, setLocalShareUrl] = useState(null);

    // --- Confirm Dialog State ---
    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        isDestructive: false,
        onConfirm: () => {}
    });

    useEffect(() => {
        fetchSettings();
        fetchUsers();
        if (isAdmin) {
            fetchArchivedRecords();
            fetchShareStatus();
        }

        if (socket) {
            const handleUpdate = (data) => {
                if (
                    data.module === 'Settings' ||
                    data.module === 'Gestión de Usuarios' ||
                    data.module === 'All' ||
                    data.module === 'Objetivos Estratégicos' ||
                    data.module === 'Procesos' ||
                    data.module === 'Documentos' ||
                    data.module === 'trainings' ||
                    data.module === 'improvements' ||
                    data.module === 'risks'
                ) {
                    console.log('[WS] Datos de Configuración actualizados');
                    fetchSettings();
                    fetchUsers();
                    if (isAdmin) fetchArchivedRecords();
                }
            };
            socket.on('DATA_UPDATED', handleUpdate);
            return () => socket.off('DATA_UPDATED', handleUpdate);
        }
    }, [socket, isAdmin]);

    useEffect(() => {
        if (location.state?.editProfile && location.state?.userId && !loadingUsers) {
            setActiveTab('users');
            openEditUser(location.state.userId);
            // Clear the state so it doesn't reopen on refresh
            navigate(location.pathname, { replace: true, state: {} });
        } else if (location.state?.openShare) {
            setActiveTab('share');
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location.state, loadingUsers, navigate]);

    // --- Profile Logic ---
    const fetchSettings = async () => {
        setLoadingSettings(true);
        setSettingsError(null);
        try {
            const res = await fetch('/api/settings');
            if (res.ok) {
                const data = await res.json();
                if (data && data.name) setSchoolData(data);
            } else {
                setSettingsError('Error al cargar la configuración del centro.');
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
            setSettingsError('Error de conexión al cargar la configuración.');
        }
        finally { setLoadingSettings(false); }
    };

    const handleProfileSubmit = async (e) => {
        e.preventDefault();
        if (!isAdmin) return;
        try {
            const res = await fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(schoolData)
            });
            if (res.ok) {
                setIsSaved(true);
                logAction('Configuración', 'Edición', 'Actualización de datos generales del centro');
                setTimeout(() => setIsSaved(false), 3000);
                setSchoolData(prev => ({ ...prev, ngrok_token: '' }));
                await fetchSettings();
            }
        } catch (error) { console.error('Error saving settings:', error); }
    };

    const handleProfileChange = (e) => {
        const { name, value } = e.target;
        
        // Update state
        setSchoolData(prev => {
            const updated = { ...prev, [name]: value };
            
            // Calculate totals dynamically based ONLY on selected levels
            const activeLevels = updated.levels || [];
            let count = 0;
            if (activeLevels.includes('Inicial')) {
                count += (parseInt(updated.maleInitial || 0) + parseInt(updated.femaleInitial || 0));
            }
            if (activeLevels.includes('Primaria')) {
                count += (parseInt(updated.malePrimary || 0) + parseInt(updated.femalePrimary || 0));
            }
            if (activeLevels.includes('Secundaria')) {
                count += (parseInt(updated.maleSecondary || 0) + parseInt(updated.femaleSecondary || 0));
            }
            updated.studentsCount = count;
            
            return updated;
        });
    };

    const handleEfficiencyChange = (e) => {
        const { name, value } = e.target;
        const val = parseInt(value) || 0;
        
        setSchoolData(prev => {
            const updated = { ...prev, [name]: val };
            const sum = (updated.promoted || 0) + (updated.reproved || 0) + (updated.dropout || 0);
            
            if (sum > 100) {
                // Keep the change but reset the field that exceeded if needed, or just let user know?
                // The user request is: "Controla que los tres campos... no den como resultado mas de 100%".
                // I will clamp/limit the change or just warn. I'll just cap it to stay at 100.
                const excess = sum - 100;
                updated[name] = Math.max(0, val - excess);
            }
            return updated;
        });
    };

    const handleLevelChange = (level) => {
        setSchoolData(prev => {
            const activeLevels = prev.levels.includes(level) 
                ? prev.levels.filter(l => l !== level) 
                : [...prev.levels, level];
                
            let count = 0;
            if (activeLevels.includes('Inicial')) {
                count += (parseInt(prev.maleInitial || 0) + parseInt(prev.femaleInitial || 0));
            }
            if (activeLevels.includes('Primaria')) {
                count += (parseInt(prev.malePrimary || 0) + parseInt(prev.femalePrimary || 0));
            }
            if (activeLevels.includes('Secundaria')) {
                count += (parseInt(prev.maleSecondary || 0) + parseInt(prev.femaleSecondary || 0));
            }
            
            return {
                ...prev,
                levels: activeLevels,
                studentsCount: count
            };
        });
    };

    // --- Ngrok Logic ---
    const fetchShareStatus = async () => {
        try {
            const res = await fetch('/api/ngrok/status');
            if (res.ok) {
                const data = await res.json();
                setNgrokStatus({ isRunning: data.isRunning, url: data.url });
            }
            
            const localRes = await fetch('/api/network/ip');
            if (localRes.ok) {
                const localData = await localRes.json();
                if (localData.url) {
                    setLocalShareUrl(localData.url);
                }
            }
        } catch (error) {
            console.error('Error fetching share status:', error);
        }
    };

    const toggleNgrok = async () => {
        if (!isAdmin) return;
        setIsNgrokLoading(true);
        try {
            const endpoint = ngrokStatus.isRunning ? '/api/ngrok/stop' : '/api/ngrok/start';
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json();
            if (res.ok) {
                setNgrokStatus({ isRunning: data.isRunning, url: data.url });
            } else {
                setConfirmDialog({
                    isOpen: true,
                    title: 'Error de Ngrok',
                    message: data.error + (data.details ? `\nDetalles: ${data.details}` : ''),
                    type: 'alert',
                    isDestructive: false,
                    onConfirm: () => {}
                });
            }
        } catch (error) {
            console.error('Error toggling ngrok:', error);
            setConfirmDialog({
                isOpen: true,
                title: 'Error de Red',
                message: 'Error de red al intentar usar ngrok.',
                type: 'alert',
                isDestructive: false,
                onConfirm: () => {}
            });
        } finally {
            setIsNgrokLoading(false);
        }
    };

    // --- Users Logic ---
    const fetchUsers = async () => {
        setLoadingUsers(true);
        try {
            const response = await fetch('/api/users');
            if (response.ok) {
                const data = await response.json();
                setUsers(data);
            }
        } catch (error) { console.error('Error fetching users:', error); }
        finally { setLoadingUsers(false); }
    };

    const getInitials = (name) => {
        if (!name) return '';
        return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    };

    const openAddUser = () => {
        setUserModal({
            isOpen: true, index: -1,
            data: { id: null, name: '', role: '', email: '', password: '', status: 'Activo', initials: '', type: 'Personal Apoyo' }
        });
    };

    const openEditUser = (id) => {
        const u = users.find(u => u.id === id);
        if (u) setUserModal({ isOpen: true, index: u.id, data: { ...u, password: '' } });
    };

    const saveUser = async () => {
        const { id, name, email, role, type, status, password } = userModal.data;
        if (!name || !email || !role) return;

        const userData = { name, email, role, type, status, initials: getInitials(name) };
        if (password) userData.password = password;

        try {
            const url = id ? `/api/users/${id}` : '/api/users';
            const method = id ? 'PUT' : 'POST';
            const response = await fetch(url, {
                method, headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData)
            });

            if (response.ok) {
                const savedUser = await response.json();
                if (id) {
                    setUsers(users.map(u => u.id === id ? savedUser : u));
                    logAction('Gestión de Usuarios', 'Edición', `Usuario actualizado: ${name}`);
                } else {
                    setUsers(prev => [...prev, savedUser]);
                    logAction('Gestión de Usuarios', 'Creación', `Nuevo usuario registrado: ${name}`);
                }
                setUserModal({ ...userModal, isOpen: false });
            } else {
                const errData = await response.json();
                setConfirmDialog({
                    isOpen: true,
                    title: 'Error de Guardado',
                    message: `Error al guardar: ${errData.error || 'Desconocido'}`,
                    type: 'alert'
                });
            }
        } catch (error) {
            console.error('Save error:', error);
            setConfirmDialog({
                isOpen: true,
                title: 'Error de Conexión',
                message: 'Error de conexión al servidor.',
                type: 'alert'
            });
        }
    };

    const archiveUser = (id, name) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de archivar al usuario "${name}"? El acceso será revocado pero los registros históricos se conservarán.`,
            type: 'confirm',
            isDestructive: false,
            onConfirm: async () => {
                try {
                    const response = await fetch(`/api/users/${id}/archive`, { method: 'POST' });
                    if (response.ok) {
                        setUsers(users.filter(u => u.id !== id));
                        logAction('Gestión de Usuarios', 'Archivado', `Usuario archivado: ${name}`);
                    } else {
                        setConfirmDialog({
                            isOpen: true,
                            title: 'Error',
                            message: 'Error al archivar usuario.',
                            type: 'alert'
                        });
                    }
                } catch (error) {
                    console.error('Error archiving user:', error);
                }
            }
        });
    };

    const filteredUsers = users.filter(usr =>
        (activeFilter === 'Todos' || usr.type === activeFilter) &&
        (usr.name.toLowerCase().includes(searchTerm.toLowerCase()) || usr.email.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const archivedTypeMeta = {
        objective: { label: 'Objetivos', icon: Target, colorClass: 'text-primary' },
        indicator: { label: 'Indicadores', icon: Target, colorClass: 'text-accent' },
        process: { label: 'Procesos', icon: Workflow, colorClass: 'text-success' },
        improvement: { label: 'Mejoras', icon: Wrench, colorClass: 'text-warning' },
        risk: { label: 'Riesgos', icon: ShieldAlert, colorClass: 'text-error' },
        user: { label: 'Usuarios', icon: User, colorClass: 'text-primary' },
        document: { label: 'Documentos', icon: FileBadge, colorClass: 'text-accent' },
        folder: { label: 'Carpetas', icon: Archive, colorClass: 'text-warning' },
        training: { label: 'Formaciones', icon: School, colorClass: 'text-success' }
    };

    const fetchArchivedRecords = async () => {
        setLoadingArchived(true);
        try {
            const [
                objectivesRes,
                indicatorsRes,
                processesRes,
                improvementsRes,
                risksRes,
                usersRes,
                docsRes,
                foldersRes,
                trainingsRes
            ] = await Promise.all([
                fetch('/api/strategy/objectives/archived'),
                fetch('/api/strategy/quality-indicators/archived'),
                fetch('/api/processes/archived'),
                fetch('/api/improvements/archived'),
                fetch('/api/risks/archived'),
                fetch('/api/users/archived'),
                fetch('/api/docs/archived'),
                fetch('/api/docs/folders/archived'),
                fetch('/api/trainings/archived')
            ]);

            const [objectives, indicators, processes, improvements, risks, users, docs, folders, trainings] = await Promise.all([
                objectivesRes.ok ? objectivesRes.json() : [],
                indicatorsRes.ok ? indicatorsRes.json() : [],
                processesRes.ok ? processesRes.json() : [],
                improvementsRes.ok ? improvementsRes.json() : [],
                risksRes.ok ? risksRes.json() : [],
                usersRes.ok ? usersRes.json() : [],
                docsRes.ok ? docsRes.json() : [],
                foldersRes.ok ? foldersRes.json() : [],
                trainingsRes.ok ? trainingsRes.json() : []
            ]);

            const normalized = [
                ...objectives.map(item => ({
                    id: `objective-${item.id}`,
                    entityId: item.id,
                    type: 'objective',
                    title: item.title || item.description,
                    subtitle: item.status || 'Objetivo estratégico',
                    detail: item.description || item.source || 'Sin definición registrada',
                    archivedAt: item.updated_at || '',
                    restoreEndpoint: `/api/strategy/objectives/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...indicators.map(item => ({
                    id: `indicator-${item.id}`,
                    entityId: item.id,
                    type: 'indicator',
                    title: item.name,
                    subtitle: item.objective_name || 'Indicador estratégico',
                    detail: `Meta: ${item.target} | Actual: ${item.current_value} ${item.unit || ''}`.trim(),
                    archivedAt: item.updated_at || 'Sin fecha',
                    disabled: item.objective_archived === 'Sí',
                    disabledReason: item.objective_archived === 'Sí' ? 'Recupere primero el objetivo asociado.' : '',
                    restoreEndpoint: `/api/strategy/quality-indicators/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...processes.map(item => ({
                    id: `process-${item.id}`,
                    entityId: item.id,
                    type: 'process',
                    title: `${item.id} - ${item.name}`,
                    subtitle: item.responsible || 'Proceso archivado',
                    detail: item.iso ? `ISO ${item.iso}` : 'Sin referencia ISO',
                    archivedAt: item.version || '',
                    restoreEndpoint: `/api/processes/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...improvements.map(item => ({
                    id: `improvement-${item.id}`,
                    entityId: item.id,
                    type: 'improvement',
                    title: item.description,
                    subtitle: `${item.type || 'Plan de mejora'} | ${item.status || 'Sin estado'}`,
                    detail: item.owner || item.source || 'Sin responsable registrado',
                    archivedAt: item.date || '',
                    restoreEndpoint: `/api/improvements/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...risks.map(item => ({
                    id: `risk-${item.id}`,
                    entityId: item.id,
                    type: 'risk',
                    title: `${item.id} - ${item.risk || item.description}`,
                    subtitle: item.process || 'Riesgo archivado',
                    detail: `${item.description || ''} | Prob: ${item.prob ?? '-'} | Impacto: ${item.impact ?? '-'} | Estado: ${item.status || 'N/D'}`,
                    archivedAt: item.updated_at || item.source || 'Sin fecha',
                    restoreEndpoint: `/api/risks/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...users.map(item => ({
                    id: `user-${item.id}`,
                    entityId: item.id,
                    type: 'user',
                    title: item.name,
                    subtitle: item.email || 'Usuario archivado',
                    detail: `${item.role || 'Sin rol'} | ${item.type || 'Sin área'}`,
                    archivedAt: item.created_at || '',
                    restoreEndpoint: `/api/users/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...docs.map(item => ({
                    id: `document-${item.id}`,
                    entityId: item.id,
                    type: 'document',
                    title: item.name,
                    subtitle: item.folder || 'Documento archivado',
                    detail: `${item.type || 'N/D'} | ${item.status || 'Sin estado'}`,
                    archivedAt: item.updated_at || item.date || '',
                    restoreEndpoint: `/api/docs/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...folders.map(item => ({
                    id: `folder-${item.id}`,
                    entityId: item.id,
                    type: 'folder',
                    title: item.name,
                    subtitle: 'Carpeta documental archivada',
                    detail: 'Disponible para recuperación',
                    archivedAt: '',
                    restoreEndpoint: `/api/docs/folders/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                })),
                ...trainings.map(item => ({
                    id: `training-${item.id}`,
                    entityId: item.id,
                    type: 'training',
                    title: item.title,
                    subtitle: item.facilitator || 'Formación archivada',
                    detail: `${item.date || 'Sin fecha'} | ${item.status || 'Sin estado'}`,
                    archivedAt: item.location || '',
                    restoreEndpoint: `/api/trainings/${item.id}/archive`,
                    restorePayload: { archived: 'No' }
                }))
            ];

            setArchivedItems(normalized);
        } catch (error) {
            console.error('Error fetching archived records:', error);
        } finally {
            setLoadingArchived(false);
        }
    };

    const restoreArchivedItem = (item) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Recuperación',
            message: `¿Desea recuperar "${item.title}"? Volverá a estar disponible en el sistema.`,
            type: 'confirm',
            isDestructive: false,
            onConfirm: async () => {
                try {
                    const response = await fetch(item.restoreEndpoint, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(item.restorePayload)
                    });

                    const responseData = await response.json().catch(() => ({}));
                    if (!response.ok) {
                        throw new Error(responseData.error || 'No se pudo recuperar el elemento.');
                    }

                    logAction('Configuración', 'Recuperación', `${item.type}: ${item.title}`);
                    await fetchArchivedRecords();
                } catch (error) {
                    setConfirmDialog({
                        isOpen: true,
                        title: 'Error al Recuperar',
                        message: error.message || 'Ocurrió un problema al recuperar el elemento.',
                        type: 'alert',
                        isDestructive: false,
                        onConfirm: () => {}
                    });
                }
            }
        });
    };

    const filteredArchivedItems = archivedItems.filter(item => {
        const matchesType = archivedFilter === 'Todos' || item.type === archivedFilter;
        const haystack = `${item.title} ${item.subtitle} ${item.detail}`.toLowerCase();
        const matchesSearch = haystack.includes(archivedSearch.toLowerCase());
        return matchesType && matchesSearch;
    });

    // --- Backup & Restore Logic ---
    const handleDownloadBackup = async () => {
        if (!isAdmin) return;
        try {
            const res = await fetch('/api/backup?format=json', {
                method: 'POST',
                credentials: 'same-origin'
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'No se pudo generar la copia de seguridad.');
            }

            const blob = await res.blob();
            const contentDisposition = res.headers.get('Content-Disposition') || '';
            const filenameMatch = contentDisposition.match(/filename="([^"]+)"/);
            const filename = filenameMatch ? filenameMatch[1] : `qms_educativo_backup_${new Date().toISOString().split('T')[0]}.json`;

            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(downloadUrl);

            setRestoreMessage({ type: 'success', text: `Copia de seguridad generada correctamente: ${filename}` });
            setTimeout(() => setRestoreMessage(null), 5000);
        } catch (error) {
            console.error('Backup download error:', error);
            setRestoreMessage({ type: 'error', text: error.message || 'Error al generar la copia de seguridad.' });
            setTimeout(() => setRestoreMessage(null), 5000);
        }
    };

    const handleRestoreSubmit = async () => {
        if (!restoreFile) {
            setRestoreMessage({ type: 'error', text: 'Debe seleccionar un archivo .json o .sqlite válido.' });
            return;
        }
        if (restoreAuthName !== user?.name) {
            setConfirmDialog({
                isOpen: true,
                title: 'Autorización Denegada',
                message: 'El nombre digitado no coincide con su nombre de perfil institucional. La restauración ha sido cancelada por seguridad.',
                type: 'alert'
            });
            return;
        }

        setIsRestoring(true);
        try {
            const fileData = await restoreFile.arrayBuffer();
            const res = await fetch('/api/restore', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/octet-stream'
                },
                credentials: 'same-origin',
                body: fileData
            });
            const data = await res.json();
            
            setIsRestoring(false);
            setRestoreModalOpen(false);
            
            if (res.ok) {
                // Extract backup date from filename or metadata
                let backupDate = 'desconocida';
                try {
                    // Try to extract date from filename (format: qms_educativo_backup_YYYY-MM-DD.json/sqlite)
                    const filename = restoreFile.name;
                    const dateMatch = filename.match(/qms_educativo_backup_(\d{4}-\d{2}-\d{2})/);
                    if (dateMatch) {
                        backupDate = dateMatch[1];
                    } else if (filename.endsWith('.json')) {
                        // For JSON files, try to read metadata
                        const fileContent = await restoreFile.text();
                        const jsonData = JSON.parse(fileContent);
                        if (jsonData.exportDate) {
                            backupDate = new Date(jsonData.exportDate).toLocaleDateString('es-ES');
                        }
                    }
                } catch (e) {
                    console.warn('Could not extract backup date:', e);
                }
                const preRestoreBackupMsg = data.preRestoreBackup ? ` Respaldo previo automático: ${data.preRestoreBackup}.` : '';
                setRestoreMessage({ type: 'success', text: `${data.message || 'Restauración exitosa. Los datos han sido actualizados.'}${preRestoreBackupMsg}` });
                // Refresh data
                fetchSettings();
                fetchUsers();
                setTimeout(() => setRestoreMessage(null), 5000);
            } else {
                setRestoreMessage({ type: 'error', text: data.error || 'Error al intentar restaurar.' });
                setTimeout(() => setRestoreMessage(null), 5000);
            }
        } catch(err) {
            console.error(err);
            setIsRestoring(false);
            setRestoreMessage({ type: 'error', text: 'Error de conexión con el servidor al restaurar.' });
            setTimeout(() => setRestoreMessage(null), 5000);
        }
    };


    const getCurrentSchoolYear = () => {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth(); // 0-indexed: August is 7
        if (month >= 7) {
            return `${year}-${year + 1}`;
        } else {
            return `${year - 1}-${year}`;
        }
    };

    const generateProfileReport = () => {
        const date = new Date().toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' });
        const schoolYear = getCurrentSchoolYear();
        const prevSchoolYear = `${schoolYear.split('-')[0]-1}-${schoolYear.split('-')[0]}`;
        const primaryColor = '#3b82f6';
        const esc = escapeHtml;
        
        let html = `<!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Identificación Institucional - ${esc(schoolData.name || 'Centro Educativo')}</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
                :root { --color-primary: ${primaryColor}; }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Inter', sans-serif; color: #1e293b; background: white; font-size: 12px; padding: 30px 50px; }
                
                .report-header { 
                    background: #F1F5F9;
                    border: 1px solid #E2E8F0;
                    border-radius: 10px;
                    padding: 20px 24px;
                    margin-bottom: 25px; 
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
                .school-info h1 { font-size: 1.4rem; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0; line-height: 1.1; letter-spacing: -0.02em; }
                .school-info p { font-size: 0.8rem; color: #475569; font-weight: 600; margin: 4px 0 0 0; }
                
                .report-meta { text-align: right; background: white; padding: 12px 20px; border-radius: 12px; border: 1px solid #f1f5f9; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
                .report-meta h2 { font-size: 1rem; font-weight: 800; color: var(--color-primary); text-transform: uppercase; margin: 0; letter-spacing: 0.02em; }
                .report-meta p { font-size: 0.75rem; color: #64748b; font-weight: 700; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.05em; }

                h2.section-title { 
                    font-size: 1.1rem; 
                    font-weight: 800; 
                    color: var(--color-primary); 
                    border-left: 4px solid var(--color-primary); 
                    padding: 4px 12px; 
                    margin: 30px 0 15px; 
                    text-transform: uppercase; 
                    background: #F8FAFC;
                    border-radius: 0 4px 4px 0;
                }

                .grid-info { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 20px; }
                .field { background: #f8fafc; padding: 12px 16px; border-radius: 8px; border: 1px solid #e2e8f0; }
                .field label { font-size: 0.70rem; font-weight: 700; color: #64748b; text-transform: uppercase; display: block; margin-bottom: 4px; letter-spacing: 0.05em; }
                .field p { font-size: 0.9rem; font-weight: 600; color: #0f172a; }

                table { width: 100%; border-collapse: separate; border-spacing: 0; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
                th { background: #f1f5f9; color: #475569; padding: 12px 15px; text-align: left; font-size: 0.8rem; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; white-space: nowrap; font-weight: 700; }
                td { padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 0.85rem; color: #334155; }
                tr:last-child td { border-bottom: none; }
                
                .report-footer {
                    margin-top: 50px;
                    padding-top: 15px;
                    border-top: 1px solid #e2e8f0;
                    display: flex;
                    justify-content: space-between;
                    font-size: 0.75rem;
                    color: #94a3b8;
                    font-weight: 500;
                }

                @media print { 
                    .report-header, .field, th, h2.section-title { -webkit-print-color-adjust: exact; print-color-adjust: exact; } 
                }
            </style>
        </head>
        <body>
            <div class="report-header">
                <div class="school-info">
                    <h1>${esc(schoolData.name || 'CENTRO EDUCATIVO')}</h1>
                    <p>RNC: ${esc(schoolData.rnc || '---')} | Tel: ${esc(schoolData.phone || '---')}</p>
                    <p>${esc(schoolData.address || '---')}</p>
                </div>
                <div class="report-meta">
                    <h2>Perfil Institucional</h2>
                    <p>Año Escolar ${esc(schoolYear)}</p>
                    <p>${esc(date)}</p>
                </div>
            </div>
            
            <h2 class="section-title">Datos Generales</h2>
            <div class="grid-info">
                <div class="field"><label>Regional</label><p>${esc(schoolData.regional || '---')}</p></div>
                <div class="field"><label>Distrito</label><p>${esc(schoolData.district || '---')}</p></div>
                <div class="field"><label>Email</label><p>${esc(schoolData.email || '---')}</p></div>
                <div class="field"><label>Director(a)</label><p>${esc(schoolData.director || '---')}</p></div>
                <div class="field"><label>Tipo de Centro</label><p>${esc(schoolData.type || '---')}</p></div>
                <div class="field"><label>Total Estudiantes</label><p>${esc(schoolData.studentsCount || 0)}</p></div>
            </div>
            
            <h2 class="section-title">Servicios Educativos y Matrícula</h2>
            <table>
                <thead>
                    <tr><th>Nivel</th><th>Masculino</th><th>Femenino</th><th>Total</th></tr>
                </thead>
                <tbody>
                    ${schoolData.levels.includes('Inicial') ? `<tr><td>Inicial</td><td>${esc(schoolData.maleInitial || 0)}</td><td>${esc(schoolData.femaleInitial || 0)}</td><td>${(Number(schoolData.maleInitial)+Number(schoolData.femaleInitial)) || 0}</td></tr>` : ''}
                    ${schoolData.levels.includes('Primaria') ? `<tr><td>Primaria</td><td>${esc(schoolData.malePrimary || 0)}</td><td>${esc(schoolData.femalePrimary || 0)}</td><td>${(Number(schoolData.malePrimary)+Number(schoolData.femalePrimary)) || 0}</td></tr>` : ''}
                    ${schoolData.levels.includes('Secundaria') ? `<tr><td>Secundaria</td><td>${esc(schoolData.maleSecondary || 0)}</td><td>${esc(schoolData.femaleSecondary || 0)}</td><td>${(Number(schoolData.maleSecondary)+Number(schoolData.femaleSecondary)) || 0}</td></tr>` : ''}
                    <tr><td style="font-weight:800; background-color: #f8fafc;">TOTAL GENERAL</td><td style="font-weight:800; background-color: #f8fafc;">-</td><td style="font-weight:800; background-color: #f8fafc;">-</td><td style="font-weight:800; background-color: #f8fafc; color: var(--color-primary);">${esc(schoolData.studentsCount || 0)}</td></tr>
                </tbody>
            </table>

            <div class="field mt-large" style="margin-top: 20px; margin-bottom: 20px;"><label>Catálogo de Servicios Adicionales</label><p style="white-space: pre-line; word-break: break-word;">${esc(schoolData.service_catalog || '---')}</p></div>

            <h2 class="section-title">Personal del Centro</h2>
            <div class="grid-info">
                <div class="field"><label>Docentes</label><p>${esc(schoolData.teachersCount || 0)}</p></div>
                <div class="field"><label>Administrativos</label><p>${esc(schoolData.adminCount || 0)}</p></div>
                <div class="field"><label>Apoyo</label><p>${esc(schoolData.supportCount || 0)}</p></div>
            </div>

            <h2 class="section-title">Eficiencia Interna (Año ${esc(prevSchoolYear)})</h2>
            <div class="grid-info">
                <div class="field"><label>Promovidos</label><p>${esc(schoolData.promoted || 0)}%</p></div>
                <div class="field"><label>Reprobados</label><p>${esc(schoolData.reproved || 0)}%</p></div>
                <div class="field"><label>Abandono</label><p>${esc(schoolData.dropout || 0)}%</p></div>
            </div>
            
            <h2 class="section-title">Detalles Institucionales</h2>
            <div class="field" style="margin-bottom: 15px;"><label>Historia</label><p style="white-space: pre-line; word-break: break-word;">${esc(schoolData.history || '---')}</p></div>
            <div class="field" style="margin-bottom: 15px;"><label>Disposiciones Legales</label><p style="white-space: pre-line; word-break: break-word;">${esc(schoolData.legal_provisions || '---')}</p></div>
            <div class="field"><label>Alcance SGC</label><p style="white-space: pre-line; word-break: break-word;">${esc(schoolData.qms_scope || '---')}</p></div>
            
            <div class="report-footer">
                <span>Generado desde la plataforma de gestión.</span>
                <span>${esc(date)}</span>
            </div>
            <script>window.onload = () => { setTimeout(() => { window.print(); }, 500); }</script>
        </body>
        </html>`;

        const win = window.open('', '_blank', 'noopener,noreferrer');
        if (!win) return;
        win.document.write(html);
        win.document.close();
        win.onafterprint = () => win.close();
    };

    // --- Renders ---
    const renderProfileTab = () => (
        <div className="settings-container animate-fade mt-large">
            {loadingSettings ? (
                <div className="form-card glass flex-center">
                    <p>Cargando configuración...</p>
                </div>
            ) : settingsError ? (
                <div className="form-card glass flex-center">
                    <AlertCircle size={24} className="text-error" />
                    <p className="text-error">{settingsError}</p>
                    <button className="btn btn-primary" onClick={fetchSettings}>Reintentar</button>
                </div>
            ) : (
                <div className="form-card glass">
                <form onSubmit={handleProfileSubmit}>
                    <div className="section-header flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <Building2 size={24} className="text-primary" />
                          <h3 className="text-2xl font-bold">Identificación Institucional</h3>
                        </div>
                        <div className="text-sm text-zinc-500 font-medium bg-zinc-100 px-3 py-1 rounded-full">
                            Año Escolar: {getCurrentSchoolYear()}
                        </div>
                    </div>

                    <div className="form-grid mt-medium grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="form-group md:col-span-2">
                            <label>Nombre del Centro Educativo</label>
                            <input type="text" name="name" value={schoolData.name || ''} onChange={handleProfileChange} placeholder="Ej: Escuela Primaria..." className="input-large" />
                        </div>
                        <div className="form-group">
                            <label>Nombre del Director(a)</label>
                            <input type="text" name="director" value={schoolData.director || ''} onChange={handleProfileChange} placeholder="Ej: Dra. María Santos" />
                        </div>
                        <div className="form-group">
                            <label>Código de Centro / RNC</label>
                            <input type="text" name="rnc" value={schoolData.rnc || ''} onChange={handleProfileChange} placeholder="000-00000-0" />
                        </div>
                        <div className="form-group">
                            <label>Regional</label>
                            <input type="text" name="regional" value={schoolData.regional || ''} onChange={handleProfileChange} placeholder="Ej: 01" />
                        </div>
                        <div className="form-group">
                            <label>Distrito</label>
                            <input type="text" name="district" value={schoolData.district || ''} onChange={handleProfileChange} placeholder="Ej: 01-01" />
                        </div>
                        <div className="form-group">
                            <label>Tipo de Centro</label>
                            <select name="type" value={schoolData.type || 'Público'} onChange={handleProfileChange}>
                                <option value="Público">Público (MINERD)</option>
                                <option value="Privado">Privado</option>
                                <option value="Cogestión">Cogestión</option>
                            </select>
                        </div>
                        <div className="form-group md:col-span-2">
                            <label>Dirección Física</label>
                            <input type="text" name="address" value={schoolData.address || ''} onChange={handleProfileChange} placeholder="Calle, Número, Ciudad..." />
                        </div>
                        <div className="form-group">
                            <label>Teléfono</label>
                            <input type="text" name="phone" value={schoolData.phone || ''} onChange={handleProfileChange} placeholder="809-000-0000" />
                        </div>
                        <div className="form-group">
                            <label>Correo Institucional</label>
                            <input type="email" name="email" value={schoolData.email || ''} onChange={handleProfileChange} placeholder="info@centro.edu.do" />
                        </div>
                        
                        <div className="form-group">
                            <label>Disposiciones Legales Aplicables</label>
                            <textarea name="legal_provisions" value={schoolData.legal_provisions || ''} onChange={handleProfileChange} placeholder="Leyes, ordenanzas y resoluciones que aplican a la institución..." rows="2"></textarea>
                        </div>

                        <div className="form-group">
                            <label>Alcance del SGC (ISO 9001)</label>
                            <textarea name="qms_scope" value={schoolData.qms_scope || ''} onChange={handleProfileChange} placeholder="Definición de los límites y aplicabilidad del sistema de gestión de calidad..." rows="2"></textarea>
                        </div>

                        <div className="form-group md:col-span-2">
                            <label>Breve Historia / Antecedentes Relevantes</label>
                            <textarea name="history" value={schoolData.history || ''} onChange={handleProfileChange} placeholder="Descripción histórica de la institución..." rows="3"></textarea>
                        </div>
                    </div>

                    <div className="section-header mt-large border-t pt-4">
                        <School size={20} className="text-primary" />
                        <h4 className="text-xl font-semibold">Servicios Educativos y Matrícula</h4>
                    </div>

                    <div className="levels-selector mt-medium">
                        <label>Niveles que ofrece (Servicio Principal):</label>
                        <div className="checkbox-group">
                            {['Inicial', 'Primaria', 'Secundaria', 'Técnico Profesional', 'Educación de Adultos'].map(level => (
                                <button key={level} type="button" className={`level-btn ${schoolData.levels.includes(level) ? 'active' : ''}`} onClick={() => handleLevelChange(level)}>
                                    {level}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="form-grid mt-medium grid grid-cols-1 md:grid-cols-3 gap-6">
                        {schoolData.levels.includes('Inicial') && (() => {
                            const total = (parseInt(schoolData.maleInitial) || 0) + (parseInt(schoolData.femaleInitial) || 0);
                            return (
                                <div className="form-group border p-3 rounded-lg">
                                    <label className="font-semibold text-primary">Matrícula Inicial</label>
                                    <div className="flex flex-col gap-2 mt-2">
                                        <div style={{ display: 'flex', flexDirection: 'row', gap: '1rem', width: '100%' }}>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Femenino</label>
                                                <input type="number" name="femaleInitial" value={schoolData.femaleInitial || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Masculino</label>
                                                <input type="number" name="maleInitial" value={schoolData.maleInitial || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                        </div>
                                        <div className="flex flex-col">
                                            <label className="text-xs font-medium text-slate-500">Total</label>
                                            <input type="number" value={total} readOnly className="bg-slate-50 w-full font-semibold" />
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        {schoolData.levels.includes('Primaria') && (() => {
                            const total = (parseInt(schoolData.malePrimary) || 0) + (parseInt(schoolData.femalePrimary) || 0);
                            return (
                                <div className="form-group border p-3 rounded-lg">
                                    <label className="font-semibold text-primary">Matrícula Primaria</label>
                                    <div className="flex flex-col gap-2 mt-2">
                                        <div style={{ display: 'flex', flexDirection: 'row', gap: '1rem', width: '100%' }}>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Femenino</label>
                                                <input type="number" name="femalePrimary" value={schoolData.femalePrimary || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Masculino</label>
                                                <input type="number" name="malePrimary" value={schoolData.malePrimary || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                        </div>
                                        <div className="flex flex-col">
                                            <label className="text-xs font-medium text-slate-500">Total</label>
                                            <input type="number" value={total} readOnly className="bg-slate-50 w-full font-semibold" />
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        {schoolData.levels.includes('Secundaria') && (() => {
                            const total = (parseInt(schoolData.maleSecondary) || 0) + (parseInt(schoolData.femaleSecondary) || 0);
                            return (
                                <div className="form-group border p-3 rounded-lg">
                                    <label className="font-semibold text-primary">Matrícula Secundaria</label>
                                    <div className="flex flex-col gap-2 mt-2">
                                        <div style={{ display: 'flex', flexDirection: 'row', gap: '1rem', width: '100%' }}>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Femenino</label>
                                                <input type="number" name="femaleSecondary" value={schoolData.femaleSecondary || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                <label className="text-xs font-medium text-slate-500">Masculino</label>
                                                <input type="number" name="maleSecondary" value={schoolData.maleSecondary || ''} onChange={handleProfileChange} style={{ width: '100%' }} />
                                            </div>
                                        </div>
                                        <div className="flex flex-col">
                                            <label className="text-xs font-medium text-slate-500">Total</label>
                                            <input type="number" value={total} readOnly className="bg-slate-50 w-full font-semibold" />
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                        <div className="form-group border p-3 rounded-lg bg-zinc-50">
                            <label className="font-semibold text-zinc-700">Total Estudiantes General</label>
                            <input type="number" name="studentsCount" value={schoolData.studentsCount || ''} readOnly className="mt-2 bg-zinc-100 font-bold" />
                        </div>
                    </div>

                    <div className="form-group mt-large">
                        <label>Catálogo de Servicios Adicionales</label>
                        <textarea name="service_catalog" value={schoolData.service_catalog || ''} onChange={handleProfileChange} placeholder="Tutorías extracurriculares, Comedor escolar, Deportes, Psicología..." rows="2"></textarea>
                    </div>

                    <div className="section-header mt-large border-t pt-4">
                        <h4 className="text-xl font-semibold">Eficiencia Interna (Año Escolar {getCurrentSchoolYear().split('-')[0]-1}-{getCurrentSchoolYear().split('-')[0]})</h4>
                    </div>
                    <div className="form-grid mt-medium grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="form-group">
                            <label>Promovidos (%)</label>
                            <input type="number" name="promoted" value={schoolData.promoted || ''} onChange={handleEfficiencyChange} placeholder="0-100" />
                        </div>
                        <div className="form-group">
                            <label>Reprobados (%)</label>
                            <input type="number" name="reproved" value={schoolData.reproved || ''} onChange={handleEfficiencyChange} placeholder="0-100" />
                        </div>
                        <div className="form-group">
                            <label>Abandono (%)</label>
                            <input type="number" name="dropout" value={schoolData.dropout || ''} onChange={handleEfficiencyChange} placeholder="0-100" />
                        </div>
                    </div>
                    
                    <div className="section-header mt-large border-t pt-4">
                        <h4 className="text-xl font-semibold">Recursos Humanos</h4>
                    </div>
                    <div className="form-grid mt-medium grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="form-group">
                            <label>Docentes</label>
                            <input type="number" name="teachersCount" value={schoolData.teachersCount || ''} onChange={handleProfileChange} placeholder="Plantilla docente" />
                        </div>
                        <div className="form-group">
                            <label>Administrativos</label>
                            <input type="number" name="adminCount" value={schoolData.adminCount || ''} onChange={handleProfileChange} placeholder="Personal de oficina" />
                        </div>
                        <div className="form-group">
                            <label>De Servicio / Apoyo</label>
                            <input type="number" name="supportCount" value={schoolData.supportCount || ''} onChange={handleProfileChange} placeholder="Conserjería, seguridad..." />
                        </div>
                    </div>

                    <div className="form-actions mt-large flex items-center gap-4">
                        <button type="submit" className="btn btn-primary btn-lg" disabled={!isAdmin}>
                            <Save size={18} />
                            <span>{isAdmin ? 'Guardar Cambios' : 'Solo Lectura'}</span>
                        </button>
                        <button type="button" className="btn btn-outline btn-lg" onClick={generateProfileReport}>
                            <FileBadge size={18} />
                            <span>Imprimir Perfil</span>
                        </button>
                        {isSaved && (
                            <div className="save-toast animate-slide-in">
                                <CheckCircle2 size={16} />
                                <span>Configuración actualizada correctamente</span>
                            </div>
                        )}
                    </div>
                </form>
            </div>
            )}
        </div>
    );

    const renderUsersTab = () => (
        <div className="users-section animate-fade mt-large">
            <div className="users-toolbar glass">
                <div className="search-box">
                    <Search size={18} />
                    <input type="text" placeholder="Buscar por nombre o correo..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
                <div className="filter-group">
                    {['Todos', 'Equipo Directivo', 'Comité de Calidad', 'Docente', 'Externo'].map(f => (
                        <button key={f} className={`filter-btn ${activeFilter === f ? 'active' : ''}`} onClick={() => setActiveFilter(f)}>
                            {f}
                        </button>
                    ))}
                </div>
                {isAdmin && (
                    <button className="btn btn-primary" onClick={openAddUser} style={{ marginLeft: 'auto' }}>
                        <UserPlus size={18} />
                        <span>Invitar Usuario</span>
                    </button>
                )}
            </div>

            <div className="users-grid grid-cols mt-large">
                {loadingUsers ? (
                    <div className="empty-users col-span-3 flex-center glass"><p>Cargando usuarios...</p></div>
                ) : filteredUsers.length > 0 ? (
                    filteredUsers.map(user => (
                        <div key={user.id} className="user-card glass">
                            <div className="user-card-header">
                                <div className="user-avatar-lg">{user.initials}</div>
                                {isAdmin && (
                                    <div className="flex-actions">
                                        <button className="icon-btn-sm" onClick={() => openEditUser(user.id)}><Edit3 size={16} /></button>
                                        <button className="icon-btn-sm" title="Archivar" onClick={() => archiveUser(user.id, user.name)}><Archive size={16} /></button>
                                    </div>
                                )}
                            </div>
                            <div className="user-card-body">
                                <h3>{user.name}</h3>
                                <span className="user-role-badge">{user.role}</span>
                                <div className="user-contact">
                                    <div className="contact-item"><Mail size={14} /><span>{user.email}</span></div>
                                    <div className="contact-item"><Shield size={14} className="text-primary" /><span>{user.type}</span></div>
                                </div>
                            </div>
                            <div className="user-card-footer">
                                <div className={`status-tag ${user.status.toLowerCase()}`}>
                                    {user.status === 'Activo' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                                    <span>{user.status}</span>
                                </div>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="empty-users col-span-3 flex-center glass"><p>No se encontraron usuarios relacionados.</p></div>
                )}
            </div>
        </div>
    );

    const renderArchivedTab = () => (
        <div className="users-section animate-fade mt-large">
            <div className="users-toolbar glass">
                <div className="search-box">
                    <Search size={18} />
                    <input
                        type="text"
                        placeholder="Buscar archivados por nombre, detalle o referencia..."
                        value={archivedSearch}
                        onChange={(e) => setArchivedSearch(e.target.value)}
                    />
                </div>
                <div className="filter-group">
                    {[
                        ['Todos', 'Todos'],
                        ['objective', 'Objetivos'],
                        ['indicator', 'Indicadores'],
                        ['process', 'Procesos'],
                        ['improvement', 'Mejoras'],
                        ['risk', 'Riesgos'],
                        ['user', 'Usuarios'],
                        ['document', 'Documentos'],
                        ['folder', 'Carpetas'],
                        ['training', 'Formaciones']
                    ].map(([value, label]) => (
                        <button key={value} className={`filter-btn ${archivedFilter === value ? 'active' : ''}`} onClick={() => setArchivedFilter(value)}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="form-card glass mt-large">
                <div className="section-header">
                    <Archive size={20} className="text-primary" />
                    <h3>Elementos Archivados Recuperables</h3>
                </div>
                <p className="text-dim mt-small">
                    Desde aquí puede recuperar procesos, objetivos estratégicos, indicadores de calidad, planes de mejora y riesgos archivados.
                </p>

                {loadingArchived ? (
                    <div className="empty-users flex-center mt-large"><p>Cargando elementos archivados...</p></div>
                ) : filteredArchivedItems.length === 0 ? (
                    <div className="empty-users flex-center mt-large"><p>No se encontraron elementos archivados con esos filtros.</p></div>
                ) : (
                    <div className="archived-list mt-large">
                        {filteredArchivedItems.map(item => {
                            const meta = archivedTypeMeta[item.type] || archivedTypeMeta.objective;
                            const ItemIcon = meta.icon;
                            return (
                                <div key={item.id} className="archived-item-card">
                                    <div className="archived-item-main">
                                        <div className="archived-item-icon">
                                            <ItemIcon size={18} className={meta.colorClass} />
                                        </div>
                                        <div className="archived-item-content">
                                            <div className="archived-item-top">
                                                <h4>{item.title}</h4>
                                                <span className="user-role-badge">{meta.label}</span>
                                            </div>
                                            <p className="archived-item-subtitle">{item.subtitle}</p>
                                            <p className="archived-item-detail">{item.detail}</p>
                                            {item.archivedAt && (
                                                <small className="archived-item-meta">Última Act.: {item.archivedAt}</small>
                                            )}
                                            {item.disabledReason && (
                                                <small className="text-error archived-item-meta">{item.disabledReason}</small>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        className="btn btn-outline"
                                        onClick={() => restoreArchivedItem(item)}
                                        disabled={item.disabled}
                                    >
                                        <RotateCcw size={16} />
                                        <span>Recuperar</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );



    return (
        <div className="settings-page">
            <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 className="module-header-title">Configuración del Sistema</h1>
                    <p className="module-header-subtitle">Administración institucional, usuarios y control de cambios.</p>
                </div>
            </header>

            <div className="tabs-container">
                <button className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`} onClick={() => setActiveTab('profile')}>
                    <Building2 size={18} /> Perfil Institucional
                </button>
                <button className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
                    <UsersIcon size={18} /> Participantes
                </button>
                {isAdmin && (
                    <button className={`tab-btn ${activeTab === 'archived' ? 'active' : ''}`} onClick={() => setActiveTab('archived')}>
                        <Archive size={18} /> Archivados
                    </button>
                )}
                {isAdmin && (
                    <button className={`tab-btn ${activeTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveTab('backup')}>
                        <Database size={18} /> Respaldo y Base de Datos
                    </button>
                )}
                {isAdmin && (
                    <button className={`tab-btn ${activeTab === 'share' ? 'active' : ''}`} onClick={() => setActiveTab('share')}>
                        <Share2 size={18} /> Compartir Acceso
                    </button>
                )}
            </div>

            {activeTab === 'profile' && renderProfileTab()}
            {activeTab === 'users' && renderUsersTab()}
            {activeTab === 'archived' && renderArchivedTab()}
            {activeTab === 'backup' && (
                <div className="settings-container animate-fade mt-large">
                    <div className="form-card glass">
                        <div className="section-header">
                            <Database size={20} className="text-primary" />
                            <h3>Copias de Seguridad (Backup)</h3>
                        </div>
                        <p className="text-dim mt-small mb-medium" style={{maxWidth: '600px'}}>
                            El sistema le permite crear respaldos (Backups) totales de toda la información manejada: usuarios, documentos, indicadores y procesos. Se recomienda realizar copias mensuales.
                        </p>
                        <div className="form-actions" style={{justifyContent: 'flex-start'}}>
                            <button className="btn btn-primary" onClick={handleDownloadBackup}>
                                <Save size={18} /> Descargar Copia de Seguridad
                            </button>
                            <button className="btn btn-outline" style={{borderColor: '#dc2626', color: '#dc2626'}} onClick={() => { setRestoreModalOpen(true); setRestoreAuthName(''); setRestoreFile(null); }}>
                                Restaurar Base de Datos
                            </button>
                        </div>
                        {restoreMessage && (
                            <div className={`restore-toast animate-slide-in ${restoreMessage.type}`}>
                                {restoreMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                                <span>{restoreMessage.text}</span>
                            </div>
                        )}
                    </div>
                </div>
            )}
            {activeTab === 'share' && (
                <div className="settings-container animate-fade mt-large">
                    <div className="form-card glass">
                        <div className="section-header">
                            <Share2 size={20} className="text-primary" />
                            <h3>Compartir la aplicación</h3>
                        </div>
                        <p className="text-dim mt-small mb-medium" style={{maxWidth: '600px'}}>
                            Seleccione el método por el cual los usuarios accederán a la aplicación.
                        </p>
                        
                        <div className="bg-slate-50 p-6 rounded-lg mb-6 border border-slate-200 flex flex-col gap-4">
                            <h4 className="font-semibold text-slate-700 flex items-center gap-2"><Globe size={18}/> Acceso por Red Local</h4>
                            <p className="text-sm text-slate-600">
                                Permite el acceso a la aplicación para los usuarios conectados a la misma red Wifi o red cableada.
                            </p>
                            {localShareUrl && (
                                <div className="flex flex-col gap-2 mt-2">
                                    <span className="font-semibold text-slate-700 text-sm">URL Local:</span>
                                    <div className="flex items-center gap-2">
                                        <input type="text" readOnly value={localShareUrl} className="flex-1 p-2 bg-white border border-slate-300 rounded text-sm text-blue-600 font-mono" />
                                        <button className="btn btn-outline text-sm py-2 px-3" onClick={() => { navigator.clipboard.writeText(localShareUrl); alert("URL local copiada al portapapeles"); }}>
                                            Copiar
                                        </button>
                                        <a href={getSafeHttpUrl(localShareUrl) || '#'} target="_blank" rel="noopener noreferrer" className="btn btn-primary py-2 px-3 text-sm">
                                            Abrir
                                        </a>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-slate-50 p-6 rounded-lg mb-6 border border-slate-200 flex flex-col gap-4">
                            <h4 className="font-semibold text-slate-700 flex items-center gap-2"><Globe size={18}/> Compartir por Túnel Público (Ngrok)</h4>
                            <p className="text-sm text-slate-600">
                                Use Ngrok para crear un túnel público temporal que apunta a su servidor local. Esto es útil para permitir que otras personas accedan a la aplicación desde cualquier lugar de forma remota.
                            </p>
                            <div className="flex items-center justify-between">
                                <span className="font-semibold text-slate-700">Estado del túnel:</span>
                                <span className={`px-3 py-1 rounded-full text-xs font-bold ${ngrokStatus.isRunning ? 'bg-green-100 text-green-700 border-green-200 border' : 'bg-slate-200 text-slate-600 border'}`}>
                                    {ngrokStatus.isRunning ? 'Activo' : 'Detenido'}
                                </span>
                            </div>
                            
                            <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-200">
                                <span className="font-semibold text-slate-700">Token de Autenticación:</span>
                                <span className="text-xs text-slate-500 mb-1">
                                    Obtenga su token gratuito en <a href="https://dashboard.ngrok.com/get-started/your-authtoken" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">dashboard.ngrok.com</a>
                                    {schoolData.has_ngrok_token ? ' (Token guardado de forma segura en el servidor.)' : ''}
                                </span>
                                <div className="flex items-center gap-2">
                                    <input 
                                        type="password" 
                                        name="ngrok_token" 
                                        value={schoolData.ngrok_token || ''} 
                                        onChange={handleProfileChange} 
                                        placeholder={schoolData.has_ngrok_token ? 'Token configurado (ingrese uno nuevo para reemplazar)' : 'Ingrese su Ngrok Authtoken'} 
                                        className="flex-1 p-2 bg-white border border-slate-300 rounded text-sm font-mono" 
                                    />
                                    <button className="btn btn-outline py-2 px-4" onClick={handleProfileSubmit} disabled={!isAdmin || !schoolData.ngrok_token}>
                                        Guardar Token
                                    </button>
                                </div>
                                {isSaved && <span className="text-xs text-green-600 font-bold mt-1">Token guardado exitosamente.</span>}
                            </div>
                            
                            {ngrokStatus.isRunning && ngrokStatus.url && (
                                <div className="flex flex-col gap-2">
                                    <span className="font-semibold text-slate-700">URL Pública:</span>
                                    <div className="flex items-center gap-2">
                                        <input type="text" readOnly value={ngrokStatus.url} className="flex-1 p-2 bg-white border border-slate-300 rounded text-sm text-blue-600 font-mono" />
                                        <button className="btn btn-outline text-sm py-2 px-3" onClick={() => { navigator.clipboard.writeText(ngrokStatus.url); }}>
                                            Copiar
                                        </button>
                                        <a href={getSafeHttpUrl(ngrokStatus.url) || '#'} target="_blank" rel="noopener noreferrer" className="btn btn-primary py-2 px-3 text-sm">
                                            Abrir
                                        </a>
                                    </div>
                                    <span className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                                        <AlertCircle size={12}/> Comparta este enlace con otros usuarios. Cuando detenga el túnel, este enlace dejará de funcionar.
                                    </span>
                                </div>
                            )}

                            <div className="form-actions mt-2" style={{justifyContent: 'flex-start'}}>
                                {ngrokStatus.isRunning ? (
                                    <button className="btn btn-danger" onClick={toggleNgrok} disabled={isNgrokLoading} style={{backgroundColor: '#ef4444', color: 'white'}}>
                                        {isNgrokLoading ? 'Deteniendo...' : 'Detener Túnel Público'}
                                    </button>
                                ) : (
                                    <button className="btn btn-primary" onClick={toggleNgrok} disabled={isNgrokLoading}>
                                        <Globe size={18} /> {isNgrokLoading ? 'Iniciando...' : 'Iniciar Túnel Público'}
                                    </button>
                                )}
                            </div>
                        </div>

                    </div>
                </div>
            )}

            <Modal
                isOpen={userModal.isOpen}
                onClose={() => setUserModal({ ...userModal, isOpen: false })}
                title={userModal.data.id ? `Editar Perfil de ${userModal.data.name}` : 'Registrar Nuevo Integrante'}
            >
                <div className="form-group">
                    <label>Nombre Completo</label>
                    <input type="text" value={userModal.data.name} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, name: e.target.value } })} placeholder="Ej: Maria de los Angeles..." />
                </div>
                <div className="form-group">
                    <label>Correo Institucional</label>
                    <input type="email" value={userModal.data.email} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, email: e.target.value } })} placeholder="ejemplo@escuela.edu.do" />
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Tipo de Permiso</label>
                        <select value={userModal.data.role} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, role: e.target.value } })}>
                            <option value="">Seleccionar rol...</option>
                            <option value="admin">Administrador</option>
                            <option value="user">Usuario Regular / Auditor</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Grupo / Área</label>
                        <select value={userModal.data.type} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, type: e.target.value } })}>
                            <option value="Equipo Directivo">Equipo Directivo</option>
                            <option value="Comité de Calidad">Comité de Calidad</option>
                            <option value="Docente">Docente</option>
                            <option value="Personal Apoyo">Personal Apoyo</option>
                            <option value="Externo">Externo</option>
                        </select>
                    </div>
                </div>
                <div className="form-group">
                    <label>Contraseña {userModal.data.id && '(Solo para cambiar)'}</label>
                    <input type="password" value={userModal.data.password} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, password: e.target.value } })} placeholder={userModal.data.id ? 'Dejar en blanco para mantener la misma' : 'Contraseña segura...'} />
                </div>
                <div className="form-group">
                    <label>Estado</label>
                    <select value={userModal.data.status} onChange={(e) => setUserModal({ ...userModal, data: { ...userModal.data, status: e.target.value } })}>
                        <option value="Activo">Activo</option>
                        <option value="Inactivo">Inactivo</option>
                    </select>
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setUserModal({ ...userModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveUser}>Guardar</button>
                </div>
            </Modal>

            <Modal
                isOpen={restoreModalOpen}
                onClose={() => setRestoreModalOpen(false)}
                title="Restaurar Base de Datos"
            >
                <div className="form-group">
                    <label>Archivo de Respaldo (.json o .sqlite)</label>
                    <input type="file" accept=".json,.sqlite" onChange={(e) => setRestoreFile(e.target.files[0])} ref={fileInputRef} />
                </div>
                <div className="form-group">
                    <label>Confirmar Identidad (Escriba su nombre completo)</label>
                    <input type="text" value={restoreAuthName} onChange={(e) => setRestoreAuthName(e.target.value)} placeholder="Su nombre completo..." />
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setRestoreModalOpen(false)}>Cancelar</button>
                    <button className="btn btn-primary" onClick={handleRestoreSubmit} disabled={isRestoring || !restoreFile || !restoreAuthName}>
                        {isRestoring ? 'Restaurando...' : 'Restaurar'}
                    </button>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={confirmDialog.isOpen}
                onClose={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
                title={confirmDialog.title}
                message={confirmDialog.message}
                type={confirmDialog.type}
                isDestructive={confirmDialog.isDestructive}
                onConfirm={confirmDialog.onConfirm}
            />
        </div>
    );

};

export default Settings;
