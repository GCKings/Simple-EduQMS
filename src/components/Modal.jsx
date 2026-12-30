import React from 'react';
import { X } from 'lucide-react';

const Modal = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay animate-fade">
            <div className="modal-container glass">
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button className="icon-btn" onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>
                <div className="modal-content">
                    {children}
                </div>
            </div>

            <style jsx>{`
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(15, 23, 42, 0.4);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 1rem;
        }

        .modal-container {
          width: 100%;
          max-width: 600px;
          border-radius: var(--radius-lg);
          padding: 2rem;
          background: var(--color-surface);
          box-shadow: var(--shadow-lg);
          border: 1px solid rgba(0, 0, 0, 0.05);
        }

        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 2rem;
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
          padding-bottom: 1rem;
        }

        .modal-header h3 {
          font-size: 1.25rem;
          color: var(--color-text);
          font-weight: 700;
        }

        .modal-content {
          max-height: 70vh;
          overflow-y: auto;
          padding-right: 0.5rem;
        }

        .modal-content::-webkit-scrollbar {
          width: 6px;
        }

        .modal-content::-webkit-scrollbar-thumb {
          background: var(--color-panel-light);
          border-radius: 3px;
        }
      `}</style>
        </div>
    );
};

export default Modal;
