import React from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';

const ConfirmDialog = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    type = 'confirm',
    isDestructive = false
}) => {
    if (!isOpen) return null;

    return (
        <div className="confirm-overlay flex-center animate-fade">
            <div className={`confirm-card glass animate-scale ${isDestructive ? 'destructive' : ''}`}>
                <div className="confirm-header">
                    <div className="confirm-icon-area">
                        {isDestructive ? (
                            <AlertTriangle className="icon-red" size={24} />
                        ) : (
                            <Info className="icon-blue" size={24} />
                        )}
                    </div>
                    <h3>{title}</h3>
                    <button className="close-btn" onClick={onClose}><X size={20} /></button>
                </div>

                <div className="confirm-body">
                    <p>{message}</p>
                </div>

                <div className="confirm-footer">
                    {type === 'confirm' && (
                        <button className="btn btn-outline" onClick={onClose}>
                            Cancelar
                        </button>
                    )}
                    <button
                        className={`btn ${isDestructive ? 'btn-danger' : 'btn-primary'}`}
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                    >
                        {type === 'confirm' ? 'Aceptar' : 'Entendido'}
                    </button>
                </div>
            </div>

            <style jsx>{`
                .confirm-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100vw;
                    height: 100vh;
                    background: rgba(0,0,0,0.4);
                    backdrop-filter: blur(4px);
                    z-index: 9999;
                }
                .confirm-card {
                    width: 100%;
                    max-width: 400px;
                    padding: 1.5rem;
                    border-radius: var(--radius-lg);
                    box-shadow: var(--shadow-lg);
                }
                .confirm-card.destructive {
                    border-top: 4px solid var(--color-danger);
                }
                .confirm-header {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                    margin-bottom: 1rem;
                    position: relative;
                }
                .confirm-header h3 {
                    margin: 0;
                    font-size: 1.25rem;
                    color: var(--color-text-dark);
                }
                .confirm-icon-area {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .close-btn {
                    position: absolute;
                    right: -0.5rem;
                    top: -0.5rem;
                    background: none;
                    border: none;
                    color: var(--color-text-dim);
                    cursor: pointer;
                    padding: 0.5rem;
                }
                .confirm-body {
                    margin-bottom: 2rem;
                    color: var(--color-text-dim);
                    line-height: 1.5;
                }
                .destructive .confirm-body p {
                    color: var(--color-danger);
                    font-weight: 600;
                }
                .confirm-footer {
                    display: flex;
                    justify-content: flex-end;
                    gap: 1rem;
                }
                .btn-danger {
                    background: var(--color-danger);
                    color: white;
                }
                .btn-danger:hover {
                    filter: brightness(1.1);
                }
                .icon-red { color: var(--color-danger); }
            `}</style>
        </div>
    );
};

export default ConfirmDialog;
