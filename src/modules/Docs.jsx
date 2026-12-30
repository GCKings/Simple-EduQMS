import React, { useState, useEffect } from 'react';
import {
    FileText,
    Folder,
    Search,
    Download,
    Eye,
    History,
    ShieldCheck,
    Plus,
    Archive,
    Edit3,
    MoreVertical,
    FolderPlus,
    X,
    Move,
    Link2
} from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getSafeHttpUrl } from '../utils/sanitize';

const Docs = () => {
    const { isAdmin, logAction, user } = useAuth();
    const socket = useSocket();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedFolder, setSelectedFolder] = useState('Todos');

    const [folders, setFolders] = useState([]);
    const [documents, setDocuments] = useState([]);

    const [docModal, setDocModal] = useState({
        isOpen: false,
        index: -1,
        data: { id: null, name: '', folder: 'Procedimientos', type: 'PDF', size: '0 KB', date: new Date().toISOString().split('T')[0], status: 'Vigente', drive_url: '' },
        fileSelected: false
    });

    const [folderModal, setFolderModal] = useState({ isOpen: false, name: '', id: null });

    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        onConfirm: () => { },
        isDestructive: false
    });

    useEffect(() => {
        fetchDocsData();

        if (socket) {
            const handleUpdate = (data) => {
                if (data.module === 'Documentos' || data.module === 'All') {
                    console.log('[WS] Datos de Documentos actualizados');
                    fetchDocsData();
                }
            };
            socket.on('DATA_UPDATED', handleUpdate);
            return () => socket.off('DATA_UPDATED', handleUpdate);
        }
    }, [socket]);

    const fetchDocsData = async () => {
        try {
            const [foldersRes, docsRes] = await Promise.all([
                fetch('/api/doc-folders'),
                fetch('/api/docs')
            ]);
            if (foldersRes.ok) setFolders(await foldersRes.json());
            if (docsRes.ok) setDocuments(await docsRes.json());
        } catch (error) {
            console.error('Error fetching docs data:', error);
        }
    };

    // Document CRUD
    const openAddDoc = () => {
        setDocModal({
            isOpen: true,
            index: -1,
            data: { id: null, name: '', folder: selectedFolder === 'Todos' ? (folders[0]?.name || '') : selectedFolder, type: 'PDF', size: '0 KB', date: new Date().toISOString().split('T')[0], status: 'Vigente', drive_url: '' },
            fileSelected: false
        });
    };

    const openEditDoc = (id) => {
        const index = documents.findIndex(d => d.id === id);
        setDocModal({ isOpen: true, index, data: { ...documents[index] }, fileSelected: false });
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const sizeInKB = Math.round(file.size / 1024);
            const sizeStr = sizeInKB > 1024 ? `${(sizeInKB / 1024).toFixed(1)} MB` : `${sizeInKB} KB`;
            const ext = file.name.split('.').pop().toUpperCase();
            let type = 'PDF';
            if (['DOC', 'DOCX'].includes(ext)) type = 'DOCX';
            else if (['XLS', 'XLSX'].includes(ext)) type = 'XLSX';
            else if (['PPT', 'PPTX'].includes(ext)) type = 'PPT';
            else type = ext.length <= 4 ? ext : 'FILE';

            setDocModal(prev => ({
                ...prev,
                data: {
                    ...prev.data,
                    name: prev.data.name || file.name,
                    size: sizeStr,
                    type: type,
                    drive_url: ''
                },
                fileSelected: true
            }));
        }
    };

    const handleDriveUrlChange = (e) => {
        setDocModal(prev => ({
            ...prev,
            data: {
                ...prev.data,
                drive_url: e.target.value,
                size: 'Enlace Virtual'
            },
            fileSelected: false
        }));
    };

    const saveDoc = async () => {
        const { index, data } = docModal;
        if (!data.name) return;

        const actionType = index === -1 ? 'Creación' : 'Edición';
        const payload = { ...data, updated_by: user?.name || 'Desconocido' };
        try {
            if (index === -1) {
                await fetch('/api/docs', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } else {
                await fetch(`/api/docs/${data.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            }
            logAction('Documentos', actionType, `Documento: ${data.name}`);
            await fetchDocsData();
            setDocModal({ ...docModal, isOpen: false });
        } catch (error) {
            console.error('Error saving document:', error);
        }
    };

    const archiveDoc = (id) => {
        const doc = documents.find(d => d.id === id);
        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar el documento "${doc.name}"? Los datos se conservarán en el sistema según la política de registros.`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    const res = await fetch(`/api/docs/${id}/archive`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ archived: 'Sí' })
                    });

                    if (!res.ok) {
                        const errorData = await res.json();
                        throw new Error(errorData.error || 'Error al archivar documento');
                    }

                    logAction('Documentos', 'Archivado', `Documento archivado: ${doc.name}`);
                    await fetchDocsData();
                } catch (error) {
                    console.error('Error archiving document:', error);
                    alert(`Error al archivar documento: ${error.message}`);
                }
            }
        });
    };

    // Folder CRUD
    const saveFolder = async () => {
        if (!folderModal.name) return;

        const actionType = folderModal.id ? 'Edición' : 'Creación';
        try {
            if (!folderModal.id) {
                await fetch('/api/doc-folders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: folderModal.name })
                });
            } else {
                await fetch(`/api/doc-folders/${folderModal.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: folderModal.name })
                });
            }
            logAction('Documentos (Carpetas)', actionType, `Carpeta: ${folderModal.name}`);
            await fetchDocsData();
            setFolderModal({ isOpen: false, name: '', id: null });
        } catch (error) {
            console.error('Error saving folder:', error);
        }
    };

    const archiveFolder = (id, name) => {
        if (documents.some(d => d.folder === name)) {
            setConfirmDialog({
                isOpen: true,
                title: 'Acción No Permitida',
                message: 'No se puede archivar una carpeta que contiene documentos activos. Por favor, archive o mueva los documentos primero.',
                type: 'alert'
            });
            return;
        }

        setConfirmDialog({
            isOpen: true,
            title: 'Confirmar Archivado',
            message: `¿Está seguro de que desea archivar la carpeta "${name}"?`,
            type: 'confirm',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await fetch(`/api/docs/folders/${id}/archive`, { method: 'POST' });
                    logAction('Documentos (Carpetas)', 'Archivado', `Carpeta archivada: ${name}`);
                    if (selectedFolder === name) setSelectedFolder('Todos');
                    await fetchDocsData();
                } catch (error) {
                    console.error('Error archiving folder:', error);
                }
            }
        });
    };

    const filteredDocs = documents.filter(doc =>
        (selectedFolder === 'Todos' || doc.folder === selectedFolder) &&
        (doc.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="docs-page">
            <header className="page-header">
                <div>
                    <h1 className="module-header-title">Control de Documentos</h1>
                    <p className="module-header-subtitle">Repositorio central y gestión de información documentada.</p>
                </div>
                <button className="btn btn-primary" onClick={openAddDoc}>
                    <Plus size={18} />
                    <span>Subir Documento</span>
                </button>
            </header>

            <div className="docs-layout">
                <aside className="docs-sidebar glass">
                    <div className="docs-sidebar-header">
                        <h3>Explorador</h3>
                        <button className="icon-btn-sm" onClick={() => setFolderModal({ isOpen: true, name: '', index: -1 })}><FolderPlus size={16} /></button>
                    </div>
                    <div className="folder-list">
                        <div
                            className={`folder-item ${selectedFolder === 'Todos' ? 'active' : ''}`}
                            onClick={() => setSelectedFolder('Todos')}
                        >
                            <ShieldCheck size={18} />
                            <span>Ver Todos</span>
                        </div>
                        {folders.map(f => (
                            <div
                                key={f.id}
                                className={`folder-item ${selectedFolder === f.name ? 'active' : ''}`}
                                onClick={() => setSelectedFolder(f.name)}
                            >
                                <Folder size={18} />
                                <span className="folder-name">{f.name}</span>
                                {isAdmin && (
                                    <div className="folder-actions">
                                        <button className="icon-btn-sm" onClick={(e) => { e.stopPropagation(); setFolderModal({ isOpen: true, name: f.name, id: f.id }); }}><Edit3 size={12} /></button>
                                        <button className="icon-btn-sm" title="Archivar" onClick={(e) => { e.stopPropagation(); archiveFolder(f.id, f.name); }}><Archive size={12} /></button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </aside>

                <main className="docs-main glass">
                    <div className="docs-main-header">
                        <div className="search-box">
                            <Search size={18} />
                            <input
                                type="text"
                                placeholder="Buscar documentos por nombre..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="view-tag">{selectedFolder}</div>
                    </div>

                    <div className="docs-grid animate-fade">
                        {filteredDocs.length > 0 ? (
                            filteredDocs.map((doc) => (
                                <div key={doc.id} className="doc-card">
                                    <div className="doc-icon">
                                        <FileText size={28} className="text-primary" />
                                    </div>
                                    <div className="doc-info">
                                        <h4>{doc.name}</h4>
                                        <div className="doc-meta">
                                            <span>{doc.type}</span>
                                            <span className={`status-dot ${doc.status.toLowerCase()}`}>{doc.status}</span>
                                            <span className="folder-tag">{doc.folder}</span>
                                        </div>
                                        <div className="doc-trace">
                                            {doc.updated_at ? (
                                                <>
                                                    <span className="trace-label">Actualizado:</span>
                                                    <span className="trace-date">{doc.updated_at}</span>
                                                    {doc.updated_by && (
                                                        <><span className="trace-sep">·</span><span className="trace-user">{doc.updated_by}</span></>
                                                    )}
                                                </>
                                            ) : (
                                                <span className="trace-label">Sin registro de cambios</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="doc-actions">
                                        <button className="icon-btn" title="Editar Metadatos" onClick={() => openEditDoc(doc.id)}>
                                            <Edit3 size={18} />
                                        </button>
                                        <button className="icon-btn" title="Archivar" onClick={() => archiveDoc(doc.id, doc.name)}>
                                            <Archive size={18} />
                                        </button>
                                        <div className="divider-v"></div>
                                        {doc.drive_url && getSafeHttpUrl(doc.drive_url) ? (
                                            <a href={getSafeHttpUrl(doc.drive_url)} target="_blank" rel="noopener noreferrer" className="icon-btn drive-link" title="Abrir en Google Drive">
                                                <Link2 size={18} />
                                            </a>
                                        ) : (
                                            <button className="icon-btn secondary" title="Sin enlace de Drive">
                                                <Download size={18} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="empty-docs flex-center">
                                <p>No se encontraron documentos en esta carpeta.</p>
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* Folder Modal */}
            <Modal
                isOpen={folderModal.isOpen}
                onClose={() => setFolderModal({ ...folderModal, isOpen: false })}
                title={folderModal.index === -1 ? 'Nueva Carpeta' : 'Renombrar Carpeta'}
            >
                <div className="form-group">
                    <label>Nombre de la Carpeta</label>
                    <input
                        type="text"
                        value={folderModal.name}
                        onChange={(e) => setFolderModal({ ...folderModal, name: e.target.value })}
                        placeholder="Ej: Auditorías 2024..."
                        autoFocus
                    />
                </div>
                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setFolderModal({ ...folderModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveFolder}>Guardar</button>
                </div>
            </Modal>

            {/* Document Modal */}
            <Modal
                isOpen={docModal.isOpen}
                onClose={() => setDocModal({ ...docModal, isOpen: false })}
                title={docModal.index === -1 ? 'Subir Nuevo Documento' : 'Editar Metadatos'}
            >
                {docModal.index === -1 ? (
                    <div className="form-group">
                        <label>Subir Archivo o Enlazar Drive</label>
                        <div className="file-or-drive">
                            <input
                                type="file"
                                className="file-input"
                                onChange={handleFileChange}
                                disabled={!!docModal.data.drive_url}
                            />
                            <div className="drive-option">
                                <span className="or-divider">ó</span>
                                <div className="drive-url-input-wrap">
                                    <Link2 size={16} className="drive-url-icon" />
                                    <input
                                        type="url"
                                        value={docModal.data.drive_url || ''}
                                        onChange={handleDriveUrlChange}
                                        placeholder="Pegar enlace de Google Drive..."
                                        disabled={docModal.fileSelected}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="form-group">
                        <label>URL de Google Drive (opcional)</label>
                        <div className="drive-url-input">
                            <Link2 size={16} className="drive-url-icon" />
                            <input
                                type="url"
                                value={docModal.data.drive_url || ''}
                                onChange={handleDriveUrlChange}
                                placeholder="Pegar enlace de Google Drive..."
                            />
                        </div>
                    </div>
                )}
                <div className="form-group">
                    <label>Nombre del Documento</label>
                    <input
                        type="text"
                        value={docModal.data.name}
                        onChange={(e) => setDocModal({ ...docModal, data: { ...docModal.data, name: e.target.value } })}
                        placeholder="Nombre descriptivo del archivo..."
                    />
                </div>
                <div className="grid-cols">
                    <div className="form-group">
                        <label>Carpeta Destino</label>
                        <select
                            value={docModal.data.folder}
                            onChange={(e) => setDocModal({ ...docModal, data: { ...docModal.data, folder: e.target.value } })}
                        >
                            {folders.map(f => <option key={f.id} value={f.name}>{f.name}</option>)}
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Estado</label>
                        <select
                            value={docModal.data.status}
                            onChange={(e) => setDocModal({ ...docModal, data: { ...docModal.data, status: e.target.value } })}
                        >
                            <option value="Vigente">Vigente</option>
                            <option value="Borrador">Borrador</option>
                            <option value="Obsoleto">Obsoleto</option>
                        </select>
                    </div>
                </div>
                <div className="form-group">
                    <label>Tipo de Archivo</label>
                    <select
                        value={docModal.data.type}
                        onChange={(e) => setDocModal({ ...docModal, data: { ...docModal.data, type: e.target.value } })}
                    >
                        <option value="PDF">PDF</option>
                        <option value="DOCX">Word (DOCX)</option>
                        <option value="XLSX">Excel (XLSX)</option>
                    </select>
                </div>

                <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setDocModal({ ...docModal, isOpen: false })}>Cancelar</button>
                    <button className="btn btn-primary" onClick={saveDoc}>Guardar Documento</button>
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
        .docs-layout { display: grid; grid-template-columns: 280px 1fr; gap: 1.5rem; align-items: start; }
        
        .docs-sidebar { padding: 1.5rem; border-radius: var(--radius-md); border: 1px solid rgba(0, 0, 0, 0.05); }
        .docs-sidebar-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; }
        .docs-sidebar-header h3 { font-size: 0.8rem; text-transform: uppercase; color: var(--color-text-dim); letter-spacing: 1.5px; font-weight: 800; }
        
        .folder-list { display: flex; flex-direction: column; gap: 0.4rem; }
        .folder-item { 
          display: flex; align-items: center; gap: 1rem; padding: 0.8rem 1rem; border-radius: 8px;
          color: var(--color-text-dim); cursor: pointer; transition: all 0.2s ease;
          position: relative;
        }
        .folder-item:hover { background: rgba(0, 0, 0, 0.02); color: var(--color-primary); }
        .folder-item.active { background: var(--color-panel-light); color: var(--color-primary); font-weight: 700; border: 1px solid var(--color-panel-light); }
        
        .folder-name { flex: 1; font-size: 0.9rem; }
        .folder-actions { display: flex; gap: 0.3rem; opacity: 0; transition: opacity 0.2s; }
        .folder-item:hover .folder-actions { opacity: 1; }
        .icon-btn-sm { background: transparent; border: none; padding: 0.2rem; cursor: pointer; color: var(--color-text-dim); }
        .icon-btn-sm:hover { color: var(--color-primary); }
        .icon-btn-sm.danger:hover { color: var(--color-danger); }

        .docs-main { padding: 1.5rem; border-radius: var(--radius-md); border: 1px solid rgba(0, 0, 0, 0.05); min-height: 600px; }
        .docs-main-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; border-bottom: 1px solid rgba(0, 0, 0, 0.05); padding-bottom: 1rem; }
        
        .search-box { display: flex; align-items: center; gap: 1rem; color: var(--color-text-dim); flex: 1; }
        .search-box input { background: transparent; border: none; outline: none; color: var(--color-text); width: 100%; font-weight: 600; font-size: 0.9rem; }
        .view-tag { background: var(--color-primary); color: white; padding: 0.3rem 0.8rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700; }

        .docs-grid { display: flex; flex-direction: column; gap: 0.8rem; }
        .doc-card { 
          display: flex; align-items: center; gap: 1.5rem; padding: 1.2rem; 
          background: var(--color-surface); border-radius: 12px;
          border: 1px solid var(--color-panel-light); transition: all 0.2s ease;
        }
        .doc-card:hover { transform: translateY(-2px); border-color: var(--color-primary); box-shadow: var(--shadow-md); }

        .doc-icon { width: 50px; height: 50px; border-radius: 10px; background: rgba(0, 0, 0, 0.02); display: flex; align-items: center; justify-content: center; }

        .doc-info { flex: 1; }
        .doc-info h4 { margin-bottom: 0.4rem; font-size: 0.95rem; font-weight: 700; color: var(--color-text); }
        .doc-meta { display: flex; align-items: center; gap: 1.5rem; font-size: 0.75rem; color: var(--color-text-dim); font-weight: 600; }
        
        .status-dot { display: flex; align-items: center; gap: 0.4rem; font-weight: 800; text-transform: uppercase; font-size: 0.65rem; }
        .status-dot::before { content: ""; width: 6px; height: 6px; border-radius: 50%; }
        .status-dot.vigente { color: var(--color-success); }
        .status-dot.vigente::before { background: var(--color-success); box-shadow: 0 0 6px var(--color-success); }
        .status-dot.borrador { color: var(--color-warning); }
        .status-dot.borrador::before { background: var(--color-warning); }
        .status-dot.obsoleto { color: var(--color-danger); }
        .status-dot.obsoleto::before { background: var(--color-danger); }

        .folder-tag { background: rgba(0, 0, 0, 0.04); padding: 0.1rem 0.5rem; border-radius: 4px; color: var(--color-text-dim); }
        
        .doc-trace { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.5rem; font-size: 0.72rem; }
        .trace-label { color: var(--color-text-dim); font-weight: 500; }
        .trace-date { color: var(--color-primary); font-weight: 700; }
        .trace-sep { color: var(--color-text-dim); }
        .trace-user { background: var(--color-panel-light); color: var(--color-primary); padding: 0.1rem 0.5rem; border-radius: 20px; font-weight: 700; }

        .doc-actions { display: flex; gap: 0.4rem; align-items: center; }
        .divider-v { width: 1px; height: 24px; background: rgba(0, 0, 0, 0.1); margin: 0 0.5rem; }
        
        .empty-docs { padding: 5rem; color: var(--color-text-dim); font-style: italic; }
        .input-read { background: var(--color-panel-light) !important; color: var(--color-text-dim) !important; cursor: not-allowed; }
        
        .drive-url-input { display: flex; align-items: center; gap: 0.6rem; background: var(--color-panel-light); border: 1px solid rgba(0,0,0,0.1); border-radius: 8px; padding: 0 0.8rem; }
        .drive-url-input input { background: transparent; border: none; outline: none; flex: 1; padding: 0.7rem 0; font-size: 0.85rem; color: var(--color-text); }
        .drive-url-icon { color: #0F9D58; flex-shrink: 0; }
        .icon-btn.drive-link { color: #0F9D58; }
        .icon-btn.drive-link:hover { background: #0F9D58; color: white; border-color: #0F9D58; box-shadow: 0 4px 12px rgba(15, 157, 88, 0.25); }

        .file-or-drive { display: flex; flex-direction: column; gap: 0.8rem; background: var(--color-panel-light); padding: 1rem; border-radius: 8px; border: 1px dashed rgba(0,0,0,0.15); }
        .file-input { width: 100%; font-size: 0.85rem; padding: 0.5rem; }
        .drive-option { display: flex; align-items: center; gap: 0.8rem; flex: 1; }
        .or-divider { font-size: 0.8rem; font-weight: 800; color: var(--color-text-dim); text-transform: uppercase; }
        .drive-url-input-wrap { display: flex; align-items: center; gap: 0.6rem; background: var(--color-surface); border: 1px solid var(--color-panel-light); border-radius: 6px; padding: 0 0.6rem; flex: 1; }
        .drive-url-input-wrap input { background: transparent; border: none; outline: none; flex: 1; padding: 0.5rem 0; font-size: 0.8rem; }
      `}</style>
        </div>
    );
};

export default Docs;
